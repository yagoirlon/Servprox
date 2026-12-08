import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";

const url = process.env.SERVPROX_TEST_DATABASE_URL;
test("account verification, single-use recovery and revoked sessions for both account kinds", { skip: !url }, async () => {
  process.env.DATABASE_URL = url!;
  process.env.NODE_ENV = "test";
  const [{ default: Fastify }, { default: jwt }, { db, orgs, users, marketplaceConsumers }, { eq }, { authRoutes }, { consumerRoutes }, { providerSessionTrusted }, { newAccountToken }, { hashPassword }] = await Promise.all([
    import("fastify"), import("@fastify/jwt"), import("@ofp/db"), import("drizzle-orm"), import("../src/routes/auth.js"), import("../src/marketplace-consumer.js"), import("../src/account-security.js"), import("../src/account-security-primitives.js"), import("../src/auth.js"),
  ]);
  const app = Fastify();
  await app.register(jwt, { secret: "isolated-account-security-integration-secret", trusted: (req, token) => providerSessionTrusted(req, token as import("../src/auth.js").JwtClaims) });
  await app.register(authRoutes, { prefix: "/api/auth" });
  await app.register(consumerRoutes, { prefix: "/api/marketplace" });
  await app.ready();
  const password = "initial-test-pass-123";
  const replacement = "replacement-test-pass-456";
  const [org] = await db.insert(orgs).values({ name: "Security test " + randomUUID() }).returning();
  let consumerId: string | undefined;
  try {
    const [user] = await db.insert(users).values({ orgId: org.id, name: "Teste", email: randomUUID() + "@example.test", passwordHash: await hashPassword(password), role: "owner" }).returning();
    const [consumer] = await db.insert(marketplaceConsumers).values({ name: "Teste", email: randomUUID() + "@example.test", passwordHash: await hashPassword(password) }).returning();
    consumerId = consumer.id;
    const post = (url: string, payload: object) => app.inject({ method: "POST", url, payload });
    const providerLogin = await post("/api/auth/login", { email: user.email, password });
    assert.equal(providerLogin.statusCode, 200, providerLogin.body);
    const providerHeader = { authorization: "Bearer " + providerLogin.json().token };
    const consumerLogin = await post("/api/marketplace/consumer/login", { email: consumer.email, password });
    assert.equal(consumerLogin.statusCode, 200, consumerLogin.body);
    const header = consumerLogin.headers["set-cookie"];
    const consumerHeader = { cookie: (Array.isArray(header) ? header[0] : header)!.split(";")[0] };
    for (const kind of ["provider", "consumer"] as const) {
      const base = kind === "provider" ? "/api/auth/account" : "/api/marketplace/consumer/security";
      const headers = kind === "provider" ? providerHeader : consumerHeader;
      const status = await app.inject({ url: base + "/status", headers });
      assert.equal(status.statusCode, 200, status.body);
      assert.equal(status.json().emailVerified, false);
      assert.equal((await app.inject({ url: base + "/status" })).statusCode, 401);
      const verified = newAccountToken("verify");
      // Simulate delivery with a database fixture; no real mail is sent.
      const verificationValues = { emailVerificationHash: verified.tokenHash, emailVerificationExpiresAt: verified.expiresAt };
      if (kind === "provider") await db.update(users).set(verificationValues).where(eq(users.id, user.id));
      else await db.update(marketplaceConsumers).set(verificationValues).where(eq(marketplaceConsumers.id, consumer.id));
      assert.equal((await post(base + "/reset", { token: verified.token, password: replacement })).statusCode, 400);
      assert.equal((await post(base + "/verify", { token: verified.token })).statusCode, 200);
      assert.equal((await post(base + "/verify", { token: verified.token })).statusCode, 400);
      const expired = newAccountToken("reset", Date.now() - 60 * 60_000);
      const reset = newAccountToken("reset");
      for (const [fixture, expected] of [[expired, 400], [reset, 200]] as const) {
        const resetValues = { passwordResetHash: fixture.tokenHash, passwordResetExpiresAt: fixture.expiresAt };
        if (kind === "provider") await db.update(users).set(resetValues).where(eq(users.id, user.id));
        else await db.update(marketplaceConsumers).set(resetValues).where(eq(marketplaceConsumers.id, consumer.id));
        assert.equal((await post(base + "/reset", { token: fixture.token, password: replacement })).statusCode, expected);
      }
      assert.equal((await post(base + "/reset", { token: reset.token, password: replacement })).statusCode, 400);
      assert.equal((await app.inject({ url: base + "/status", headers })).statusCode, 401);
      const login = kind === "provider" ? "/api/auth/login" : "/api/marketplace/consumer/login";
      const email = kind === "provider" ? user.email : consumer.email;
      assert.equal((await post(login, { email, password })).statusCode, 401);
      assert.equal((await post(login, { email, password: replacement })).statusCode, 200);
    }
  } finally {
    if (consumerId) await db.delete(marketplaceConsumers).where(eq(marketplaceConsumers.id, consumerId));
    await db.delete(orgs).where(eq(orgs.id, org.id));
    await app.close();
  }
});

