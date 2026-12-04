// WhatsApp customer messaging (Fase 3). Templates, phone normalization and
// per-event settings live here so the API, the worker and tests agree on
// what is sent. Templates use the same Mustache-style rendering as the email
// templates ({{variable}} substitution and {{#name}}…{{/name}} sections).
//
// IMPORTANT: the template names below (servprox_*) are the names that must be
// created and approved in Meta's WhatsApp Manager before production use.
// The Cloud API only delivers template messages with approved names; until a
// template is approved, Meta rejects the send and the delivery is recorded
// as failed with Meta's error. Free-form text is not sent here on purpose:
// outside the 24h customer-service window only approved templates are
// allowed by the WhatsApp Cloud API.
//
// Fase 2 (payments) was skipped by the user, so no payment link is ever
// built here: the invoice template only carries the existing customer
// portal link.
import { onlyDigits } from "./brazil.ts";
import { renderMessageTemplate, type TemplateVariables } from "./message-templates.ts";
import type { BusinessSettings } from "./business-settings.js";

export const WHATSAPP_EVENTS = [
  "appointment_confirmed",
  "appointment_reminder",
  "technician_on_way",
  "job_completed",
  "invoice_available",
] as const;

export type WhatsAppEvent = (typeof WHATSAPP_EVENTS)[number];

export const WHATSAPP_EVENT_LABELS: Record<WhatsAppEvent, string> = {
  appointment_confirmed: "Confirmação de agendamento",
  appointment_reminder: "Lembrete na véspera",
  technician_on_way: "Técnico a caminho",
  job_completed: "Serviço concluído",
  invoice_available: "Fatura disponível",
};

export interface WhatsAppTemplate {
  /** Name registered in Meta's WhatsApp Manager (must be approved). */
  templateName: string;
  /** Body text in pt-BR with {{variable}} placeholders. */
  body: string;
  variables: string[];
}

export const WHATSAPP_TEMPLATES: Record<WhatsAppEvent, WhatsAppTemplate> = {
  appointment_confirmed: {
    templateName: "servprox_agendamento_confirmado",
    body: "Olá, {{customerName}}! Seu agendamento com a {{companyName}} está confirmado: {{serviceTitle}}, em {{dateTime}}, com {{technicianName}}. Se precisar remarcar, responda esta mensagem.",
    variables: ["companyName", "customerName", "serviceTitle", "dateTime", "technicianName"],
  },
  appointment_reminder: {
    templateName: "servprox_lembrete_agendamento",
    body: "Olá, {{customerName}}! Lembrete da {{companyName}}: amanhã, {{dateTime}}, temos o serviço {{serviceTitle}}, com {{technicianName}}. Confirme sua presença respondendo esta mensagem.",
    variables: ["companyName", "customerName", "serviceTitle", "dateTime", "technicianName"],
  },
  technician_on_way: {
    templateName: "servprox_tecnico_a_caminho",
    body: "Olá, {{customerName}}! {{technicianName}} está a caminho para o serviço {{serviceTitle}}. Previsão de chegada em breve. — {{companyName}}",
    variables: ["companyName", "customerName", "serviceTitle", "technicianName"],
  },
  job_completed: {
    templateName: "servprox_servico_concluido",
    body: "Olá, {{customerName}}! O serviço {{serviceTitle}} foi concluído. Obrigado pela confiança na {{companyName}}! Se precisar de qualquer coisa, é só chamar.",
    variables: ["companyName", "customerName", "serviceTitle"],
  },
  invoice_available: {
    templateName: "servprox_fatura_disponivel",
    body: "Olá, {{customerName}}! Sua fatura {{invoiceNumber}} no valor de {{invoiceTotal}} já está disponível no portal da {{companyName}}: {{portalLink}}",
    variables: ["companyName", "customerName", "invoiceNumber", "invoiceTotal", "portalLink"],
  },
};

/** Renders the body of a WhatsApp template event. Unknown variables render empty. */
export function renderWhatsAppTemplate(event: WhatsAppEvent, variables: TemplateVariables): string {
  return renderMessageTemplate(WHATSAPP_TEMPLATES[event].body, variables);
}

/** Formats a date/time the way the WhatsApp templates show it (pt-BR). */
export function formatWhatsAppDateTime(value: Date | string | null | undefined): string {
  if (!value) return "";
  const date = typeof value === "string" ? new Date(value) : value;
  if (Number.isNaN(date.getTime())) return "";
  const day = date.toLocaleDateString("pt-BR", { day: "numeric", month: "short", year: "numeric" });
  const time = date.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  return `${day} às ${time}`;
}

/**
 * Normalizes a Brazilian phone (masked, with or without DDD/country code) to
 * E.164 for the WhatsApp Cloud API: "55" + DDD + number (12 or 13 digits).
 * Returns null when the number cannot be a valid Brazilian phone.
 */
export function toWhatsAppE164(phone: string | null | undefined): string | null {
  const digits = onlyDigits(phone);
  if (!digits) return null;
  const national = digits.startsWith("55") && (digits.length === 12 || digits.length === 13)
    ? digits.slice(2)
    : digits;
  if (national.length !== 10 && national.length !== 11) return null;
  return `55${national}`;
}

export interface WhatsAppSettings {
  /** Master switch: no WhatsApp message is sent while this is false. */
  enabled: boolean;
  /** Per-event toggles, so the org can silence one kind of message. */
  events: Record<WhatsAppEvent, boolean>;
}

export const DEFAULT_WHATSAPP_SETTINGS: WhatsAppSettings = {
  enabled: false,
  events: {
    appointment_confirmed: true,
    appointment_reminder: true,
    technician_on_way: true,
    job_completed: true,
    invoice_available: true,
  },
};

/** Merges stored WhatsApp settings over the defaults, tolerating old/partial data. */
export function normalizeWhatsAppSettings(input: unknown): WhatsAppSettings {
  const value = (input ?? {}) as Partial<WhatsAppSettings>;
  const events = (value.events ?? {}) as Partial<Record<WhatsAppEvent, boolean>>;
  return {
    enabled: value.enabled === true,
    events: {
      appointment_confirmed: events.appointment_confirmed !== false,
      appointment_reminder: events.appointment_reminder !== false,
      technician_on_way: events.technician_on_way !== false,
      job_completed: events.job_completed !== false,
      invoice_available: events.invoice_available !== false,
    },
  };
}

export const WHATSAPP_DELIVERY_STATUSES = ["pending", "sent", "failed", "skipped"] as const;
export type WhatsAppDeliveryStatus = (typeof WHATSAPP_DELIVERY_STATUSES)[number];

export type WhatsAppSkipReason =
  | "whatsapp_disabled"
  | "event_disabled"
  | "opted_out"
  | "no_phone"
  | "invalid_phone"
  | "no_portal_link"
  | "duplicate";

// ── Provider ──────────────────────────────────────────────────────────────
// Pure (no database): the API and the worker share these, and unit tests
// import them from here without node_modules.

export const WHATSAPP_API_VERSION_DEFAULT = "v21.0";

export interface WhatsAppSendResult {
  ok: boolean;
  messageId?: string;
  error?: string;
}

export interface WhatsAppProvider {
  readonly name: "cloud-api" | "console";
  send(input: {
    to: string;
    templateName: string;
    languageCode: string;
    bodyParameters: string[];
    bodyText: string;
  }): Promise<WhatsAppSendResult>;
}

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>;

/** Meta WhatsApp Cloud API: POST /{version}/{phone-number-id}/messages. */
export class CloudApiWhatsAppProvider implements WhatsAppProvider {
  readonly name = "cloud-api" as const;
  private readonly accessToken: string;
  private readonly phoneNumberId: string;
  private readonly apiVersion: string;
  private readonly fetchImpl: FetchFn;

  constructor(
    accessToken: string,
    phoneNumberId: string,
    apiVersion: string = WHATSAPP_API_VERSION_DEFAULT,
    fetchImpl: FetchFn = fetch,
  ) {
    this.accessToken = accessToken;
    this.phoneNumberId = phoneNumberId;
    this.apiVersion = apiVersion;
    this.fetchImpl = fetchImpl;
  }

  async send(input: {
    to: string;
    templateName: string;
    languageCode: string;
    bodyParameters: string[];
    bodyText: string;
  }): Promise<WhatsAppSendResult> {
    const url = `https://graph.facebook.com/${this.apiVersion}/${this.phoneNumberId}/messages`;
    let response: Response;
    try {
      response = await this.fetchImpl(url, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${this.accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to: input.to,
          type: "template",
          template: {
            name: input.templateName,
            language: { code: input.languageCode },
            components: [
              {
                type: "body",
                parameters: input.bodyParameters.map((text) => ({ type: "text", text })),
              },
            ],
          },
        }),
      });
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : "network error" };
    }
    const payload = (await response.json().catch(() => null)) as
      | { messages?: Array<{ id?: string }>; error?: { message?: string; code?: number } }
      | null;
    if (!response.ok) {
      const detail = payload?.error?.message ?? `WhatsApp API error ${response.status}`;
      return { ok: false, error: detail };
    }
    const messageId = payload?.messages?.[0]?.id;
    return { ok: true, messageId };
  }
}

/** Development fallback: logs the message instead of sending it. */
export class ConsoleWhatsAppProvider implements WhatsAppProvider {
  readonly name = "console" as const;
  async send(input: {
    to: string;
    templateName: string;
    languageCode: string;
    bodyParameters: string[];
    bodyText: string;
  }): Promise<WhatsAppSendResult> {
    console.log(`[whatsapp:${input.templateName}] to ${input.to} — ${input.bodyText}`);
    return { ok: true, messageId: `dev-${Date.now()}` };
  }
}

export interface WhatsAppProviderResolution {
  provider: WhatsAppProvider;
  /** True only when the Cloud API credentials are present. */
  configured: boolean;
}

export function resolveWhatsAppProvider(env: NodeJS.ProcessEnv = process.env): WhatsAppProviderResolution {
  const accessToken = env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = env.WHATSAPP_PHONE_NUMBER_ID;
  if (accessToken && phoneNumberId) {
    return {
      provider: new CloudApiWhatsAppProvider(
        accessToken,
        phoneNumberId,
        env.WHATSAPP_API_VERSION || WHATSAPP_API_VERSION_DEFAULT,
      ),
      configured: true,
    };
  }
  return { provider: new ConsoleWhatsAppProvider(), configured: false };
}

/**
 * Pure gate: decides whether a WhatsApp message may be sent to this
 * customer for this event. The opt-out check lives here so every call
 * site — API triggers, worker, test endpoint — respects it the same way.
 */
export function shouldSendWhatsApp(
  customer: { phone?: string | null; whatsappOptOut?: boolean | null },
  settings: BusinessSettings,
  event: WhatsAppEvent,
): { ok: true; to: string } | { ok: false; reason: WhatsAppSkipReason } {
  if (!settings.whatsapp.enabled) return { ok: false, reason: "whatsapp_disabled" };
  if (!settings.whatsapp.events[event]) return { ok: false, reason: "event_disabled" };
  if (customer.whatsappOptOut) return { ok: false, reason: "opted_out" };
  if (!customer.phone) return { ok: false, reason: "no_phone" };
  const to = toWhatsAppE164(customer.phone);
  if (!to) return { ok: false, reason: "invalid_phone" };
  return { ok: true, to };
}
