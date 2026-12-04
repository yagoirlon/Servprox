// WhatsApp operator endpoints (Fase 3). Status reports whether the Cloud
// API credentials are configured; the test send renders the confirmation
// template with sample data and sends it to one number the operator types
// in; deliveries lists the whatsapp_deliveries history for a customer/job.
// Sending itself is driven by the job/appointment/invoice triggers and the
// worker reminder sweep, not by these endpoints.
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  listWhatsAppDeliveries,
  renderWhatsAppTest,
  resolveWhatsAppProvider,
  whatsappDeliveryView,
  type WhatsAppEvent,
} from "../whatsapp.js";
import { resolveOrgId } from "./org.js";

const testBody = z.object({
  phone: z.string().min(8),
  event: z.enum(["appointment_confirmed", "appointment_reminder", "technician_on_way", "job_completed", "invoice_available"]).optional(),
});

const deliveriesQuery = z.object({
  customerId: z.string().uuid().optional(),
  jobId: z.string().uuid().optional(),
});

export async function whatsappRoutes(app: FastifyInstance) {
  app.get("/whatsapp/status", async () => {
    const { provider, configured } = resolveWhatsAppProvider();
    return { configured, provider: provider.name };
  });

  app.post("/whatsapp/test", async (req, reply) => {
    const parsed = testBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
    const { provider, configured } = resolveWhatsAppProvider();
    if (!configured) {
      return reply.code(409).send({
        error: "WhatsApp is not configured",
        hint: "Set WHATSAPP_ACCESS_TOKEN and WHATSAPP_PHONE_NUMBER_ID to send real messages.",
      });
    }
    const event = (parsed.data.event ?? "appointment_confirmed") as WhatsAppEvent;
    const result = await renderWhatsAppTest(provider, parsed.data.phone, event);
    if (!result.ok) return reply.code(502).send({ error: result.error ?? "test send failed" });
    return { ok: true, to: result.to, templateName: result.templateName, messageId: result.messageId ?? null };
  });

  app.get("/whatsapp/deliveries", async (req) => {
    const orgId = await resolveOrgId(req);
    const parsed = deliveriesQuery.safeParse(req.query);
    const filter = parsed.success ? parsed.data : {};
    const rows = await listWhatsAppDeliveries(orgId, filter);
    return rows.map(whatsappDeliveryView);
  });
}
