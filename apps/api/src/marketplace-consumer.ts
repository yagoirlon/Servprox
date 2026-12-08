import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { createHash, randomBytes } from "node:crypto";
import { and, eq, desc, isNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, marketplaceConsumers as consumers, marketplaceConsumerSessions as sessions, marketplaceLeads as leads, marketplaceProfiles as profiles, jobs, reviews } from "@ofp/db";
import { hashPassword, verifyPassword, verifyLoginPassword } from "./auth.js";
import { createFixedWindowRateLimit, requestIpKey } from "./rate-limit.js";
import { registerAccountSecurityRoutes } from "./account-security.js";

const cookie = "servprox_consumer";
const ttl = 12 * 60 * 60;
export const hashConsumerToken = (token: string) => createHash("sha256").update(token).digest("hex");
export const privateToken = z.string().regex(/^[a-f0-9]{64}$/);
const credentials = z.object({ email: z.string().trim().email().max(120).transform(v=>v.toLowerCase()), password: z.string().min(12).max(128) });
const limit = createFixedWindowRateLimit({max: 10, windowMs: 15 * 60 * 1000, key: requestIpKey});
const readLimit = createFixedWindowRateLimit({max: 180, windowMs: 60 * 1000, key: requestIpKey});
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
async function createSession(req:FastifyRequest,reply:FastifyReply,consumerId:string,expectedHash?:string) {
  const token=randomBytes(32).toString("hex");
  const prior=readToken(req);
  const created=await db.transaction(async tx=>{
    if(expectedHash){
      const [locked]=await tx.select({passwordHash:consumers.passwordHash}).from(consumers).where(eq(consumers.id,consumerId)).for("update");
      if(locked?.passwordHash!==expectedHash)return false;
    }
    if(prior)await tx.delete(sessions).where(eq(sessions.tokenHash,hashConsumerToken(prior)));
    await tx.delete(sessions).where(and(eq(sessions.consumerId,consumerId),sql`${sessions.expiresAt} <= now()`));
    await tx.insert(sessions).values({tokenHash:hashConsumerToken(token),consumerId,expiresAt:new Date(Date.now()+ttl*1000)});
    return true;
  });
  if(created)setCookie(reply,token,ttl);
  return created;
}
export async function consumerRoutes(app: FastifyInstance) {
  registerAccountSecurityRoutes(app, "consumer", "/consumer/security", currentConsumer);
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
    const passwordMatches=await verifyLoginPassword(p.data.password,user?.passwordHash);
    if(!user||!passwordMatches)return reply.code(401).send({error:"E-mail ou senha inválidos."});
    if(!await createSession(req,reply,user.id,user.passwordHash))return reply.code(401).send({error:"E-mail ou senha inválidos."});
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
  app.patch("/consumer/profile",{preHandler:writeLimit},async(req,reply)=>{
    const user=await currentConsumer(req);
    if(!user)return reply.code(401).send({error:"Entre na sua conta de cliente."});
    const p=z.object({name:z.string().trim().min(2).max(100)}).strict().safeParse(req.body);
    if(!p.success)return reply.code(400).send({error:"Informe um nome entre 2 e 100 caracteres."});
    const [updated]=await db.update(consumers).set({name:p.data.name}).where(eq(consumers.id,user.id)).returning({id:consumers.id,name:consumers.name,email:consumers.email});
    return updated;
  });
  app.post("/consumer/password",{preHandler:limit},async(req,reply)=>{
    const user=await currentConsumer(req);
    const prior=readToken(req);
    if(!user||!prior)return reply.code(401).send({error:"Entre na sua conta de cliente."});
    const p=z.object({currentPassword:z.string().min(12).max(128),newPassword:z.string().min(12).max(128)}).strict().safeParse(req.body);
    if(!p.success||p.data.currentPassword===p.data.newPassword)return reply.code(400).send({error:"Informe uma nova senha diferente, com 12 a 128 caracteres."});
    const [row]=await db.select({passwordHash:consumers.passwordHash}).from(consumers).where(eq(consumers.id,user.id)).limit(1);
    if(!row||!await verifyPassword(p.data.currentPassword,row.passwordHash))return reply.code(400).send({error:"Senha atual incorreta."});
    const passwordHash=await hashPassword(p.data.newPassword);
    const token=randomBytes(32).toString("hex");
    const changed=await db.transaction(async tx=>{
      const [locked]=await tx.select({passwordHash:consumers.passwordHash}).from(consumers).where(eq(consumers.id,user.id)).for("update");
      if(locked?.passwordHash!==row.passwordHash)return false;
      const [valid]=await tx.select({tokenHash:sessions.tokenHash}).from(sessions).where(and(eq(sessions.consumerId,user.id),eq(sessions.tokenHash,hashConsumerToken(prior)),sql`${sessions.expiresAt} > now()`)).for("update");
      if(!valid)return false;
      await tx.update(consumers).set({passwordHash,passwordResetHash:null,passwordResetExpiresAt:null}).where(eq(consumers.id,user.id));
      await tx.delete(sessions).where(eq(sessions.consumerId,user.id));
      await tx.insert(sessions).values({tokenHash:hashConsumerToken(token),consumerId:user.id,expiresAt:new Date(Date.now()+ttl*1000)});
      return true;
    });
    if(!changed)return reply.code(409).send({error:"A sessão ou senha mudou. Entre novamente."});
    setCookie(reply,token,ttl);
    return {ok:true};
  });
  app.get("/consumer/orders",{preHandler:readLimit},async(req,reply)=>{
    const user=await currentConsumer(req);
    if(!user)return reply.code(401).send({error:"Entre na sua conta de cliente."});
    const p=z.object({offset:z.coerce.number().int().min(0).max(10000).default(0),filter:z.enum(["all","quotes","active","completed","review"]).default("all"),search:z.string().trim().max(100).default("")}).safeParse(req.query);
    if(!p.success)return reply.code(400).send({error:"Filtro ou página inválida."});
    const owned=and(eq(leads.consumerId,user.id),eq(profiles.blocked,false));
    const quote=eq(leads.status,"quoted");
    const active=sql`${leads.status} = 'approved' and (${jobs.status} is null or ${jobs.status} not in ('completed','canceled'))`;
    const completed=eq(jobs.status,"completed");
    const reviewed=sql<boolean>`exists (select 1 from ${reviews} where ${reviews.jobId}=${leads.jobId} and ${reviews.orgId}=${leads.orgId})`;
    const review=and(completed,sql`not (${reviewed})`);
    const filter={all:undefined,quotes:quote,active,completed,review}[p.data.filter];
    const search=p.data.search?sql`position(lower(${p.data.search}) in lower(concat_ws(' ',${leads.proposalTitle},${leads.message},${profiles.displayName}))) > 0`:undefined;
    const profileJoin=and(eq(profiles.id,leads.profileId),eq(profiles.orgId,leads.orgId));
    const jobJoin=and(eq(jobs.id,leads.jobId),eq(jobs.orgId,leads.orgId));
    const [summary]=await db.select({
      total:sql<number>`count(*)::int`,
      quotes:sql<number>`count(*) filter (where ${quote})::int`,
      active:sql<number>`count(*) filter (where ${active})::int`,
      completed:sql<number>`count(*) filter (where ${completed})::int`,
      review:sql<number>`count(*) filter (where ${review})::int`,
    }).from(leads).innerJoin(profiles,profileJoin).leftJoin(jobs,jobJoin).where(owned);
    const rows=await db.select({id:leads.id,status:leads.status,title:leads.proposalTitle,message:leads.message,priceCents:leads.proposalCents,provider:profiles.displayName,jobStatus:jobs.status,createdAt:leads.createdAt,reviewed})
      .from(leads).innerJoin(profiles,profileJoin).leftJoin(jobs,jobJoin)
      .where(and(owned,filter,search)).orderBy(desc(leads.createdAt),leads.id).limit(26).offset(p.data.offset);
    return {items:rows.slice(0,25),hasMore:rows.length>25&&p.data.offset<10000,summary};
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

