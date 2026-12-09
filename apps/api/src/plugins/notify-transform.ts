// Native notifier transforms. First-party notifier plugins (Slack/Discord/ntfy)
// don't speak the OFP event envelope — they want a human-readable message in
// their own shape. These pure helpers turn an event into the right delivery
// request so the bus can POST it directly to the user's incoming webhook.
//
// Pure + deterministic (no Date.now, no signing) → unit-testable.
import { formatMoney } from "@ofp/shared";

export type NotifyTransform = "slack" | "discord" | "ntfy";

export interface DeliveryRequest {
  headers: Record<string, string>;
  body: string;
}

/** Is this plugin a native notifier (vs the default signed-envelope delivery)? */
export function isNotifyTransform(t: string): t is NotifyTransform {
  return t === "slack" || t === "discord" || t === "ntfy";
}

const num = (v: unknown): number => (typeof v === "number" ? v : 0);
const str = (v: unknown): string => (typeof v === "string" ? v : "");

const EVENT_TITLES: Record<string, string> = { "job.created": "Novo serviço", "job.updated": "Serviço atualizado", "invoice.created": "Fatura criada", "invoice.paid": "Fatura paga", "payment.received": "Pagamento recebido", "customer.created": "Novo cliente", "estimate.accepted": "Orçamento aprovado" };
function paymentLabel(method: string) { return ({card:"cartão",cash:"dinheiro",check:"cheque",bank_transfer:"transferência",pix:"PIX",manual:"manual"} as Record<string,string>)[method] ?? (method || "manual"); }

/** A short human-readable line describing the event. */
export function formatNotification(kind: string, data: Record<string, unknown>): string {
  switch (kind) {
    case "job.created":
      return `🆕 Novo serviço: ${str(data.title) || "sem título"}`;
    case "job.updated":
      return `✏️ Serviço atualizado: ${str(data.title) || str(data.id)}`;
    case "invoice.created":
      return `🧾 Fatura ${str(data.number) || "sem número"} criada — ${formatMoney(num(data.total))}`;
    case "invoice.paid":
      return `✅ Fatura ${str(data.number) || "sem número"} paga — ${formatMoney(num(data.total))}`;
    case "payment.received":
      return `💵 Pagamento de ${formatMoney(num(data.amount))} (${paymentLabel(str(data.method))}) na fatura ${str(data.number)}`;
    case "customer.created":
      return `👤 Novo cliente: ${str(data.name) || str(data.id)}`;
    case "estimate.accepted":
      return `📝 Orçamento aprovado — ${formatMoney(num(data.total))}`;
    default:
      return `ServProx: ${kind}`;
  }
}

/** Short title for channels that support one (ntfy). */
export function titleFor(kind: string): string {
  return `ServProx · ${EVENT_TITLES[kind] ?? kind}`;
}

/**
 * Build the delivery request body+headers for a native notifier target. The URL
 * is the user's own incoming webhook (Slack/Discord) or ntfy topic endpoint, so
 * no OFP signature is attached — the secret URL is the credential.
 */
export function toNotificationDelivery(
  transform: NotifyTransform,
  kind: string,
  data: Record<string, unknown>,
): DeliveryRequest {
  const message = formatNotification(kind, data);
  switch (transform) {
    case "slack":
      return { headers: { "content-type": "application/json" }, body: JSON.stringify({ text: message }) };
    case "discord":
      return { headers: { "content-type": "application/json" }, body: JSON.stringify({ content: message }) };
    case "ntfy":
      return {
        headers: { "content-type": "text/plain", Title: titleFor(kind) },
        body: message,
      };
  }
}
