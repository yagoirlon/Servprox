import type { FastifyInstance, FastifyRequest } from "fastify";
import multipart from "@fastify/multipart";
import { and, eq } from "drizzle-orm";
import { db, jobs, photos, users } from "@ofp/db";
import { verifiedClaims } from "../operational-authorization.js";
import type { FastifyReply } from "fastify";
import { z } from "zod";
import { resolveOrgId } from "./org.js";
import { savePhoto, getPhotoFile, listJobPhotos } from "../uploads.js";
import { createFixedWindowRateLimit, requestIpKey } from "../rate-limit.js";

interface PhotoParams {
  jobId: string;
}

interface PhotoIdParams {
  photoId: string;
}

function multipartMaxBytes(): number {
  const raw = process.env.OFP_UPLOAD_MAX_BYTES;
  const n = raw == null ? NaN : Number(raw);
  if (!Number.isFinite(n) || n <= 0) return 25 * 1024 * 1024;
  return Math.min(n, 100 * 1024 * 1024);
}

const TOO_LARGE_CODE = /(BODY_TOO_LARGE|FILE_TOO_LARGE|TOO_LARGE)/;

const uploadRateLimit = createFixedWindowRateLimit({
  max: 60,
  windowMs: 60 * 60 * 1000,
  key: (request: FastifyRequest) => {
    const jobId = (request.params as { jobId?: string } | undefined)?.jobId ?? "unknown";
    return `${requestIpKey(request)}:${jobId}`;
  },
});

// Apply the same assigned-job boundary as the job detail routes.
async function allowedJob(req: FastifyRequest, reply: FastifyReply, orgId: string, jobId: string) {
  const claims = await verifiedClaims(req, reply);
  if (!claims || reply.sent) return false;
  if (claims.role !== "technician") return true;
  const [job] = await db.select({ id: jobs.id }).from(jobs)
    .where(and(eq(jobs.id, jobId), eq(jobs.orgId, orgId), eq(jobs.assignedTo, claims.userId))).limit(1);
  if (!job) { await reply.code(404).send({ error: "Serviço não encontrado." }); return false; }
  return true;
}

export async function photoRoutes(app: FastifyInstance) {
  await app.register(multipart, {
    limits: {
      files: 1,
      fileSize: multipartMaxBytes(),
      fields: 0,
    },
  });

  app.post<{ Params: PhotoParams }>(
    "/upload/:jobId",
    { preHandler: uploadRateLimit },
    async (req, reply) => {
      const orgId = await resolveOrgId(req);
      const { jobId } = req.params;
      if (!z.string().uuid().safeParse(jobId).success && process.env.NODE_ENV === "production") return reply.code(400).send({ error: "Serviço inválido." });
      if (!await allowedJob(req, reply, orgId, jobId)) return;

      try {
        const file = await req.file();
        if (!file) return reply.code(400).send({ error: "no file uploaded" });

        const record = await savePhoto(orgId, jobId, {
          stream: file.file,
          filenameHint: file.filename ?? null,
        });
        return reply.code(201).send(record);
      } catch (err: unknown) {
        const error = err as { statusCode?: number; code?: string; message?: string } | null;
        if (error && typeof error.statusCode === "number") {
          return reply.code(error.statusCode).send({ error: error.message ?? "error" });
        }
        if (error && typeof error.code === "string" && TOO_LARGE_CODE.test(error.code)) {
          return reply.code(413).send({ error: "photo exceeds file size limits" });
        }
        req.log.error({ err }, "savePhoto failed");
        return reply.code(500).send({ error: "internal error" });
      }
    },
  );

  app.patch<{ Params: PhotoIdParams }>("/:photoId/share", {preHandler:uploadRateLimit}, async(req,reply)=>{
    const claims=await verifiedClaims(req,reply);
    if(!claims||reply.sent)return;
    if(!["owner","dispatcher"].includes(claims.role)||!z.string().uuid().safeParse(claims.orgId).success||!z.string().uuid().safeParse(claims.userId).success)
      return reply.code(403).send({error:"Somente responsáveis autorizados podem compartilhar fotos."});
    const [active]=await db.select({id:users.id,role:users.role}).from(users).where(and(eq(users.id,claims.userId),eq(users.orgId,claims.orgId),eq(users.active,true))).limit(1);
    if(!active||active.role!==claims.role)return reply.code(403).send({error:"Acesso restrito."});
    const p=z.object({shared:z.boolean()}).strict().safeParse(req.body);
    if(!p.success||!z.string().uuid().safeParse(req.params.photoId).success)return reply.code(400).send({error:"Dados inválidos."});
    const [photo]=await db.update(photos).set({sharedWithCustomer:p.data.shared}).where(and(eq(photos.id,req.params.photoId),eq(photos.orgId,claims.orgId))).returning({id:photos.id,sharedWithCustomer:photos.sharedWithCustomer});
    if(!photo)return reply.code(404).send({error:"Foto não encontrada."});
    return photo;
  });

  app.get<{ Params: PhotoIdParams }>(
    "/:photoId/file",
    async (req, reply) => {
      const orgId = await resolveOrgId(req);
      const { photoId } = req.params;
      const claims = await verifiedClaims(req, reply);
      if (!claims || reply.sent) return;
      if (!z.string().uuid().safeParse(photoId).success && process.env.NODE_ENV === "production") return reply.code(400).send({ error: "Foto inválida." });
      if (claims.role === "technician") {
        const [photo] = await db.select({ jobId: photos.jobId }).from(photos).where(and(eq(photos.id, photoId), eq(photos.orgId, orgId))).limit(1);
        if (!photo) return reply.code(404).send({ error: "Foto não encontrada." });
        if (!await allowedJob(req, reply, orgId, photo.jobId)) return;
      }

      try {
        const result = await getPhotoFile(photoId, orgId);
        if (!result) return reply.code(404).send({ error: "photo not found" });
        reply.header("Cache-Control", "private, no-store");
        reply.header("X-Content-Type-Options", "nosniff");
        return reply.type(result.record.contentType).send(result.buffer);
      } catch (err: unknown) {
        const error = err as { statusCode?: number; message?: string } | null;
        if (error && typeof error.statusCode === "number") {
          return reply.code(error.statusCode).send({ error: error.message ?? "error" });
        }
        req.log.error({ err }, "getPhotoFile failed");
        return reply.code(500).send({ error: "internal error" });
      }
    },
  );

  app.get<{ Params: PhotoParams }>(
    "/job/:jobId",
    async (req, reply) => {
      const orgId = await resolveOrgId(req);
      const { jobId } = req.params;
      if (!z.string().uuid().safeParse(jobId).success && process.env.NODE_ENV === "production") return reply.code(400).send({ error: "Serviço inválido." });
      if (!await allowedJob(req, reply, orgId, jobId)) return;
      return listJobPhotos(jobId, orgId);
    },
  );
}
