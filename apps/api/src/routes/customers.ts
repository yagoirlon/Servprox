import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { eq, and, desc } from "drizzle-orm";
import { db, customers } from "@ofp/db";
import {
  onlyDigits,
  validateDocument,
  type DocumentType,
} from "@ofp/shared";
import { resolveOrgId } from "./org.js";

/**
 * Brazilian document rules (Fase 1): the document is optional, but when it
 * is sent the type (PF/CPF or PJ/CNPJ) is required and the check digits must
 * be valid. Stored as digits only. Error messages are in pt-BR.
 */
const documentFields = {
  documentType: z.enum(["PF", "PJ"]).optional(),
  document: z.string().optional(),
};

function documentIssue(documentType: DocumentType | undefined, document: string | undefined) {
  return validateDocument(documentType, document);
}

const createBody = z
  .object({
    name: z.string().min(1),
    email: z.string().email().optional(),
    phone: z.string().optional(),
    notes: z.string().optional(),
    ...documentFields,
  })
  .superRefine((data, ctx) => {
    const message = documentIssue(data.documentType, data.document);
    if (message) ctx.addIssue({ code: "custom", path: ["document"], message });
  });

const patchBody = z
  .object({
    name: z.string().min(1).optional(),
    email: z.string().email().nullable().optional(),
    phone: z.string().nullable().optional(),
    notes: z.string().nullable().optional(),
    documentType: z.enum(["PF", "PJ"]).nullable().optional(),
    document: z.string().nullable().optional(),
    /** WhatsApp opt-out (Fase 3): true means never send WhatsApp to this customer. */
    whatsappOptOut: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    const message = documentIssue(data.documentType ?? undefined, data.document ?? undefined);
    if (message) ctx.addIssue({ code: "custom", path: ["document"], message });
  });

/** Normalizes a parsed body: document stored as digits only (or null). */
function normalizeDocumentFields<T extends { documentType?: DocumentType | null; document?: string | null }>(
  data: T,
): T {
  const document = data.document === undefined ? undefined : onlyDigits(data.document) || null;
  // Clearing the type without sending a document also clears the document,
  // so the two fields can never disagree in the database.
  const cleared = data.documentType === null && data.document === undefined;
  return { ...data, document: cleared ? null : document };
}

export async function customerRoutes(app: FastifyInstance) {
  app.get("/", async (req) => {
    const orgId = await resolveOrgId(req);
    const { skip, take } = req.query as { skip?: string; take?: string };
    const s = skip ? parseInt(skip, 10) : 0;
    const t = take ? parseInt(take, 10) : 50;
    return db
      .select()
      .from(customers)
      .where(eq(customers.orgId, orgId))
      .orderBy(desc(customers.createdAt))
      .limit(t)
      .offset(s);
  });

  app.get("/:id", async (req, reply) => {
    const orgId = await resolveOrgId(req);
    const { id } = req.params as { id: string };
    const [row] = await db
      .select()
      .from(customers)
      .where(and(eq(customers.orgId, orgId), eq(customers.id, id)));
    if (!row) return reply.code(404).send({ error: "not found" });
    return row;
  });

  app.post("/", async (req, reply) => {
    const orgId = await resolveOrgId(req);
    const parsed = createBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
    const [row] = await db
      .insert(customers)
      .values({ orgId, ...normalizeDocumentFields(parsed.data) })
      .returning();
    return reply.code(201).send(row);
  });

  app.patch("/:id", async (req, reply) => {
    const orgId = await resolveOrgId(req);
    const { id } = req.params as { id: string };
    const parsed = patchBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
    const [row] = await db
      .update(customers)
      .set(normalizeDocumentFields(parsed.data))
      .where(and(eq(customers.orgId, orgId), eq(customers.id, id)))
      .returning();
    if (!row) return reply.code(404).send({ error: "not found" });
    return row;
  });
}
