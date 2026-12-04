// Runnable check (no DB, no installed deps needed):
//   node --test test/whatsapp.test.ts
// WhatsApp templates, phone normalization, the send gate and the Cloud API
// provider live in packages/shared; they are imported by relative path so
// this test runs without the workspace node_modules, like brazil.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CloudApiWhatsAppProvider,
  ConsoleWhatsAppProvider,
  DEFAULT_WHATSAPP_SETTINGS,
  formatWhatsAppDateTime,
  normalizeWhatsAppSettings,
  renderWhatsAppTemplate,
  resolveWhatsAppProvider,
  shouldSendWhatsApp,
  toWhatsAppE164,
  WHATSAPP_TEMPLATES,
  type WhatsAppEvent,
} from "../../../packages/shared/src/whatsapp.ts";
import type { BusinessSettings } from "../../../packages/shared/src/business-settings.ts";

// shouldSendWhatsApp only reads settings.whatsapp; business-settings.ts is
// not imported at runtime because it resolves "./whatsapp.js", which plain
// node --test cannot map to whatsapp.ts (pre-existing .js→.ts quirk).
function settingsWithWhatsApp(whatsapp: BusinessSettings["whatsapp"]): BusinessSettings {
  return { whatsapp } as unknown as BusinessSettings;
}

const ENABLED = settingsWithWhatsApp({ enabled: true, events: { ...DEFAULT_WHATSAPP_SETTINGS.events } });

test("toWhatsAppE164 normalizes masked Brazilian phones to E.164", () => {
  assert.equal(toWhatsAppE164("(86) 99999-0000"), "5586999990000");
  assert.equal(toWhatsAppE164("86999990000"), "5586999990000");
  assert.equal(toWhatsAppE164("+55 86 99999-0000"), "5586999990000");
  assert.equal(toWhatsAppE164("(86) 3222-0000"), "558632220000");
  assert.equal(toWhatsAppE164("5586999990000"), "5586999990000");
  assert.equal(toWhatsAppE164("99999-0000"), null);
  assert.equal(toWhatsAppE164(""), null);
  assert.equal(toWhatsAppE164(null), null);
});

test("renderWhatsAppTemplate fills every event without leftover placeholders", () => {
  const variables = {
    companyName: "Servprox",
    customerName: "Jordan Lee",
    serviceTitle: "Reparo de geladeira",
    dateTime: "15 de dez. de 2026 às 09:00",
    technicianName: "Alex Rivera",
    invoiceNumber: "INV-1005",
    invoiceTotal: "R$ 522,00",
    portalLink: "https://portal.example.test/p/pl_teste",
  };
  for (const event of Object.keys(WHATSAPP_TEMPLATES) as WhatsAppEvent[]) {
    const body = renderWhatsAppTemplate(event, variables);
    assert.ok(body.length > 0, `${event} renders`);
    assert.ok(!body.includes("{{"), `${event} has no leftover placeholder: ${body}`);
    assert.ok(body.includes("Jordan Lee"), `${event} includes the customer name`);
  }
  const confirmed = renderWhatsAppTemplate("appointment_confirmed", variables);
  assert.ok(confirmed.includes("Reparo de geladeira"));
  assert.ok(confirmed.includes("15 de dez. de 2026 às 09:00"));
  assert.ok(confirmed.includes("Alex Rivera"));
  const invoice = renderWhatsAppTemplate("invoice_available", variables);
  assert.ok(invoice.includes("INV-1005"));
  assert.ok(invoice.includes("https://portal.example.test/p/pl_teste"));
  assert.ok(!invoice.includes("pix"), "invoice template never mentions Pix");
});

test("formatWhatsAppDateTime renders pt-BR dates", () => {
  // Time-of-day depends on the machine timezone; assert the pt-BR shape.
  const rendered = formatWhatsAppDateTime(new Date("2026-12-15T12:00:00Z"));
  assert.match(rendered, /15 de dez\. de 2026 às \d{2}:\d{2}/);
  assert.equal(formatWhatsAppDateTime(null), "");
  assert.equal(formatWhatsAppDateTime("not-a-date"), "");
});

test("shouldSendWhatsApp blocks opt-out, disabled org and disabled event", () => {
  const enabled = ENABLED;
  const customer = { phone: "(86) 99999-0000", whatsappOptOut: false };
  const ok = shouldSendWhatsApp(customer, enabled, "appointment_confirmed");
  assert.equal(ok.ok, true);
  if (ok.ok) assert.equal(ok.to, "5586999990000");

  assert.deepEqual(shouldSendWhatsApp({ ...customer, whatsappOptOut: true }, enabled, "appointment_confirmed"), {
    ok: false,
    reason: "opted_out",
  });
  const disabled = settingsWithWhatsApp({ enabled: false, events: { ...DEFAULT_WHATSAPP_SETTINGS.events } });
  assert.deepEqual(shouldSendWhatsApp(customer, disabled, "appointment_confirmed"), {
    ok: false,
    reason: "whatsapp_disabled",
  });
  const eventOff = settingsWithWhatsApp({
    enabled: true,
    events: { ...DEFAULT_WHATSAPP_SETTINGS.events, job_completed: false },
  });
  assert.deepEqual(shouldSendWhatsApp(customer, eventOff, "job_completed"), {
    ok: false,
    reason: "event_disabled",
  });
  assert.deepEqual(shouldSendWhatsApp({ phone: null, whatsappOptOut: false }, enabled, "appointment_confirmed"), {
    ok: false,
    reason: "no_phone",
  });
  assert.deepEqual(shouldSendWhatsApp({ phone: "123", whatsappOptOut: false }, enabled, "appointment_confirmed"), {
    ok: false,
    reason: "invalid_phone",
  });
});

test("normalizeWhatsAppSettings defaults to disabled with all events on", () => {
  assert.deepEqual(normalizeWhatsAppSettings(undefined), {
    enabled: false,
    events: {
      appointment_confirmed: true,
      appointment_reminder: true,
      technician_on_way: true,
      job_completed: true,
      invoice_available: true,
    },
  });
  assert.equal(normalizeWhatsAppSettings({ enabled: true, events: { job_completed: false } }).events.job_completed, false);
  assert.equal(normalizeWhatsAppSettings({ enabled: true }).events.appointment_confirmed, true);
});

test("resolveWhatsAppProvider falls back to console without credentials", () => {
  const fallback = resolveWhatsAppProvider({} as NodeJS.ProcessEnv);
  assert.equal(fallback.configured, false);
  assert.equal(fallback.provider.name, "console");
  const configured = resolveWhatsAppProvider({
    WHATSAPP_ACCESS_TOKEN: "token",
    WHATSAPP_PHONE_NUMBER_ID: "123",
  } as NodeJS.ProcessEnv);
  assert.equal(configured.configured, true);
  assert.equal(configured.provider.name, "cloud-api");
});

test("CloudApiWhatsAppProvider posts a template message and surfaces Meta errors", async () => {
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const okFetch = (async (url: string, init?: RequestInit) => {
    calls.push({ url, init: init ?? {} });
    return new Response(JSON.stringify({ messages: [{ id: "wamid.123" }] }), { status: 200 });
  }) as typeof fetch;
  const provider = new CloudApiWhatsAppProvider("token", "555", "v21.0", okFetch);
  const result = await provider.send({
    to: "5586999990000",
    templateName: "servprox_agendamento_confirmado",
    languageCode: "pt_BR",
    bodyParameters: ["Servprox", "Jordan Lee"],
    bodyText: "Olá, Jordan Lee!",
  });
  assert.deepEqual(result, { ok: true, messageId: "wamid.123" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://graph.facebook.com/v21.0/555/messages");
  const body = JSON.parse(String(calls[0].init.body));
  assert.equal(body.messaging_product, "whatsapp");
  assert.equal(body.to, "5586999990000");
  assert.equal(body.template.name, "servprox_agendamento_confirmado");
  assert.equal(body.template.language.code, "pt_BR");
  assert.deepEqual(body.template.components, [
    { type: "body", parameters: [{ type: "text", text: "Servprox" }, { type: "text", text: "Jordan Lee" }] },
  ]);
  assert.equal((calls[0].init.headers as Record<string, string>).Authorization, "Bearer token");

  const errorFetch = (async () => {
    return new Response(JSON.stringify({ error: { message: "Template not approved", code: 132001 } }), { status: 400 });
  }) as typeof fetch;
  const failing = new CloudApiWhatsAppProvider("token", "555", "v21.0", errorFetch);
  const failed = await failing.send({
    to: "5586999990000",
    templateName: "servprox_agendamento_confirmado",
    languageCode: "pt_BR",
    bodyParameters: [],
    bodyText: "Olá!",
  });
  assert.equal(failed.ok, false);
  assert.equal(failed.error, "Template not approved");

  const throwingFetch = (async () => {
    throw new Error("network down");
  }) as typeof fetch;
  const throwing = new CloudApiWhatsAppProvider("token", "555", "v21.0", throwingFetch);
  assert.deepEqual(
    await throwing.send({ to: "1", templateName: "t", languageCode: "pt_BR", bodyParameters: [], bodyText: "" }),
    { ok: false, error: "network down" },
  );
});

test("ConsoleWhatsAppProvider logs and reports a dev message id", async () => {
  const provider = new ConsoleWhatsAppProvider();
  const result = await provider.send({
    to: "5586999990000",
    templateName: "servprox_agendamento_confirmado",
    languageCode: "pt_BR",
    bodyParameters: [],
    bodyText: "Olá!",
  });
  assert.equal(result.ok, true);
  assert.match(result.messageId ?? "", /^dev-/);
});
