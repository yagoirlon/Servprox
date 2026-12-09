// Runnable check (no DB needed):  node --import tsx --test test/notify-transform.test.ts
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  isNotifyTransform,
  formatNotification,
  toNotificationDelivery,
} from "../src/plugins/notify-transform.ts";

process.env.NEXT_PUBLIC_SERVPROX_CURRENCY = "BRL";

test("isNotifyTransform recognizes native targets only", () => {
  for (const t of ["slack", "discord", "ntfy"]) assert.equal(isNotifyTransform(t), true);
  for (const t of ["generic", "", "webhook"]) assert.equal(isNotifyTransform(t), false);
});

test("formatNotification renders money in reais and includes key fields", () => {
  assert.match(formatNotification("job.created", { title: "AC tune-up" }), /AC tune-up/);
  assert.equal(
    formatNotification("invoice.paid", { number: "INV-1001", total: 18900 }),
    "✅ Fatura INV-1001 paga — R$\u00a0189,00",
  );
  assert.equal(
    formatNotification("payment.received", { number: "INV-1001", amount: 5000, method: "card" }),
    "💵 Pagamento de R$\u00a050,00 (cartão) na fatura INV-1001",
  );
});

test("formatNotification tolerates missing fields", () => {
  assert.equal(formatNotification("invoice.created", {}), "🧾 Fatura sem número criada — R$\u00a00,00");
  assert.equal(formatNotification("unknown.event", {}), "ServProx: unknown.event");
});

test("toNotificationDelivery shapes Slack payload", () => {
  const d = toNotificationDelivery("slack", "job.created", { title: "Fix furnace" });
  assert.equal(d.headers["content-type"], "application/json");
  assert.deepEqual(JSON.parse(d.body), { text: "🆕 Novo serviço: Fix furnace" });
});

test("toNotificationDelivery shapes Discord payload", () => {
  const d = toNotificationDelivery("discord", "job.created", { title: "Fix furnace" });
  assert.deepEqual(JSON.parse(d.body), { content: "🆕 Novo serviço: Fix furnace" });
});

test("toNotificationDelivery shapes ntfy as plain text with a title header", () => {
  const d = toNotificationDelivery("ntfy", "invoice.paid", { number: "INV-2", total: 1000 });
  assert.equal(d.headers["content-type"], "text/plain");
  assert.equal(d.headers.Title, "ServProx · Fatura paga");
  assert.equal(d.body, "✅ Fatura INV-2 paga — R$\u00a010,00");
});
