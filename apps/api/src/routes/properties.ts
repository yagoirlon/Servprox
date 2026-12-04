import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { eq, and, desc } from "drizzle-orm";
import { db, customers, properties } from "@ofp/db";
import {
  formatBrazilianAddress,
  isValidCep,
  onlyDigits,
  type BrazilianAddress,
} from "@ofp/shared";
import { resolveOrgId } from "./org.js";

/**
 * Customer properties (service addresses), Fase 1.
 * The structured Brazilian address is optional per field, but a property
 * always needs a display address: either the legacy free-text `address` or
 * the fields composed into one. The legacy column is never removed.
 */
const addressFields = {
  postalCode: z.string().optional(),
  street: z.string().optional(),
  number: z.string().optional(),
  complement: z.string().optional(),
  neighborhood: z.string().optional(),
  city: z.string().optional(),
  state: z.string().optional(),
};

const createBody = z
  .object({
    customerId: z.string().uuid(),
    address: z.string().optional(),
    lat: z.string().optional(),
    lng: z.string().optional(),
    ...addressFields,
  })
  .superRefine((data, ctx) => {
    if (data.postalCode && !isValidCep(data.postalCode)) {
      ctx.addIssue({
        code: "custom",
        path: ["postalCode"],
        message: "CEP inválido. Digite os 8 números do CEP.",
      });
    }
    if (data.state && !/^[A-Za-z]{2}$/.test(data.state.trim())) {
      ctx.addIssue({
        code: "custom",
        path: ["state"],
        message: "UF inválida. Use a sigla de 2 letras do estado.",
      });
    }
  });

function normalizeAddressFields(data: BrazilianAddress): BrazilianAddress {
  return {
    postalCode: data.postalCode === undefined ? undefined : onlyDigits(data.postalCode) || null,
    street: data.street?.trim() || null,
    number: data.number?.trim() || null,
    complement: data.complement?.trim() || null,
    neighborhood: data.neighborhood?.trim() || null,
    city: data.city?.trim() || null,
    state: data.state === undefined ? undefined : data.state.trim().toUpperCase() || null,
  };
}

export async function propertyRoutes(app: FastifyInstance) {
  app.get("/", async (req, reply) => {
    const orgId = await resolveOrgId(req);
    const { customerId } = req.query as { customerId?: string };
    if (!customerId) {
      return reply.code(400).send({ error: "Informe o cliente para listar os imóveis." });
    }
    return db
      .select()
      .from(properties)
      .where(and(eq(properties.orgId, orgId), eq(properties.customerId, customerId)))
      .orderBy(desc(properties.createdAt));
  });

  app.post("/", async (req, reply) => {
    const orgId = await resolveOrgId(req);
    const parsed = createBody.safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({ error: parsed.error.flatten() });
    const [customer] = await db
      .select({ id: customers.id })
      .from(customers)
      .where(and(eq(customers.orgId, orgId), eq(customers.id, parsed.data.customerId)));
    if (!customer) return reply.code(404).send({ error: "Cliente não encontrado." });

    const structured = normalizeAddressFields(parsed.data);
    const address =
      parsed.data.address?.trim() || formatBrazilianAddress(structured);
    if (!address) {
      return reply.code(400).send({ error: "Informe o endereço do imóvel." });
    }
    const [row] = await db
      .insert(properties)
      .values({
        orgId,
        customerId: parsed.data.customerId,
        address,
        ...structured,
        lat: parsed.data.lat?.trim() || null,
        lng: parsed.data.lng?.trim() || null,
      })
      .returning();
    return reply.code(201).send(row);
  });
}
