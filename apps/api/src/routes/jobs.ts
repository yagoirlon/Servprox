import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { eq, and, desc, inArray } from "drizzle-orm";
import { db, appointmentReassignments, jobs, users } from "@ofp/db";
import { JOB_STATUS } from "@ofp/shared";
import { resolveOrgId } from "./org.js";
import { safeEmitActivity } from "../activities.js";
import { safeEmitEvent } from "../plugins/bus.js";
import { recordReassignment } from "../reassignments.js";
import { sendJobWhatsAppEvent } from "../whatsapp.js";
import { technicianJobPatchAllowed, verifiedClaims } from "../operational-authorization.js";

const createBody = z.object({
  customerId: z.string().uuid(),
  title: z.string().min(1),
  description: z.string().optional(),
  status: z.enum(JOB_STATUS).optional(),
  scheduledAt: z.string().datetime().optional(),
  total: z.number().int().nonnegative().optional(),
  laborCostCents: z.number().int().nonnegative().optional().default(0),
});

export const jobPatchBody = z.object({
  status: z.enum(JOB_STATUS).optional(),
  scheduledAt: z.string().datetime().nullable().optional(),
  assignedTo: z.string().uuid().nullable().optional(),
  total: z.number().int().nonnegative().optional(),
  laborCostCents: z.number().int().nonnegative().optional(),
  // Fase 4A: motivo da troca de técnico, só para o registro de
  // reatribuição — não é persistido no job.
  reason: z.string().trim().max(280).nullable().optional(),
});

function validTechnicianTransition(current: string, next: unknown) {
  return (
    (current === "scheduled" && next === "in_progress") ||
    (current === "in_progress" && next === "completed")
  );
}

export async function jobRoutes(app: FastifyInstance) {
  app.get("/", async (req, reply) => {
    const orgId = await resolveOrgId(req);
    const claims = await verifiedClaims(req, reply);
    if (!claims || reply.sent) return;

    const { skip, take } = req.query as { skip?: string; take?: string };
    const s = skip ? parseInt(skip, 10) : 0;
    const t = take ? parseInt(take, 10) : 50;
    const scope = claims.role === "technician"
      ? and(eq(jobs.orgId, orgId), eq(jobs.assignedTo, claims.userId))
      : eq(jobs.orgId, orgId);
    return db.select().from(jobs).where(scope).orderBy(desc(jobs.createdAt)).limit(t).offset(s);
  });

  app.get("/:id", async (req, reply) => {
    const orgId = await resolveOrgId(req);
    const claims = await verifiedClaims(req, reply);
    if (!claims || reply.sent) return;
    const { id } = req.params as { id: string };
    const scope = claims.role === "technician"
      ? and(eq(jobs.orgId, orgId), eq(jobs.id, id), eq(jobs.assignedTo, claims.userId))
      : and(eq(jobs.orgId, orgId), eq(jobs.id, id));
    const [row] = await db.select().from(jobs).where(scope).limit(1);
    if (!row) return reply.code(404).send({ error: "not found" });
    return row;
  });

  // Fase 4A: histórico de reatribuições do serviço, mais recente primeiro.
  // Mesmo escopo por role do GET /:id (técnico só vê os próprios serviços).
  app.get("/:id/reassignments", async (req, reply) => {
    const orgId = await resolveOrgId(req);
    const claims = await verifiedClaims(req, reply);
    if (!claims || reply.sent) return;
    const { id } = req.params as { id: string };
    const scope = claims.role === "technician"
      ? and(eq(jobs.orgId, orgId), eq(jobs.id, id), eq(jobs.assignedTo, claims.userId))
      : and(eq(jobs.orgId, orgId), eq(jobs.id, id));
    const [job] = await db.select({ id: jobs.id }).from(jobs).where(scope).limit(1);
    if (!job) return reply.code(404).send({ error: "not found" });

    const rows = await db
      .select()
      .from(appointmentReassignments)
      .where(and(eq(appointmentReassignments.orgId, orgId), eq(appointmentReassignments.jobId, id)))
      .orderBy(desc(appointmentReassignments.createdAt));

    const userIds = [...new Set(
      rows.flatMap((row) => [row.previousTechnicianId, row.newTechnicianId, row.reassignedById])
        .filter((value): value is string => typeof value === "string"),
    )];
    const people = userIds.length
      ? await db.select({ id: users.id, name: users.name }).from(users).where(inArray(users.id, userIds))
      : [];
    const byId = new Map(people.map((person) => [person.id, person]));
    const person = (userId: string | null) =>
      userId ? (byId.get(userId) ?? null) : null;

    return rows.map((row) => ({
      id: row.id,
      jobId: row.jobId,
      appointmentId: row.appointmentId,
      previousTechnician: person(row.previousTechnicianId),
      newTechnician: person(row.newTechnicianId),
      reassignedBy: person(row.reassignedById),
      reason: row.reason,
      createdAt: row.createdAt.toISOString(),
    }));
  });

  app.post("/", async (req, reply) => {
    const orgId = await resolveOrgId(req);
    const parsed = createBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
    const { scheduledAt, ...rest } = parsed.data;
    const [row] = await db
      .insert(jobs)
      .values({
        orgId,
        ...rest,
        scheduledAt: scheduledAt ? new Date(scheduledAt) : undefined,
      })
      .returning();
    safeEmitActivity(orgId, "job.created", `Created job: ${row.title}`, {
      customerId: row.customerId,
      jobId: row.id,
    });
    void safeEmitEvent(orgId, "job.created", { id: row.id, title: row.title, customerId: row.customerId, status: row.status });
    // WhatsApp (Fase 3): a job created already scheduled confirms the
    // appointment. Fire-and-forget — a messaging failure never blocks the
    // work order, and the 24h dedupe keeps this from doubling the
    // confirmation sent by the appointment route.
    if (scheduledAt) {
      void sendJobWhatsAppEvent({ orgId, jobId: row.id, event: "appointment_confirmed" }).catch((error: unknown) =>
        console.error(`[whatsapp] confirmation failed for job ${row.id}: ${(error as Error).message}`),
      );
    }
    return reply.code(201).send(row);
  });

  app.patch("/:id", async (req, reply) => {
    const orgId = await resolveOrgId(req);
    const claims = await verifiedClaims(req, reply);
    if (!claims || reply.sent) return;

    const { id } = req.params as { id: string };
    const parsed = jobPatchBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });

    if (claims.role === "technician") {
      if (!technicianJobPatchAllowed(parsed.data as Record<string, unknown>)) {
        return reply.code(403).send({
          error: "technicians may only start or complete their assigned jobs",
        });
      }
      const [current] = await db
        .select({ assignedTo: jobs.assignedTo, status: jobs.status })
        .from(jobs)
        .where(and(eq(jobs.orgId, orgId), eq(jobs.id, id)))
        .limit(1);
      if (!current) return reply.code(404).send({ error: "not found" });
      if (current.assignedTo !== claims.userId) {
        return reply.code(403).send({ error: "job is not assigned to this technician" });
      }
      if (!validTechnicianTransition(current.status, parsed.data.status)) {
        return reply.code(409).send({
          error: "invalid technician job transition",
          currentStatus: current.status,
          requestedStatus: parsed.data.status,
        });
      }
    }

    const { scheduledAt, reason, ...rest } = parsed.data;
    const [previous] = await db
      .select({ status: jobs.status, assignedTo: jobs.assignedTo })
      .from(jobs)
      .where(and(eq(jobs.orgId, orgId), eq(jobs.id, id)))
      .limit(1);
    const [row] = await db
      .update(jobs)
      .set({
        ...rest,
        ...(scheduledAt !== undefined
          ? { scheduledAt: scheduledAt ? new Date(scheduledAt) : null }
          : {}),
      })
      .where(and(eq(jobs.orgId, orgId), eq(jobs.id, id)))
      .returning();
    if (!row) return reply.code(404).send({ error: "not found" });

    // Fase 4A: registrar a troca de técnico (best-effort, nunca bloqueia).
    if (parsed.data.assignedTo !== undefined && parsed.data.assignedTo !== previous?.assignedTo) {
      void recordReassignment({
        orgId,
        jobId: id,
        appointmentId: null,
        previousTechnicianId: previous?.assignedTo ?? null,
        newTechnicianId: parsed.data.assignedTo,
        reassignedById: claims.userId,
        reason: reason ?? null,
      });
    }

    if (parsed.data.status) {
      const label = parsed.data.status.replaceAll("_", " ");
      safeEmitActivity(orgId, "job.status_changed", `Job marked ${label}: ${row.title}`, {
        customerId: row.customerId,
        jobId: row.id,
      });
      void safeEmitEvent(orgId, "job.status_changed", {
        id: row.id,
        customerId: row.customerId,
        status: row.status,
      });
      // WhatsApp (Fase 3): starting a scheduled job tells the customer the
      // technician is on the way; completing it sends the completion note.
      const previousStatus = previous?.status;
      const event =
        previousStatus === "scheduled" && row.status === "in_progress"
          ? "technician_on_way"
          : row.status === "completed" && previousStatus !== "completed"
            ? "job_completed"
            : null;
      if (event) {
        void sendJobWhatsAppEvent({ orgId, jobId: row.id, event }).catch((error: unknown) =>
          console.error(`[whatsapp] ${event} failed for job ${row.id}: ${(error as Error).message}`),
        );
      }
    }

    return row;
  });
}
