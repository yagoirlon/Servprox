import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { and, eq, gt, isNull, isNotNull, lt, lte, ne, or, sql } from "drizzle-orm";
import { db, users, marketplaceConsumers } from "@ofp/db";
import { z } from "zod";
import { checkSms, normalizeBrazilianMobile, startSms, verifyConfig } from "./account-delivery.js";
import { createFixedWindowRateLimit, requestIpKey } from "./rate-limit.js";
import type { AccountKind } from "./account-security-primitives.js";

export function registerAccountPhoneRoutes(app: FastifyInstance, kind: AccountKind, prefix: string, resolveAccount: (req: FastifyRequest) => Promise<{ id: string } | null>) {
  const table = kind === "provider" ? users : marketplaceConsumers;
  const accountWhere = (id: string) => and(eq(table.id,id), kind === "provider" ? eq(users.active,true) : undefined);
  const sendLimit = createFixedWindowRateLimit({ max: 8, windowMs: 60*60_000, key: requestIpKey });
  const checkLimit = createFixedWindowRateLimit({ max: 20, windowMs: 15*60_000, key: requestIpKey });
  app.post(prefix+"/request-phone-verification", { preHandler: sendLimit }, async (req, reply) => {
    reply.header("Cache-Control","no-store");
    const account = await resolveAccount(req);
    if (!account) return reply.code(401).send({error:"Entre na sua conta."});
    const [profile] = await db.select({ emailVerifiedAt:table.emailVerifiedAt }).from(table).where(accountWhere(account.id)).limit(1);
    if (!profile?.emailVerifiedAt) return reply.code(403).send({error:"Confirme seu e-mail antes de solicitar um SMS."});
    const parsed = z.object({ phone: z.string().max(30) }).strict().safeParse(req.body);
    const phone = parsed.success ? normalizeBrazilianMobile(parsed.data.phone) : null;
    if (!phone) return reply.code(400).send({error:"Informe um celular brasileiro com DDD, por exemplo (86) 99999-0000."});
    const config = verifyConfig();
    if (!config) return reply.code(503).send({error:"O envio de SMS ainda não foi configurado."});
    const now = new Date(), hourAgo = new Date(now.getTime()-60*60_000), minuteAgo = new Date(now.getTime()-60_000);
    const requestId = randomUUID();
    const expires = new Date(now.getTime()+10*60_000);
    const resetWindow = or(isNull(table.phoneSendWindowAt), lte(table.phoneSendWindowAt,hourAgo))!;
    // Reserve atomically before calling the paid service. Attempts survive restarts.
    const [reserved] = await db.update(table).set({
      pendingPhone: phone, phoneVerificationRequestId:requestId, phoneVerificationSid:null,
      phoneVerificationRequestedAt:now, phoneVerificationExpiresAt:expires, phoneVerificationAttempts:0,
      phoneSendWindowAt:sql`CASE WHEN ${resetWindow} THEN now() ELSE ${table.phoneSendWindowAt} END`,
      phoneSendCount:sql`CASE WHEN ${resetWindow} THEN 1 ELSE ${table.phoneSendCount}+1 END`,
    }).where(and(accountWhere(account.id),isNotNull(table.emailVerifiedAt),
      or(isNull(table.phoneNumber),ne(table.phoneNumber,phone)),
      or(isNull(table.phoneVerificationRequestedAt),lte(table.phoneVerificationRequestedAt,minuteAgo)),
      or(resetWindow,lt(table.phoneSendCount,3)),
    )).returning({id:table.id});
    if (!reserved) return reply.code(429).send({error:"Número já confirmado ou limite de envios atingido. Aguarde antes de solicitar outro SMS."});
    try {
      const verificationSid = await startSms(config,phone);
      const [saved] = await db.update(table).set({phoneVerificationSid:verificationSid})
        .where(and(accountWhere(account.id),eq(table.phoneVerificationRequestId,requestId))).returning({id:table.id});
      if (!saved) return reply.code(409).send({error:"A solicitação mudou. Solicite outro código."});
      return reply.code(202).send({message:"SMS solicitado. Informe o código recebido no seu celular."});
    } catch {
      req.log.warn("ServProx SMS request failed");
      return reply.code(502).send({error:"Não foi possível solicitar o SMS. Aguarde um minuto e tente novamente."});
    }
  });
  app.post(prefix+"/verify-phone", {preHandler:checkLimit}, async (req,reply) => {
    reply.header("Cache-Control","no-store");
    const account = await resolveAccount(req);
    if (!account) return reply.code(401).send({error:"Entre na sua conta."});
    const parsed = z.object({code:z.string().regex(/^\d{6}$/)}).strict().safeParse(req.body);
    if (!parsed.success) return reply.code(400).send({error:"Informe o código de seis dígitos."});
    const config = verifyConfig();
    if (!config) return reply.code(503).send({error:"O envio de SMS ainda não foi configurado."});
    const now = new Date();
    // Consume a local attempt before the external check; the SID never comes from the client.
    const [challenge] = await db.update(table).set({phoneVerificationAttempts:sql`${table.phoneVerificationAttempts}+1`})
      .where(and(accountWhere(account.id),isNotNull(table.emailVerifiedAt),gt(table.phoneVerificationExpiresAt,now),lt(table.phoneVerificationAttempts,5),
        sql`${table.phoneVerificationSid} IS NOT NULL AND ${table.pendingPhone} IS NOT NULL`))
      .returning({sid:table.phoneVerificationSid,phone:table.pendingPhone,requestId:table.phoneVerificationRequestId});
    if (!challenge?.sid || !challenge.phone || !challenge.requestId) return reply.code(400).send({error:"Código expirado ou limite de tentativas atingido. Solicite outro SMS."});
    try {
      if (!await checkSms(config,challenge.phone,challenge.sid,parsed.data.code)) return reply.code(400).send({error:"Código incorreto ou expirado."});
      const [verified] = await db.update(table).set({phoneNumber:challenge.phone,phoneVerifiedAt:new Date(),pendingPhone:null,
        phoneVerificationSid:null,phoneVerificationExpiresAt:null,phoneVerificationRequestId:null})
        .where(and(accountWhere(account.id),isNotNull(table.emailVerifiedAt),eq(table.phoneVerificationRequestId,challenge.requestId),eq(table.phoneVerificationSid,challenge.sid),gt(table.phoneVerificationExpiresAt,new Date())))
        .returning({id:table.id});
      if (!verified) return reply.code(409).send({error:"A solicitação expirou ou mudou. Solicite outro SMS."});
      return {message:"Celular confirmado com sucesso."};
    } catch {
      req.log.warn("ServProx SMS check failed");
      return reply.code(502).send({error:"Não foi possível verificar o código. Tente novamente."});
    }
  });
}
