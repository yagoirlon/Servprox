// Fail closed: platform authority is an explicit, verified owner identity, not an email or org role alone.
export function platformAdminAllowed(actor: { id: string; emailVerifiedAt: Date|null }, configured: string|undefined): boolean {
  const id = configured?.trim().toLowerCase();
  return !!id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id)
    && actor.id.toLowerCase() === id && !!actor.emailVerifiedAt;
}

export type CampaignAction = "activate_test"|"reject"|"stop_test";
export function campaignDecision(status: string, action: CampaignAction, published: boolean, blocked: boolean, expired: boolean): "test_active"|"cancelled"|null {
  if (action === "activate_test" && status === "pending" && published && !blocked) return "test_active";
  if (action === "reject" && status === "pending") return "cancelled";
  if (action === "stop_test" && status === "test_active" && !expired) return "cancelled";
  return null;
}
