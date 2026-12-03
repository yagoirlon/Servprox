import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { eq, and, desc, sql } from "drizzle-orm";
import { db, reviews, jobs, users } from "@ofp/db";
import { resolveOrgId } from "./org.js";
import { signReviewToken, verifyReviewToken } from "../review-token.js";
import { resolveJwtSecret, resolvePublicWebUrl } from "../runtime-security.js";
import { createFixedWindowRateLimit, requestIpKey } from "../rate-limit.js";

const inviteBody = z.object({ jobId: z.string().uuid() }).strict();
const submission = z.object({
  token: z.string().max(2048),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(2000).optional(),
}).strict();
const limit = createFixedWindowRateLimit({ max: 20, windowMs: 600000, key: requestIpKey });

export async function reviewRoutes(app: FastifyInstance) {
  app.get("/", async (req) => {
    const orgId = await resolveOrgId(req);
    const rows = await db.select().from(reviews).where(eq(reviews.orgId, orgId)).orderBy(desc(reviews.createdAt));
    const [agg] = await db
      .select({ avg: sql<number>`coalesce(avg(rating),0)::float`, count: sql<number>`count(*)::int` })
      .from(reviews)
      .where(eq(reviews.orgId, orgId));
    return { reviews: rows, average: agg.avg, count: agg.count };
  });

  // Retire the former staff-authored rating endpoint. Only invite submissions create ratings.
  app.post("/", async (_req, reply) => reply.code(405).send({ error: "Utilize o link de avaliação do cliente." }));

  app.post("/invite", { preHandler: limit }, async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    try { await req.jwtVerify(); } catch { return reply.code(401).send({ error: "Entre na sua conta." }); }
    const actor = req.user;
    if (!z.string().uuid().safeParse(actor.userId).success || !z.string().uuid().safeParse(actor.orgId).success) {
      return reply.code(401).send({ error: "Sessão inválida." });
    }
    const [staff] = await db.select({ role: users.role }).from(users)
      .where(and(eq(users.id, actor.userId), eq(users.orgId, actor.orgId), eq(users.active, true))).limit(1);
    if (!staff || !["owner", "dispatcher"].includes(staff.role)) return reply.code(403).send({ error: "Acesso restrito." });
    const parsed = inviteBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "Serviço inválido." });
    const [job] = await db.select().from(jobs)
      .where(and(eq(jobs.id, parsed.data.jobId), eq(jobs.orgId, actor.orgId))).limit(1);
    if (!job) return reply.code(404).send({ error: "Serviço não encontrado." });
    if (job.status !== "completed") return reply.code(409).send({ error: "Conclua o serviço primeiro." });
    const [existing] = await db.select({ id: reviews.id }).from(reviews)
      .where(and(eq(reviews.orgId, job.orgId), eq(reviews.jobId, job.id))).limit(1);
    if (existing) return reply.code(409).send({ error: "Este serviço já foi avaliado." });
    const exp = Math.floor(Date.now() / 1000) + 30 * 86400;
    const token = signReviewToken({ jobId: job.id, orgId: job.orgId, customerId: job.customerId, exp }, resolveJwtSecret());
    return { url: resolvePublicWebUrl() + "/avaliar#token=" + encodeURIComponent(token), expiresAt: new Date(exp * 1000).toISOString() };
  });
}

// Mounted outside the staff-only review namespace. The signed token authorizes
// exactly one completed job. No customer data is returned.
export async function publicReviewRoutes(app: FastifyInstance) {
  app.post("/submit", { preHandler: limit }, async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const parsed = submission.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "Confira a nota e o comentário." });
    const claims = verifyReviewToken(parsed.data.token, resolveJwtSecret());
    if (!claims) return reply.code(410).send({ error: "Link inválido ou expirado." });
    const result = await db.transaction(async tx => {
      // Serialize rating submissions for the same job; keep existing legacy data intact.
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${claims.jobId}))`);
      const [job] = await tx.select({ id: jobs.id }).from(jobs)
        .where(and(eq(jobs.id, claims.jobId), eq(jobs.orgId, claims.orgId), eq(jobs.customerId, claims.customerId), eq(jobs.status, "completed"))).limit(1);
      if (!job) return "unavailable";
      const [existing] = await tx.select({ id: reviews.id }).from(reviews)
        .where(and(eq(reviews.orgId, claims.orgId), eq(reviews.jobId, claims.jobId))).limit(1);
      if (existing) return "duplicate";
      await tx.insert(reviews).values({ orgId: claims.orgId, jobId: claims.jobId, rating: parsed.data.rating, comment: parsed.data.comment || null });
      return "created";
    });
    if (result === "unavailable") return reply.code(409).send({ error: "Serviço indisponível para avaliação." });
    if (result === "duplicate") return reply.code(409).send({ error: "Este serviço já foi avaliado." });
    return reply.code(201).send({ ok: true });
  });
}
