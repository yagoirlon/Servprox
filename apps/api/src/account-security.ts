import type { FastifyInstance, FastifyRequest } from "fastify";
import { and, eq, gt, isNull, isNotNull, lt, or, sql } from "drizzle-orm";
import { db, users, marketplaceConsumers as consumers, marketplaceConsumerSessions as sessions } from "@ofp/db";
import { z } from "zod";
import { hashPassword, verifyLoginPassword, type JwtClaims } from "./auth.js";
import { resolvePublicWebUrl } from "./runtime-security.js";
import { accountMailAvailable, sendAccountEmail, verifyConfig } from "./account-delivery.js";
import { registerAccountPhoneRoutes } from "./account-phone.js";
import { createFixedWindowRateLimit, requestIpKey } from "./rate-limit.js";
import { clearSessionCookie } from "./session-cookie.js";
import { accountActionLink, accountTokenHash, newAccountToken, TOKEN_COOLDOWN_MS, TOKEN_TTL_MS, validSessionVersion, type AccountKind, type AccountPurpose } from "./account-security-primitives.js";

const tokenSchema = z.string().regex(/^[a-f0-9]{64}$/);
const passwordSchema = z.string().min(12).max(128);
const emailSchema = z.string().trim().email().max(320).transform(v => v.toLowerCase());
const uuid = z.string().uuid();
const genericReset = "Se houver uma conta com esse e-mail confirmado, enviaremos um link de recuperação.";
const invalidLink = "Link inválido, expirado ou já utilizado. Solicite um novo.";
const requestLimit = () => createFixedWindowRateLimit({ max: 5, windowMs: 60 * 60_000, key: requestIpKey });
const completeLimit = () => createFixedWindowRateLimit({ max: 12, windowMs: 15 * 60_000, key: requestIpKey });

type Account = { id: string; email: string; emailVerifiedAt: Date | null };
type AccountResolver = (req: FastifyRequest) => Promise<{ id: string } | null>;

export async function providerSessionTrusted(request: FastifyRequest, claims: JwtClaims): Promise<boolean> {
  if (!claims || !uuid.safeParse(claims.userId).success || !uuid.safeParse(claims.orgId).success) return false;
  try {
    const [row] = await db.select({ role: users.role, sessionVersion: users.sessionVersion }).from(users)
      .where(and(eq(users.id, claims.userId), eq(users.orgId, claims.orgId), eq(users.active, true))).limit(1);
    return Boolean(row && row.role === claims.role && validSessionVersion(claims.sessionVersion, row.sessionVersion));
  } catch {
    // The JWT trusted callback must resolve even if the database is unavailable.
    request.log.warn("ServProx session verification unavailable");
    return false;
  }
}

async function providerAccount(req: FastifyRequest) {
  try { await req.jwtVerify(); } catch { return null; }
  return await providerSessionTrusted(req, req.user) ? { id: req.user.userId } : null;
}

function mailOrigin() {
  if (!accountMailAvailable()) return null;
  try {
    const origin = resolvePublicWebUrl();
    const url = new URL(origin);
    if (url.protocol === "https:" || (process.env.NODE_ENV !== "production" && url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname))) return origin;
  } catch { /* invalid configuration: fail closed */ }
  return null;
}

async function accountById(kind: AccountKind, id: string): Promise<Account | null> {
  if (kind === "provider") {
    const [row] = await db.select({ id: users.id, email: users.email, emailVerifiedAt: users.emailVerifiedAt }).from(users)
      .where(and(eq(users.id, id), eq(users.active, true))).limit(1);
    return row ?? null;
  }
  const [row] = await db.select({ id: consumers.id, email: consumers.email, emailVerifiedAt: consumers.emailVerifiedAt }).from(consumers).where(eq(consumers.id, id)).limit(1);
  return row ?? null;
}

async function verifiedAccountByEmail(kind: AccountKind, email: string): Promise<Account | null> {
  if (kind === "provider") {
    const rows = await db.select({ id: users.id, email: users.email, emailVerifiedAt: users.emailVerifiedAt, active: users.active }).from(users)
      .where(sql`lower(${users.email}) = ${email}`).limit(2);
    // Legacy installations can contain duplicate provider emails. Never guess which account to recover.
    return rows.length === 1 && rows[0].active && rows[0].emailVerifiedAt ? rows[0] : null;
  }
  const [row] = await db.select({ id: consumers.id, email: consumers.email, emailVerifiedAt: consumers.emailVerifiedAt }).from(consumers).where(eq(consumers.email, email)).limit(1);
  return row?.emailVerifiedAt ? row : null;
}

async function issueAndDeliver(kind: AccountKind, purpose: AccountPurpose, account: Account, origin: string, req: FastifyRequest) {
  const { token, tokenHash, expiresAt } = newAccountToken(purpose);
  const cooldownBoundary = new Date(Date.now() + TOKEN_TTL_MS[purpose] - TOKEN_COOLDOWN_MS);
  let issued: { id: string }[];
  if (kind === "provider") {
    const base = and(eq(users.id, account.id), eq(users.email, account.email), eq(users.active, true));
    issued = purpose === "verify"
      ? await db.update(users).set({ emailVerificationHash: tokenHash, emailVerificationExpiresAt: expiresAt })
        .where(and(base, isNull(users.emailVerifiedAt), or(isNull(users.emailVerificationExpiresAt), lt(users.emailVerificationExpiresAt, cooldownBoundary)))).returning({ id: users.id })
      : await db.update(users).set({ passwordResetHash: tokenHash, passwordResetExpiresAt: expiresAt })
        .where(and(base, eq(users.emailVerifiedAt, account.emailVerifiedAt!), or(isNull(users.passwordResetExpiresAt), lt(users.passwordResetExpiresAt, cooldownBoundary)))).returning({ id: users.id });
  } else {
    const base = and(eq(consumers.id, account.id), eq(consumers.email, account.email));
    issued = purpose === "verify"
      ? await db.update(consumers).set({ emailVerificationHash: tokenHash, emailVerificationExpiresAt: expiresAt })
        .where(and(base, isNull(consumers.emailVerifiedAt), or(isNull(consumers.emailVerificationExpiresAt), lt(consumers.emailVerificationExpiresAt, cooldownBoundary)))).returning({ id: consumers.id })
      : await db.update(consumers).set({ passwordResetHash: tokenHash, passwordResetExpiresAt: expiresAt })
        .where(and(base, eq(consumers.emailVerifiedAt, account.emailVerifiedAt!), or(isNull(consumers.passwordResetExpiresAt), lt(consumers.passwordResetExpiresAt, cooldownBoundary)))).returning({ id: consumers.id });
  }
  if (!issued.length) return "cooldown" as const;
  try {
    const link = accountActionLink(origin, kind, purpose, token);
    const action = purpose === "verify" ? "Confirmar seu e-mail" : "Redefinir sua senha";
    const result = await sendAccountEmail({ to: account.email, subject: "ServProx — " + action,
      text: action + " na ServProx:\n\n" + link + "\n\nEste link é de uso único e expira em " + (purpose === "verify" ? "24 horas" : "30 minutos") + ". Se não solicitou, ignore esta mensagem." });
    if (!result) { req.log.warn("ServProx account email was not accepted"); return "failed" as const; }
    return "sent" as const;
  } catch {
    // Never log a token, recipient, message body or SMTP exception containing credentials.
    req.log.warn("ServProx account email delivery failed");
    return "failed" as const;
  }
}

async function verifyEmail(kind: AccountKind, token: string) {
  const hash = accountTokenHash(token);
  const now = new Date();
  if (kind === "provider") {
    const [row] = await db.update(users).set({ emailVerifiedAt: now, emailVerificationHash: null, emailVerificationExpiresAt: null })
      .where(and(eq(users.emailVerificationHash, hash), gt(users.emailVerificationExpiresAt, now), eq(users.active, true), isNull(users.emailVerifiedAt))).returning({ id: users.id });
    return Boolean(row);
  }
  const [row] = await db.update(consumers).set({ emailVerifiedAt: now, emailVerificationHash: null, emailVerificationExpiresAt: null })
    .where(and(eq(consumers.emailVerificationHash, hash), gt(consumers.emailVerificationExpiresAt, now), isNull(consumers.emailVerifiedAt))).returning({ id: consumers.id });
  return Boolean(row);
}

async function resetPassword(kind: AccountKind, token: string, password: string) {
  const hash = accountTokenHash(token);
  const passwordHash = await hashPassword(password);
  const now = new Date();
  if (kind === "provider") {
    const [row] = await db.update(users).set({ passwordHash, passwordResetHash: null, passwordResetExpiresAt: null, sessionVersion: sql`${users.sessionVersion} + 1` })
      .where(and(eq(users.passwordResetHash, hash), gt(users.passwordResetExpiresAt, now), isNotNull(users.emailVerifiedAt), eq(users.active, true))).returning({ id: users.id });
    return Boolean(row);
  }
  return db.transaction(async tx => {
    const [row] = await tx.update(consumers).set({ passwordHash, passwordResetHash: null, passwordResetExpiresAt: null })
      .where(and(eq(consumers.passwordResetHash, hash), gt(consumers.passwordResetExpiresAt, now), isNotNull(consumers.emailVerifiedAt))).returning({ id: consumers.id });
    if (!row) return false;
    await tx.delete(sessions).where(eq(sessions.consumerId, row.id));
    return true;
  });
}

// Shared routes are mounted under /auth/account and /marketplace/consumer/security,
// so the existing restricted customer cookie remains scoped to the marketplace.
export function registerAccountSecurityRoutes(app: FastifyInstance, kind: AccountKind, prefix: string, resolveAccount: AccountResolver = providerAccount) {
  const requestRate = requestLimit();
  const completeRate = completeLimit();
  const accountFor = async (req: FastifyRequest) => {
    const session = await resolveAccount(req);
    return session ? accountById(kind, session.id) : null;
  };
  registerAccountPhoneRoutes(app, kind, prefix, accountFor);
  app.get(prefix + "/status", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const account = await accountFor(req);
    if (!account) return reply.code(401).send({ error: "Entre na sua conta para acessar a segurança." });
    const table = kind === "provider" ? users : consumers;
    const [phone] = await db.select({ phoneNumber:table.phoneNumber, phoneVerifiedAt:table.phoneVerifiedAt,
      pendingPhone:table.pendingPhone, pendingSid:table.phoneVerificationSid, expiresAt:table.phoneVerificationExpiresAt,
      attempts:table.phoneVerificationAttempts }).from(table).where(eq(table.id,account.id)).limit(1);
    const pending = phone?.pendingSid && phone.expiresAt && phone.expiresAt > new Date() && phone.attempts < 5;
    return { email: account.email, emailVerified: Boolean(account.emailVerifiedAt), mailAvailable: Boolean(mailOrigin()),
      phoneNumber:phone?.phoneNumber ?? null, phoneVerified:Boolean(phone?.phoneVerifiedAt),
      pendingPhone:pending ? phone.pendingPhone : null, smsAvailable:Boolean(verifyConfig()) };
  });
  app.post(prefix + "/request-verification", { preHandler: requestRate }, async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const account = await accountFor(req);
    if (!account) return reply.code(401).send({ error: "Entre na sua conta." });
    const origin = mailOrigin();
    if (!origin) return reply.code(503).send({ error: "Envio de e-mail ainda não configurado. Fale com o administrador." });
    if (account.emailVerifiedAt) return { message: "Seu e-mail já está confirmado." };
    const result = await issueAndDeliver(kind, "verify", account, origin, req);
    if (result === "failed") return reply.code(502).send({ error: "Não foi possível enviar a confirmação. Aguarde um minuto e tente novamente." });
    if (result === "cooldown") return reply.code(429).send({ error: "Aguarde um minuto antes de solicitar outro link." });
    return reply.code(202).send({ message: "E-mail aceito para envio. Confira sua caixa de entrada e a pasta de spam." });
  });
  app.post(prefix + "/request-reset", { preHandler: requestRate }, async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const parsed = z.object({ email: emailSchema }).strict().safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: "Informe um e-mail válido." });
    const origin = mailOrigin();
    if (!origin) return reply.code(503).send({ error: "Recuperação por e-mail ainda não configurada. Fale com o administrador." });
    const account = await verifiedAccountByEmail(kind, parsed.data.email);
    // A detached, bounded SMTP attempt prevents the response timing from disclosing
    // whether the address exists. No token or address is returned to the requester.
    if (account) void issueAndDeliver(kind, "reset", account, origin, req).catch(() => req.log.warn("ServProx account recovery request failed"));
    return reply.code(202).send({ message: genericReset });
  });
  app.post(prefix + "/verify", { preHandler: completeRate }, async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const parsed = z.object({ token: tokenSchema }).strict().safeParse(req.body);
    if (!parsed.success || !await verifyEmail(kind, parsed.data.token)) return reply.code(400).send({ error: invalidLink });
    return { message: "E-mail confirmado. Sua conta está mais protegida." };
  });
  app.post(prefix + "/reset", { preHandler: completeRate }, async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const parsed = z.object({ token: tokenSchema, password: passwordSchema }).strict().safeParse(req.body);
    if (!parsed.success || !await resetPassword(kind, parsed.data.token, parsed.data.password)) return reply.code(400).send({ error: invalidLink });
    if (kind === "provider") clearSessionCookie(reply);
    // Consumer sessions were deleted from the database; their stale cookie is unusable.
    return { message: "Senha redefinida. Entre novamente com a nova senha." };
  });
  if (kind === "provider") app.post(prefix + "/change-password", { preHandler: completeRate }, async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const account = await accountFor(req);
    if (!account) return reply.code(401).send({ error: "Entre na sua conta." });
    const parsed = z.object({ currentPassword: z.string().min(1).max(128), newPassword: passwordSchema }).strict().safeParse(req.body);
    if (!parsed.success || parsed.data.currentPassword === parsed.data.newPassword) return reply.code(400).send({ error: "Informe uma nova senha diferente, com 12 a 128 caracteres." });
    const [user] = await db.select({ passwordHash: users.passwordHash, sessionVersion: users.sessionVersion }).from(users).where(and(eq(users.id, account.id), eq(users.active, true))).limit(1);
    if (!await verifyLoginPassword(parsed.data.currentPassword, user?.passwordHash) || !user?.passwordHash) return reply.code(400).send({ error: "Senha atual incorreta." });
    if (!validSessionVersion(req.user?.sessionVersion, user.sessionVersion)) return reply.code(401).send({ error: "Sessão expirada. Entre novamente." });
    const passwordHash = await hashPassword(parsed.data.newPassword);
    const [changed] = await db.update(users).set({ passwordHash, sessionVersion: sql`${users.sessionVersion} + 1`, passwordResetHash: null, passwordResetExpiresAt: null })
      .where(and(eq(users.id, account.id), eq(users.active, true), eq(users.passwordHash, user.passwordHash), eq(users.sessionVersion, user.sessionVersion))).returning({ id: users.id });
    if (!changed) return reply.code(409).send({ error: "A senha ou sessão mudou. Entre novamente." });
    clearSessionCookie(reply);
    return { message: "Senha atualizada. Todas as sessões foram encerradas." };
  });
}

