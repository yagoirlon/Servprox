import { createHmac, timingSafeEqual } from "node:crypto";
import { z } from "zod";

const claimsSchema = z.object({
  jobId: z.string().uuid(),
  orgId: z.string().uuid(),
  customerId: z.string().uuid(),
  exp: z.number().int(),
}).strict();
export type ReviewClaims = z.infer<typeof claimsSchema>;

function signature(payload: string, secret: string) {
  return createHmac("sha256", secret).update("servprox-review-v1:" + payload).digest();
}

export function signReviewToken(claims: ReviewClaims, secret: string) {
  const payload = Buffer.from(JSON.stringify(claimsSchema.parse(claims))).toString("base64url");
  return payload + "." + signature(payload, secret).toString("base64url");
}

export function verifyReviewToken(token: string, secret: string, now = Date.now()): ReviewClaims | null {
  if (token.length > 2048 || !/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/.test(token)) return null;
  try {
    const [payload, mac] = token.split(".");
    if (!payload || !mac) return null;
    const actual = Buffer.from(mac, "base64url");
    const expected = signature(payload, secret);
    if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;
    const parsed = claimsSchema.safeParse(JSON.parse(Buffer.from(payload, "base64url").toString("utf8")));
    return parsed.success && parsed.data.exp > Math.floor(now / 1000) ? parsed.data : null;
  } catch {
    return null;
  }
}
