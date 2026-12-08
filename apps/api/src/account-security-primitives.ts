import { createHash, randomBytes } from "node:crypto";

export type AccountKind = "provider" | "consumer";
export type AccountPurpose = "verify" | "reset";
export const TOKEN_TTL_MS = { verify: 24 * 60 * 60_000, reset: 30 * 60_000 } as const;
export const TOKEN_COOLDOWN_MS = 60_000;
export const isAccountToken = (value: string) => /^[a-f0-9]{64}$/.test(value);
export const accountTokenHash = (token: string) => createHash("sha256").update(token).digest("hex");
export function newAccountToken(purpose: AccountPurpose, now = Date.now()) {
  const token = randomBytes(32).toString("hex");
  return { token, tokenHash: accountTokenHash(token), expiresAt: new Date(now + TOKEN_TTL_MS[purpose]) };
}
export function accountActionLink(origin: string, kind: AccountKind, purpose: AccountPurpose, token: string) {
  if (!isAccountToken(token)) throw new Error("Invalid account token");
  const url = new URL("/seguranca", origin);
  url.hash = new URLSearchParams({ kind, purpose, token }).toString();
  return url.toString();
}
export function validSessionVersion(claimed: unknown, stored: number) {
  // Existing JWTs are version zero until the first password change or revocation.
  return (claimed === undefined ? 0 : claimed) === stored;
}
export function devAuthBypassAllowed(env: NodeJS.ProcessEnv = process.env) {
  return env.NODE_ENV !== "production" && (env.NODE_ENV === "test" || env.OFP_ALLOW_DEV_AUTH_BYPASS === "true");
}

