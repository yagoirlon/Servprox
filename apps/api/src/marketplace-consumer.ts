import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, desc, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, marketplaceConsumers as consumers, marketplaceConsumerSessions as sessions, marketplaceLeads as leads, marketplaceProfiles as profiles, jobs } from "@ofp/db";
import { hashPassword, verifyPassword } from "./auth.js";
import { createFixedWindowRateLimit, requestIpKey } from "./rate-limit.js";

const cookie = "servprox_consumer";
const ttl = 12 * 60 * 60;
export const hashConsumerToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const privateToken = z.string().regex(/^[a-f0-9]{64}$/);
const credentials = z.object({ email: z.string().trim().email().max(120).transform(v=>v.toLowerCase()), password: z.string().min(12).max(128) });
const limit = createFixedWindowRateLimit({max: 10, windowMs: 15 * 60 * 1000, key: requestIpKey});
const writeLimit = createFixedWindowRateLimit({max: 40, windowMs: 60 * 60 * 1000, key: requestIpKey});
function readToken(req: FastifyRequest) {
  const value = req.headers.cookie?.split(";").map(v=>v.trim()).find(v=>v.startsWith(cookie+"="))?.slice(cookie.length+1);
  return privateToken.safeParse(value).success ? value! : null;
}
function setCookie(reply: FastifyReply, value: string, age: number) {
  reply.header("Set-Cookie", [cookie+"="+value, "Path=/api/marketplace", "HttpOnly", "SameSite=Strict", "Max-Age="+age, ...(process.env.NODE_ENV==="production"?["Secure"]:[])].join("; "));
}
export async function currentConsumer(req: FastifyRequest) {
  const token=readToken(req);
  if(!token)return null;
  const [row]=await db.select({id:consumers.id,name:consumers.name,email:consumers.email}).from(sessions)
    .innerJoin(consumers,eq(consumers.id,sessions.consumerId))
    .where(and(eq(sessions.tokenHash,hashConsumerToken(token)),sql`${sessions.expiresAt} > now()`)).limit(1);
  return row??null;
}
async function createSession(req:FastifyRequest,reply:FastifyReply,consumerId:string) {
  const token=randomBytes(32).toString("hex");
  const prior=readToken(req);
  await db.transaction(async tx=>{
    if(prior)await tx.delete(sessions).where(eq(sessions.tokenHash,hashConsumerToken(prior)));
    await tx.delete(sessions).where(and(eq(sessions.consumerId,consumerId),sql`${sessions.expiresAt} <= now()`));
    await tx.insert(sessions).values({tokenHash:hashConsumerToken(token),consumerId,expiresAt:new Date(Date.now()+ttl*1000)});
  });
  setCookie(reply,token,ttl);
}
export async function consumerRoutes(app: FastifyInstance) {
  app.post("/consumer/register",{preHandler:limit},async(req,reply)=>{
    const p=credentials.extend({name:z.string().trim().min(2).max(100)}).strict().safeParse(req.body);
    if(!p.success)return reply.code(400).send({error:"Confira nome, e-mail e senha (mínimo 12 caracteres)."});
    const {name,email,password}=p.data;
    const [user]=await db.insert(consumers).values({name,email,passwordHash:await hashPassword(password)}).onConflictDoNothing({target:consumers.email}).returning({id:consumers.id,name:consumers.name,email:consumers.email});
    if(!user)return reply.code(409).send({error:"Não foi possível cadastrar. Caso já tenha conta, faça login."});
    await createSession(req,reply,user.id);
    return reply.code(201).send(user);
  });
  app.post("/consumer/login",{preHandler:limit},async(req,reply)=>{
    const p=credentials.strict().safeParse(req.body);
    if(!p.success)return reply.code(401).send({error:"E-mail ou senha inválidos."});
    const [user]=await db.select().from(consumers).where(eq(consumers.email,p.data.email)).limit(1);
    if(!user||!await verifyPassword(p.data.password,user.passwordHash))return reply.code(401).send({error:"E-mail ou senha inválidos."});
    await createSession(req,reply,user.id);
    return {id:user.id,name:user.name,email:user.email};
  });
  app.post("/consumer/logout",{preHandler:writeLimit},async(req,reply)=>{
    const token=readToken(req);
    if(token)await db.delete(sessions).where(eq(sessions.tokenHash,hashConsumerToken(token)));
    setCookie(reply,"",0);
    return {ok:true};
  });
  app.get("/consumer/me",async(req,reply)=>{
    const user=await currentConsumer(req);
    if(!user)return reply.code(401).send({error:"Entre na sua conta de cliente."});
    return user;
  });
  app.get("/consumer/orders",async(req,reply)=>{
    const user=await currentConsumer(req);
    if(!user)return reply.code(401).send({error:"Entre na sua conta de cliente."});
    const p=z.object({offset:z.coerce.number().int().min(0).max(10000).default(0)}).safeParse(req.query);
    if(!p.success)return reply.code(400).send({error:"Página inválida."});
    const rows=await db.select({id:leads.id,status:leads.status,title:leads.proposalTitle,message:leads.message,priceCents:leads.proposalCents,provider:profiles.displayName,jobStatus:jobs.status,createdAt:leads.createdAt})
      .from(leads).innerJoin(profiles,and(eq(profiles.id,leads.profileId),eq(profiles.orgId,leads.orgId)))
      .leftJoin(jobs,and(eq(jobs.id,leads.jobId),eq(jobs.orgId,leads.orgId)))
      .where(and(eq(leads.consumerId,user.id),eq(profiles.blocked,false))).orderBy(desc(leads.createdAt),leads.id).limit(26).offset(p.data.offset);
    return {items:rows.slice(0,25),hasMore:rows.length>25};
  });
  app.post("/consumer/claim",{preHandler:writeLimit},async(req,reply)=>{
    const user=await currentConsumer(req);
    if(!user)return reply.code(401).send({error:"Entre na sua conta de cliente."});
    const p=z.object({token:privateToken}).strict().safeParse(req.body);
    if(!p.success)return reply.code(400).send({error:"Link inválido."});
    const [row]=await db.update(leads).set({consumerId:user.id}).where(and(eq(leads.trackingHash,hashConsumerToken(p.data.token)),sql`${leads.trackingExpiresAt} > now()`,or(isNull(leads.consumerId),eq(leads.consumerId,user.id)),sql`exists (select 1 from ${profiles} where ${profiles.id}=${leads.profileId} and ${profiles.orgId}=${leads.orgId} and not ${profiles.blocked})`)).returning({id:leads.id});
    if(!row)return reply.code(409).send({error:"Link expirado, indisponível ou vinculado a outra conta."});
    return row;
  });
}
