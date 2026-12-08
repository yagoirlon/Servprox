export type VerificationStatus = "unverified" | "pending" | "approved" | "rejected" | "revoked";
export type VerificationAction = "submit" | "withdraw" | "approve" | "reject" | "revoke" | "invalidate";

export function nextVerificationStatus(current: VerificationStatus, action: VerificationAction): VerificationStatus | null {
  if (action === "submit" && ["unverified", "rejected", "revoked"].includes(current)) return "pending";
  if (action === "withdraw" && current === "pending") return "unverified";
  if (action === "approve" && current === "pending") return "approved";
  if (action === "reject" && current === "pending") return "rejected";
  if (action === "revoke" && current === "approved") return "revoked";
  if (action === "invalidate" && current !== "unverified") return "unverified";
  return null;
}

type ReviewFields = { displayName: string; category: string; city: string; state: string; description: string; whatsapp: string; published: boolean };
export function reviewFieldsChanged(previous: ReviewFields, next: ReviewFields): boolean {
  return (["displayName", "category", "city", "state", "description", "whatsapp", "published"] as const).some(key => previous[key] !== next[key]);
}

export function verificationAdminAllowed(userId: string, configuredId: string | undefined): boolean {
  return Boolean(configuredId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(configuredId.trim()) && userId.toLowerCase() === configuredId.trim().toLowerCase());
}
