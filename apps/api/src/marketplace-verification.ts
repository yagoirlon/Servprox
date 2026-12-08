import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { and, desc, eq, ne } from "drizzle-orm";
import { db, users, marketplaceProfiles as profiles, marketplaceVerificationEvents as events } from "@ofp/db";
import { z } from "zod";
import { createFixedWindowRateLimit, requestIpKey } from "./rate-limit.js";
import { nextVerificationStatus, verificationAdminAllowed, type VerificationAction } from "./marketplace-verification-policy.js";

type Actor = { id: string; orgId: string };
type ResolveOwner = (req: FastifyRequest, reply: FastifyReply) => Promise<Actor | null>;
type ProfileRow = typeof profiles.$inferSelect;
type Transaction = Parameters<Parameters<typeof db.transaction>[0]>[0];
const writeLimit = createFixedWindowRateLimit({ max: 30, windowMs: 60_000, key: requestIpKey });
const revision = z.number().int().nonnegative().max(2_147_483_646);
const id = z.object({ id: z.string().uuid() });
export const isVerificationAdmin = (actor: Actor) => verificationAdminAllowed(actor.id, process.env.SERVPROX_VERIFICATION_ADMIN_USER_ID);

export async function transitionVerification(tx: Transaction, profile: ProfileRow, actorId: string, action: VerificationAction, reason: string | null = null) {
  const status = nextVerificationStatus(profile.verificationStatus, action);
  if (!status) return null;
  const now = new Date();
  const nextRevision = profile.verificationRevision + 1;
  const requestedAt = status === "pending" ? now : status === "unverified" ? null : profile.verificationRequestedAt;
  const reviewedAt = ["approved", "rejected", "revoked"].includes(status) ? now : null;
  const [updated] = await tx.update(profiles).set({
    verificationStatus: status, verificationRevision: nextRevision,
    verificationRequestedAt: requestedAt, verificationReviewedAt: reviewedAt,
    verificationReason: reviewedAt ? reason : null,
  }).where(and(eq(profiles.id, profile.id), eq(profiles.verificationRevision, profile.verificationRevision))).returning();
  if (!updated) return null;
  await tx.insert(events).values({ profileId: profile.id, actorId, fromStatus: profile.verificationStatus, toStatus: status, action, revision: nextRevision, reason });
  return updated;
}

export async function verificationRoutes(app: FastifyInstance, owner: ResolveOwner) {
  const admin = async (req: FastifyRequest, reply: FastifyReply) => {
    const actor = await owner(req, reply);
    if (!actor) return null;
    if (!isVerificationAdmin(actor)) { reply.code(403).send({ error: "Acesso restrito à equipe de verificação." }); return null; }
    return actor;
  };
  app.get("/me/verification", async (req, reply) => {
    const actor = await owner(req, reply); if (!actor) return;
    const [profile] = await db.select().from(profiles).where(eq(profiles.orgId, actor.orgId)).limit(1);
    const [user] = await db.select({ emailVerifiedAt: users.emailVerifiedAt }).from(users).where(eq(users.id, actor.id)).limit(1);
    const history = profile ? await db.select({ action: events.action, status: events.toStatus, createdAt: events.createdAt, reason: events.reason }).from(events).where(eq(events.profileId, profile.id)).orderBy(desc(events.revision)).limit(20) : [];
    return { profile: profile ? { id: profile.id, status: profile.verificationStatus, revision: profile.verificationRevision, published: profile.published, blocked: profile.blocked, requestedAt: profile.verificationRequestedAt, reviewedAt: profile.verificationReviewedAt, reason: profile.verificationReason } : null, emailVerified: Boolean(user?.emailVerifiedAt), history };
  });
  app.post("/me/verification", { preHandler: writeLimit }, async (req, reply) => {
    const actor = await owner(req, reply); if (!actor) return;
    const parsed = z.object({ action: z.enum(["submit", "withdraw"]), revision }).strict().safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "Solicitação inválida." });
    const result = await db.transaction(async tx => {
      const [profile] = await tx.select().from(profiles).where(eq(profiles.orgId, actor.orgId)).limit(1).for("update");
      if (!profile) return "missing";
      if (profile.verificationRevision !== parsed.data.revision) return "conflict";
      if (parsed.data.action === "submit") {
        const [user] = await tx.select({ emailVerifiedAt: users.emailVerifiedAt, active: users.active, role: users.role }).from(users).where(and(eq(users.id, actor.id), eq(users.orgId, actor.orgId))).limit(1);
        if (!user?.emailVerifiedAt || !user.active || user.role !== "owner") return "email";
        if (!profile.published || profile.blocked) return "publication";
      }
      return await transitionVerification(tx, profile, actor.id, parsed.data.action) ? "ok" : "conflict";
    });
    if (result === "missing") return reply.code(404).send({ error: "Cadastre seu perfil comercial primeiro." });
    if (result === "email") return reply.code(403).send({ error: "Confirme o e-mail da conta antes de solicitar análise." });
    if (result === "publication") return reply.code(409).send({ error: "Publique um perfil não bloqueado antes de solicitar análise." });
    if (result !== "ok") return reply.code(409).send({ error: "O estado do perfil mudou. Atualize a página." });
    return { ok: true };
  });
  app.get("/verification-admin", async (req, reply) => {
    const actor = await admin(req, reply); if (!actor) return;
    const q = z.object({ status: z.enum(["pending", "approved", "rejected", "revoked"]).default("pending"), offset: z.coerce.number().int().min(0).max(10000).default(0) }).strict().safeParse(req.query);
    if (!q.success) return reply.code(400).send({ error: "Filtro inválido." });
    const rows = await db.select({
      id: profiles.id, displayName: profiles.displayName, category: profiles.category, city: profiles.city, state: profiles.state,
      description: profiles.description, whatsapp: profiles.whatsapp, published: profiles.published, blocked: profiles.blocked,
      status: profiles.verificationStatus, revision: profiles.verificationRevision, requestedAt: profiles.verificationRequestedAt,
      reviewedAt: profiles.verificationReviewedAt, reason: profiles.verificationReason,
    }).from(profiles).where(and(eq(profiles.verificationStatus, q.data.status), ne(profiles.orgId, actor.orgId)))
      .orderBy(desc(profiles.verificationRequestedAt), profiles.id).limit(26).offset(q.data.offset);
    return { items: rows.slice(0, 25), hasMore: rows.length > 25 };
  });
  app.patch("/verification-admin/:id", { preHandler: writeLimit }, async (req, reply) => {
    const actor = await admin(req, reply); if (!actor) return;
    const p = id.safeParse(req.params);
    const body = z.object({ action: z.enum(["approve", "reject", "revoke"]), revision, reason: z.string().trim().min(8).max(300), checked: z.boolean().optional() }).strict().safeParse(req.body);
    if (!p.success || !body.success || (body.data.action === "approve" && body.data.checked !== true)) return reply.code(400).send({ error: "Confirme a revisão e informe a justificativa (8 a 300 caracteres)." });
    const result = await db.transaction(async tx => {
      const [profile] = await tx.select().from(profiles).where(eq(profiles.id, p.data.id)).limit(1).for("update");
      if (!profile || profile.orgId === actor.orgId) return "missing";
      if (profile.verificationRevision !== body.data.revision) return "conflict";
      if (body.data.action === "approve" && (!profile.published || profile.blocked)) return "conflict";
      return await transitionVerification(tx, profile, actor.id, body.data.action, body.data.reason) ? "ok" : "conflict";
    });
    if (result === "missing") return reply.code(404).send({ error: "Perfil não disponível para análise." });
    if (result !== "ok") return reply.code(409).send({ error: "Esta solicitação mudou. Atualize a fila antes de decidir." });
    return { ok: true };
  });
}
