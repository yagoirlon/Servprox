import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { and, eq, sql } from "drizzle-orm";
import { db, orgs, users } from "@ofp/db";
import { billingCurrency, businessSettingsDefaults } from "@ofp/shared";
import { hashPassword, verifyLoginPassword, type JwtClaims } from "../auth.js";
import { createFixedWindowRateLimit, requestIpKey } from "../rate-limit.js";
import { publicRegistrationEnabled } from "../runtime-security.js";
import { clearSessionCookie, setSessionCookie } from "../session-cookie.js";
import { registerAccountSecurityRoutes } from "../account-security.js";
import { validSessionVersion } from "../account-security-primitives.js";

const registerBody = z.object({
  orgName: z.string().trim().min(1).max(200),
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().email().max(320),
  password: z.string().min(12).max(128),
});

const loginBody = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(128),
});

const registerRateLimit = createFixedWindowRateLimit({
  max: 5,
  windowMs: 60 * 60 * 1000,
  key: requestIpKey,
});

const loginIpLimit = createFixedWindowRateLimit({ max: 40, windowMs: 15 * 60 * 1000, key: requestIpKey });

const loginRateLimit = createFixedWindowRateLimit({
  max: 10,
  windowMs: 15 * 60 * 1000,
  key: (request: FastifyRequest) => {
    const email = typeof (request.body as { email?: unknown } | undefined)?.email === "string"
      ? (request.body as { email: string }).email.trim().toLowerCase()
      : "unknown";
    return `${requestIpKey(request)}:${email}`;
  },
});

function signUserToken(app: FastifyInstance, user: {
  id: string;
  orgId: string;
  role: string;
  name: string;
  email: string;
  sessionVersion: number;
}) {
  return app.jwt.sign({
    userId: user.id,
    orgId: user.orgId,
    role: user.role,
    name: user.name,
    email: user.email,
    sessionVersion: user.sessionVersion,
  } as Parameters<typeof app.jwt.sign>[0]);
}

function publicUser(user: { id: string; name: string; email: string; role: string }) {
  return { id: user.id, name: user.name, email: user.email, role: user.role };
}

export async function authRoutes(app: FastifyInstance) {
  registerAccountSecurityRoutes(app, "provider", "/account");
  app.post("/register", { preHandler: registerRateLimit }, async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    if (!publicRegistrationEnabled()) {
      return reply.code(403).send({
        error: "public registration is disabled",
        hint: "An owner can temporarily enable OFP_ALLOW_PUBLIC_REGISTRATION during controlled onboarding.",
      });
    }

    const parsed = registerBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
    const { orgName, name, password } = parsed.data;
    const email = parsed.data.email.toLowerCase();

    const result = await db.transaction(async (tx) => {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${email}))`);
      const [existing] = await tx.select({ id: users.id }).from(users).where(sql`lower(${users.email}) = ${email}`).limit(1);
      if (existing) return { conflict: true as const };

      const [org] = await tx.insert(orgs).values({ name: orgName, ...(billingCurrency()==="BRL"?{timezone:"America/Sao_Paulo",businessSettings:{...businessSettingsDefaults(true)}}:{}) }).returning();
      const [user] = await tx
        .insert(users)
        .values({
          orgId: org.id,
          email,
          name,
          role: "owner",
          passwordHash: await hashPassword(password),
        })
        .returning();
      return { conflict: false as const, org, user };
    });

    if (result.conflict) {
      return reply.code(409).send({ error: "an account with this email already exists" });
    }

    const token = signUserToken(app, result.user);
    setSessionCookie(reply, token);
    return reply.code(201).send({
      token,
      user: publicUser(result.user),
      orgId: result.org.id,
    });
  });

  app.post("/login", { preHandler: [loginIpLimit, loginRateLimit] }, async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const parsed = loginBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
    const email = parsed.data.email.toLowerCase();

    const matches = await db.select().from(users).where(sql`lower(${users.email}) = ${email}`).limit(2);
    const user = matches.length === 1 ? matches[0] : undefined;
    const passwordMatches = await verifyLoginPassword(parsed.data.password, user?.active ? user.passwordHash : undefined);
    if (!user || !user.active || !passwordMatches) {
      return reply.code(401).send({ error: "invalid credentials" });
    }
    const token = signUserToken(app, user);
    setSessionCookie(reply, token);
    return {
      token,
      user: publicUser(user),
      orgId: user.orgId,
    };
  });

  app.post("/logout", async (_req, reply) => {
    reply.header("Cache-Control", "no-store");
    clearSessionCookie(reply);
    return { ok: true };
  });

  app.get("/me", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    try { await req.jwtVerify(); } catch { return reply.code(401).send({ error: "unauthorized" }); }
    const claims = req.user as JwtClaims;
    if (!z.string().uuid().safeParse(claims.userId).success || !z.string().uuid().safeParse(claims.orgId).success) return reply.code(401).send({error:"unauthorized"});
    const [user] = await db.select({id:users.id,name:users.name,email:users.email,role:users.role,sessionVersion:users.sessionVersion}).from(users)
      .where(and(eq(users.id,claims.userId),eq(users.orgId,claims.orgId),eq(users.active,true))).limit(1);
    if (!user || user.role!==claims.role || !validSessionVersion(claims.sessionVersion,user.sessionVersion)) return reply.code(401).send({error:"unauthorized"});
    return publicUser(user);
  });
}

