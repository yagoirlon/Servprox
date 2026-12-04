// WhatsApp customer messaging (Fase 3). Sends approved template messages
// through Meta's WhatsApp Cloud API, with a console provider as the
// development fallback so nothing breaks when the credentials are absent.
// Every attempted send is recorded in whatsapp_deliveries, which is also
// the history shown on the customer page.
//
// Env vars: WHATSAPP_ACCESS_TOKEN, WHATSAPP_PHONE_NUMBER_ID,
// WHATSAPP_API_VERSION (default "v21.0"). Without the token/number id the
// console provider is used and messages are only logged, never sent.
// Templates must be created and approved in Meta's WhatsApp Manager first;
// an unapproved template name makes Meta reject the send and the delivery
// is recorded as failed with Meta's error.
//
// No payment link is built anywhere here (Fase 2 was skipped): the
// invoice template only carries the existing customer portal link.
import { and, desc, eq, gte } from "drizzle-orm";
import { db, customers, jobs, orgs, portalLinks, users, whatsappDeliveries } from "@ofp/db";
import {
  formatMoney,
  formatWhatsAppDateTime,
  mergeBusinessSettings,
  renderWhatsAppTemplate,
  resolveWhatsAppProvider,
  shouldSendWhatsApp,
  toWhatsAppE164,
  WHATSAPP_TEMPLATES,
  type WhatsAppEvent,
  type WhatsAppProvider,
  type WhatsAppSkipReason,
} from "@ofp/shared";
export { resolveWhatsAppProvider, shouldSendWhatsApp, type WhatsAppProvider, type WhatsAppSkipReason } from "@ofp/shared";
import { decryptPortalToken, portalLinkEncryptionKey, portalLinkStatus } from "./portal-links.js";
import { resolveJwtSecret, resolvePublicWebUrl } from "./runtime-security.js";

export interface WhatsAppDeliveryDTO {
  id: string;
  orgId: string;
  customerId: string;
  jobId: string | null;
  event: WhatsAppEvent;
  templateName: string;
  recipient: string;
  body: string;
  status: string;
  attempts: number;
  messageId: string | null;
  error: string | null;
  sentAt: string | null;
  createdAt: string;
}

export function whatsappDeliveryView(row: typeof whatsappDeliveries.$inferSelect): WhatsAppDeliveryDTO {
  return {
    id: row.id,
    orgId: row.orgId,
    customerId: row.customerId,
    jobId: row.jobId,
    event: row.event as WhatsAppEvent,
    templateName: row.templateName,
    recipient: row.recipient,
    body: row.body,
    status: row.status,
    attempts: row.attempts,
    messageId: row.messageId,
    error: row.error,
    sentAt: row.sentAt ? row.sentAt.toISOString() : null,
    createdAt: row.createdAt.toISOString(),
  };
}

export function listWhatsAppDeliveries(
  orgId: string,
  filter: { customerId?: string; jobId?: string },
) {
  const clauses = [eq(whatsappDeliveries.orgId, orgId)];
  if (filter.customerId) clauses.push(eq(whatsappDeliveries.customerId, filter.customerId));
  if (filter.jobId) clauses.push(eq(whatsappDeliveries.jobId, filter.jobId));
  return db
    .select()
    .from(whatsappDeliveries)
    .where(and(...clauses))
    .orderBy(desc(whatsappDeliveries.createdAt))
    .limit(100);
}

/**
 * Pure gate: decides whether a WhatsApp message may be sent to this
 * customer for this event. The opt-out check lives here so every call
 * site — API triggers, worker, test endpoint — respects it the same way.
 */
async function recentlySent(
  orgId: string,
  customerId: string,
  jobId: string | null,
  event: WhatsAppEvent,
  now: Date = new Date(),
): Promise<boolean> {
  if (!jobId) return false;
  const since = new Date(now.getTime() - 24 * 3_600_000);
  const [row] = await db
    .select({ id: whatsappDeliveries.id })
    .from(whatsappDeliveries)
    .where(
      and(
        eq(whatsappDeliveries.orgId, orgId),
        eq(whatsappDeliveries.customerId, customerId),
        eq(whatsappDeliveries.jobId, jobId),
        eq(whatsappDeliveries.event, event),
        eq(whatsappDeliveries.status, "sent"),
        gte(whatsappDeliveries.createdAt, since),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** Records a customer-level skip (opt-out, no phone, no portal link) in history. */
export async function recordWhatsAppSkipped(input: {
  orgId: string;
  customerId: string;
  jobId?: string | null;
  event: WhatsAppEvent;
  recipient: string;
  body: string;
  reason: WhatsAppSkipReason;
}): Promise<WhatsAppDeliveryDTO> {
  const [row] = await db
    .insert(whatsappDeliveries)
    .values({
      orgId: input.orgId,
      customerId: input.customerId,
      jobId: input.jobId ?? null,
      event: input.event,
      templateName: WHATSAPP_TEMPLATES[input.event].templateName,
      recipient: input.recipient,
      body: input.body,
      status: "skipped",
      attempts: 0,
      error: input.reason,
    })
    .returning();
  return whatsappDeliveryView(row);
}

export interface SendWhatsAppEventInput {
  orgId: string;
  customer: { id: string; name: string; phone?: string | null; whatsappOptOut?: boolean | null };
  event: WhatsAppEvent;
  jobId?: string | null;
  variables: Record<string, string | number | null | undefined>;
  /** Skip when the same event was already sent for this job in the last 24h. */
  dedupe?: boolean;
  /** Injected for tests; defaults to the environment-resolved provider. */
  provider?: WhatsAppProvider;
}

/**
 * Renders, gates, sends and logs one WhatsApp template message. Returns
 * null when WhatsApp (or this event) is disabled for the org — a config
 * state, not a delivery — and a "skipped" row for customer-level reasons.
 */
export async function sendWhatsAppEvent(
  input: SendWhatsAppEventInput,
): Promise<WhatsAppDeliveryDTO | { skipped: WhatsAppSkipReason } | null> {
  const [org] = await db.select().from(orgs).where(eq(orgs.id, input.orgId));
  const settings = mergeBusinessSettings(org?.businessSettings);
  const gate = shouldSendWhatsApp(input.customer, settings, input.event);
  if (!gate.ok) {
    if (gate.reason === "whatsapp_disabled" || gate.reason === "event_disabled") return null;
    const body = renderWhatsAppTemplate(input.event, {
      companyName: org?.name ?? "",
      customerName: input.customer.name,
      ...input.variables,
    });
    const skipped = await recordWhatsAppSkipped({
      orgId: input.orgId,
      customerId: input.customer.id,
      jobId: input.jobId ?? null,
      event: input.event,
      recipient: input.customer.phone ?? "",
      body,
      reason: gate.reason,
    });
    return { ...skipped, skipped: gate.reason } as WhatsAppDeliveryDTO & { skipped: WhatsAppSkipReason };
  }

  if (input.dedupe && (await recentlySent(input.orgId, input.customer.id, input.jobId ?? null, input.event))) {
    return { skipped: "duplicate" };
  }

  const template = WHATSAPP_TEMPLATES[input.event];
  const body = renderWhatsAppTemplate(input.event, {
    companyName: org?.name ?? "",
    customerName: input.customer.name,
    ...input.variables,
  });
  const [row] = await db
    .insert(whatsappDeliveries)
    .values({
      orgId: input.orgId,
      customerId: input.customer.id,
      jobId: input.jobId ?? null,
      event: input.event,
      templateName: template.templateName,
      recipient: gate.to,
      body,
      status: "pending",
    })
    .returning();

  const provider = input.provider ?? resolveWhatsAppProvider().provider;
  const allVariables = { companyName: org?.name ?? "", customerName: input.customer.name, ...input.variables };
  const result = await provider.send({
    to: gate.to,
    templateName: template.templateName,
    languageCode: "pt_BR",
    // Meta templates take positional parameters, in the order the template
    // declares its variables; every variable is always sent (the sender
    // defaults technicianName to "nossa equipe" when unassigned).
    bodyParameters: template.variables.map((name) => {
      const value = allVariables[name];
      return value == null ? "" : String(value);
    }),
    bodyText: body,
  });
  const [updated] = await db
    .update(whatsappDeliveries)
    .set({
      status: result.ok ? "sent" : "failed",
      attempts: 1,
      messageId: result.ok ? (result.messageId ?? null) : null,
      error: result.ok ? null : (result.error ?? "delivery failed"),
      sentAt: result.ok ? new Date() : null,
      updatedAt: new Date(),
    })
    .where(eq(whatsappDeliveries.id, row.id))
    .returning();
  return whatsappDeliveryView(updated);
}

/** Resolves the customer's latest active portal link URL, or null. */
export async function resolveCustomerPortalLink(orgId: string, customerId: string): Promise<string | null> {
  const [link] = await db
    .select()
    .from(portalLinks)
    .where(and(eq(portalLinks.orgId, orgId), eq(portalLinks.customerId, customerId)))
    .orderBy(desc(portalLinks.createdAt))
    .limit(1);
  if (!link || portalLinkStatus(link) !== "active" || !link.tokenCipher) return null;
  const token = decryptPortalToken(link.tokenCipher, portalLinkEncryptionKey(resolveJwtSecret()));
  if (!token) return null;
  return `${resolvePublicWebUrl()}/p/${token}`;
}

export interface JobWhatsAppInput {
  orgId: string;
  jobId: string;
  event: WhatsAppEvent;
  /** Datetime shown in the message; defaults to the job's scheduledAt. */
  dateTime?: Date | string | null;
  invoiceNumber?: string;
  invoiceTotalCents?: number;
  portalLink?: string | null;
}

/**
 * Loads the job, customer, org and technician for a job event and sends the
 * matching WhatsApp template. Used by the job/appointment/invoice triggers
 * and by the worker reminder sweep so every path shares one gate, one
 * render and one history. Fire-and-forget callers must catch: this never
 * throws for a skipped send, but database/provider failures propagate.
 */
export async function sendJobWhatsAppEvent(
  input: JobWhatsAppInput,
): Promise<WhatsAppDeliveryDTO | { skipped: WhatsAppSkipReason } | null> {
  const [job] = await db
    .select()
    .from(jobs)
    .where(and(eq(jobs.orgId, input.orgId), eq(jobs.id, input.jobId)));
  if (!job) return null;
  const [customer] = await db
    .select()
    .from(customers)
    .where(and(eq(customers.orgId, input.orgId), eq(customers.id, job.customerId)));
  if (!customer) return null;

  let technicianName: string | null = null;
  if (job.assignedTo) {
    const [technician] = await db
      .select({ name: users.name })
      .from(users)
      .where(eq(users.id, job.assignedTo));
    technicianName = technician?.name ?? null;
  }
  // Meta templates take positional parameters, so every variable is always
  // present: default the technician instead of leaving an empty slot.
  const displayTechnician =
    technicianName ?? (input.event === "technician_on_way" ? "O técnico" : "nossa equipe");

  const variables: Record<string, string | number | null | undefined> = {
    serviceTitle: job.title,
    dateTime: formatWhatsAppDateTime(input.dateTime ?? job.scheduledAt),
    technicianName: displayTechnician,
  };
  if (input.event === "invoice_available") {
    if (!input.portalLink) {
      const [org] = await db.select().from(orgs).where(eq(orgs.id, input.orgId));
      const body = renderWhatsAppTemplate("invoice_available", {
        companyName: org?.name ?? "",
        customerName: customer.name,
        invoiceNumber: input.invoiceNumber ?? "",
        invoiceTotal: input.invoiceTotalCents !== undefined ? formatMoney(input.invoiceTotalCents) : "",
        portalLink: "",
      });
      const skipped = await recordWhatsAppSkipped({
        orgId: input.orgId,
        customerId: customer.id,
        jobId: job.id,
        event: "invoice_available",
        recipient: customer.phone ?? "",
        body,
        reason: "no_portal_link",
      });
      return { ...skipped, skipped: "no_portal_link" as const };
    }
    variables.invoiceNumber = input.invoiceNumber ?? "";
    variables.invoiceTotal = input.invoiceTotalCents !== undefined ? formatMoney(input.invoiceTotalCents) : "";
    variables.portalLink = input.portalLink;
  }

  return sendWhatsAppEvent({
    orgId: input.orgId,
    customer,
    event: input.event,
    jobId: job.id,
    variables,
    dedupe: true,
  });
}

/**
 * Test send for the operator: renders an event template with sample data
 * and sends it to one phone number. It does not check org settings or
 * opt-out (the operator types the number in) and it is not recorded in
 * whatsapp_deliveries — it is a connectivity check, not a customer message.
 * Requires the Cloud API to be configured and the template to be approved
 * in Meta's WhatsApp Manager.
 */
export async function renderWhatsAppTest(
  provider: WhatsAppProvider,
  phone: string,
  event: WhatsAppEvent,
): Promise<
  | { ok: true; to: string; templateName: string; messageId?: string }
  | { ok: false; error: string }
> {
  const to = toWhatsAppE164(phone);
  if (!to) return { ok: false, error: "invalid phone number" };
  const tomorrow = new Date(Date.now() + 24 * 3_600_000);
  tomorrow.setHours(9, 0, 0, 0);
  const template = WHATSAPP_TEMPLATES[event];
  const variables: Record<string, string> = {
    companyName: "Servprox (teste)",
    customerName: "Cliente de teste",
    serviceTitle: "Reparo de geladeira (exemplo)",
    dateTime: formatWhatsAppDateTime(tomorrow),
    technicianName: "nossa equipe",
    invoiceNumber: "INV-1000",
    invoiceTotal: formatMoney(10000),
    portalLink: "https://portal.example.test/p/teste",
  };
  const body = renderWhatsAppTemplate(event, variables);
  const result = await provider.send({
    to,
    templateName: template.templateName,
    languageCode: "pt_BR",
    bodyParameters: template.variables.map((name) => variables[name] ?? ""),
    bodyText: body,
  });
  if (!result.ok) return { ok: false, error: result.error ?? "test send failed" };
  return { ok: true, to, templateName: template.templateName, messageId: result.messageId };
}
