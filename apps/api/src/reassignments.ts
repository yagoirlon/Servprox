// Reassignment history (Fase 4A). One row per technician change on an
// appointment or a job. Recording is best-effort: history must never block
// the reassignment itself, in the same spirit as safeEmitActivity.
//
// The database client is imported lazily inside recordReassignment so this
// module stays importable by the dependency-free unit test
// (apps/api/test/dispatch.test.ts runs with plain `node --test`, no
// node_modules): only the pure shouldRecordReassignment decision is
// exercised there; the insert itself needs a database.
import type { FastifyRequest } from "fastify";
import type { JwtClaims } from "./auth.js";

export interface ReassignmentInput {
  orgId: string;
  jobId: string;
  appointmentId?: string | null;
  previousTechnicianId: string | null;
  newTechnicianId: string | null;
  reassignedById?: string | null;
  reason?: string | null;
}

/** True when the assignment actually changed (including null ↔ id). */
export function shouldRecordReassignment(
  previousTechnicianId: string | null,
  newTechnicianId: string | null,
): boolean {
  return previousTechnicianId !== newTechnicianId;
}

/** Best-effort: history must never block the reassignment itself. */
export async function recordReassignment(input: ReassignmentInput): Promise<void> {
  try {
    const { db, appointmentReassignments } = await import("@ofp/db");
    await db.insert(appointmentReassignments).values({
      orgId: input.orgId,
      jobId: input.jobId,
      appointmentId: input.appointmentId ?? null,
      previousTechnicianId: input.previousTechnicianId,
      newTechnicianId: input.newTechnicianId,
      reassignedById: input.reassignedById ?? null,
      reason: input.reason?.trim() ? input.reason.trim().slice(0, 280) : null,
    });
  } catch (error) {
    console.error(`[reassignments] failed to record reassignment for job ${input.jobId}: ${(error as Error).message}`);
  }
}

/**
 * Extracts the actor's userId from the session without failing the request
 * when there is no valid session (appointment routes today do not require
 * claims — they only resolve the org, with a dev fallback).
 */
export async function resolveActorId(req: FastifyRequest): Promise<string | null> {
  try {
    await req.jwtVerify();
    const claims = req.user as JwtClaims;
    return typeof claims?.userId === "string" ? claims.userId : null;
  } catch {
    return null;
  }
}
