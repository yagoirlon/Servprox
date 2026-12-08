import assert from "node:assert/strict";
import test from "node:test";
import { hashPassword, verifyPassword, verifyLoginPassword } from "../src/auth.js";
import { accountActionLink, accountTokenHash, newAccountToken, TOKEN_TTL_MS, TOKEN_COOLDOWN_MS, isAccountToken, validSessionVersion, devAuthBypassAllowed } from "../src/account-security-primitives.js";
import { resolveCorsOrigin } from "../src/runtime-security.js";

test("account tokens are unpredictable, hashed, and expire according to purpose", () => {
  const now = 1780000000000;
  const reset = newAccountToken("reset", now);
  const verify = newAccountToken("verify", now);
  assert.ok(isAccountToken(reset.token));
  assert.notEqual(reset.token, verify.token);
  assert.notEqual(reset.token, reset.tokenHash);
  assert.equal(reset.tokenHash, accountTokenHash(reset.token));
  assert.equal(reset.expiresAt.getTime(), now + 30 * 60_000);
  assert.equal(verify.expiresAt.getTime(), now + 24 * 60 * 60_000);
  assert.ok(TOKEN_COOLDOWN_MS < TOKEN_TTL_MS.reset);
});
test("security link has no token in path or query and is scoped to account and action", () => {
  const { token } = newAccountToken("verify");
  const url = new URL(accountActionLink("https://example.test", "consumer", "verify", token));
  assert.equal(url.pathname, "/seguranca");
  assert.equal(url.search, "");
  const fragment = new URLSearchParams(url.hash.slice(1));
  assert.equal(fragment.get("token"), token);
  assert.equal(fragment.get("kind"), "consumer");
  assert.equal(fragment.get("purpose"), "verify");
  assert.throws(() => accountActionLink("https://example.test", "provider", "reset", "invalid"));
});
test("legacy session tokens work only before revocation; malformed versions fail", () => {
  assert.equal(validSessionVersion(undefined, 0), true);
  assert.equal(validSessionVersion(0, 0), true);
  assert.equal(validSessionVersion(undefined, 1), false);
  assert.equal(validSessionVersion(0, 1), false);
  assert.equal(validSessionVersion(1, 1), true);
  assert.equal(validSessionVersion("1", 1), false);
  assert.equal(validSessionVersion(null, 0), false);
});
test("development bypass is explicit and impossible in production", () => {
  assert.equal(devAuthBypassAllowed({ NODE_ENV: "development" }), false);
  assert.equal(devAuthBypassAllowed({ NODE_ENV: "development", OFP_ALLOW_DEV_AUTH_BYPASS: "true" }), true);
  assert.equal(devAuthBypassAllowed({ NODE_ENV: "production", OFP_ALLOW_DEV_AUTH_BYPASS: "true" }), false);
  assert.equal(devAuthBypassAllowed({ NODE_ENV: "test" }), true);
});
test("development CORS is restricted by default and accepts configured origins", () => {
  assert.deepEqual(resolveCorsOrigin({ NODE_ENV: "development" }), ["http://localhost:3000", "http://127.0.0.1:3000"]);
  assert.equal(resolveCorsOrigin({ NODE_ENV: "development", CORS_ORIGIN: "http://localhost:4000" }), "http://localhost:4000");
  assert.throws(() => resolveCorsOrigin({ NODE_ENV: "development", CORS_ORIGIN: "*" }));
});
test("scrypt verifies valid credentials, rejects malformed/unknown hashes without errors", async () => {
  const password = "local-test-secret-123";
  const hash = await hashPassword(password);
  assert.notEqual(hash, await hashPassword(password));
  assert.equal(await verifyPassword(password, hash), true);
  assert.equal(await verifyPassword("incorrect", hash), false);
  assert.equal(await verifyLoginPassword(password, hash), true);
  assert.equal(await verifyLoginPassword(password, null), false);
  assert.equal(await verifyLoginPassword(password, "malformed"), false);
  assert.equal(await verifyPassword(password, "00:00"), false);
});

