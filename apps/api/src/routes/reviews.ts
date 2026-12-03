import type { FastifyInstance } from "fastify";
import { eq, desc, sql } from "drizzle-orm";
import { db, reviews } from "@ofp/db";
import { resolveOrgId } from "./org.js";

export async function reviewRoutes(app: FastifyInstance) {
  app.get("/", async (req, reply) => {
    reply.header("Cache-Control", "no-store");
    const orgId = await resolveOrgId(req);
    const rows = await db.select().from(reviews).where(eq(reviews.orgId, orgId)).orderBy(desc(reviews.createdAt));
    const [agg] = await db.select({ avg: sql<number>`coalesce(avg(rating),0)::float`, count: sql<number>`count(*)::int` }).from(reviews).where(eq(reviews.orgId, orgId));
    return { reviews: rows, average: agg.avg, count: agg.count };
  });
  app.post("/", async (_req, reply) => reply.code(405).send({ error: "A avaliação será realizada na conta do cliente." }));
  app.post("/invite", async (_req, reply) => reply.code(410).send({ error: "Avaliações por convite foram desativadas." }));
}

export async function publicReviewRoutes(app: FastifyInstance) {
  app.post("/submit", async (_req, reply) => reply.code(410).send({ error: "Avaliações por link foram desativadas." }));
}
