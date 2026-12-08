import type { FastifyInstance, FastifyRequest, FastifyReply } from "fastify";
import { z } from "zod";
import { randomBytes, createHash } from "node:crypto";
import { and, eq, desc, sql } from "drizzle-orm";
import { db, users, jobs, customers, reviews, invoices, payments, photos, marketplaceMessages as messages, marketplaceProfiles as profiles, marketplaceLeads as leads, marketplaceCampaigns as campaigns } from "@ofp/db";
import { billingCurrency, categories, marketplaceStates, marketplacePlans, normalizeMarketplace } from "@ofp/shared";
import { createFixedWindowRateLimit, requestIpKey } from "../rate-limit.js";
import { getOrgLogo, getPhotoFile } from "../uploads.js";
import { consumerRoutes, currentConsumer } from "../marketplace-consumer.js";
import { validSessionVersion } from "../account-security-primitives.js";
import { verificationRoutes, isVerificationAdmin, transitionVerification } from "../marketplace-verification.js";
import { reviewFieldsChanged } from "../marketplace-verification-policy.js";

const cat = z.string().refine(v => categories.some(c => c.name === v));
const state = z.string().refine(v => marketplaceStates.includes(v));
const profileInput = z.object({
  displayName: z.string().trim().min(3).max(100),
  category: cat, city: z.string().trim().min(2).max(100), state,
  description: z.string().trim().min(20).max(1200),
  whatsapp: z.string().trim().regex(/^(?:|[1-9][0-9]{9,10})$/),
  published: z.boolean(),
}).strict();
const searchInput = z.object({ category: cat.optional(), city: z.string().trim().max(100).optional(), state: state.optional(), offset: z.coerce.number().int().min(0).max(10000).default(0) });
const leadInput = z.object({ profileId: z.string().uuid(), customerName: z.string().trim().min(2).max(100), contact: z.string().trim().min(5).max(120), message: z.string().trim().min(10).max(1500), consent: z.literal(true) }).strict();
const rate = (max: number, windowMs: number) => createFixedWindowRateLimit({ max, windowMs, key: requestIpKey });
const quoteLimit = rate(8, 60 * 60 * 1000);
const writeLimit = rate(40, 60 * 60 * 1000);
const browseLimit = rate(180, 60 * 1000);
const idInput = z.object({ id: z.string().uuid() });
const tokenHash = (token:string) => createHash("sha256").update(token).digest("hex");
const trackingInput = z.object({token:z.string().regex(/^[a-f0-9]{64}$/)});
const accountTrackingInput = z.object({leadId:z.string().uuid()});
type TrackingAccess = z.infer<typeof trackingInput> | z.infer<typeof accountTrackingInput>;
async function trackingAccess(req: FastifyRequest, input: TrackingAccess) {
  if ("token" in input) return and(eq(leads.trackingHash,tokenHash(input.token)),sql`${leads.trackingExpiresAt} > now()`);
  const consumer = await currentConsumer(req);
  return consumer ? and(eq(leads.id,input.leadId),eq(leads.consumerId,consumer.id)) : sql`false`;
}
function proposalRevision(hash:string|null) { return hash ? tokenHash("revision:"+hash) : null; }
const proposalInput = z.object({title:z.string().trim().min(3).max(150),description:z.string().trim().min(3).max(1500),priceCents:z.number().int().positive().max(100000000),date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional()}).strict();
const publicProfile = { id: profiles.id, displayName: profiles.displayName, category: profiles.category, city: profiles.city, state: profiles.state, description: profiles.description, whatsapp: profiles.whatsapp };

async function owner(req: FastifyRequest, reply: FastifyReply) {
  try { await req.jwtVerify(); } catch { reply.code(401).send({error:"Entre na sua conta."}); return null; }
  const u = req.user;
  if (!u || !z.string().uuid().safeParse(u.userId).success || !z.string().uuid().safeParse(u.orgId).success) { reply.code(401).send({error:"Sessão inválida."}); return null; }
  const [row] = await db.select({id: users.id, orgId: users.orgId, email: users.email, role: users.role, sessionVersion: users.sessionVersion}).from(users).where(and(eq(users.id,u.userId),eq(users.orgId,u.orgId),eq(users.active,true))).limit(1);
  if (!row || !validSessionVersion(u.sessionVersion, row.sessionVersion)) { reply.code(401).send({error:"Sessão expirada. Entre novamente."}); return null; }
  if (row.role !== "owner" || u.role !== "owner") { reply.code(403).send({error:"Apenas o responsável da empresa pode acessar esta área."}); return null; }
  return row;
}
async function operator(req: FastifyRequest, reply: FastifyReply) {
  const row = await owner(req,reply);
  if (!row) return null;
  const email = process.env.SERVPROX_TEST_ADMIN_EMAIL?.trim().toLowerCase();
  if (!email || row.email.toLowerCase() !== email) { reply.code(403).send({error:"Acesso restrito ao operador de testes."}); return null; }
  return row;
}

export async function marketplaceRoutes(app: FastifyInstance) {
  // Local beta only. Deliberate production gate until identity verification,
  // moderation, privacy notices, anti-abuse and payment reconciliation are ready.
  app.addHook("onRequest", async (_req, reply) => {
    reply.header("Cache-Control","no-store");
    if (process.env.NODE_ENV === "production") return reply.code(503).send({error:"Marketplace ainda em beta local."});
  });
  await consumerRoutes(app);
  await verificationRoutes(app, owner);
  app.get("/profiles", {preHandler:browseLimit}, async (req,reply) => {
    const q=searchInput.safeParse(req.query);
    if (!q.success) return reply.code(400).send({error:"Filtro inválido."});
    const {category,city,state:uf,offset}=q.data;
    const now=new Date();
    const sponsored=sql<boolean>`exists (select 1 from ${campaigns} where ${campaigns.profileId} = ${profiles.id} and ${campaigns.status} = 'test_active' and ${campaigns.startsAt} <= ${now.toISOString()}::timestamptz and ${campaigns.endsAt} > ${now.toISOString()}::timestamptz)`;
    const verified=sql<boolean>`${profiles.verificationStatus} = 'approved'`;
    const rows=await db.select({...publicProfile,sponsored,verified}).from(profiles).where(and(eq(profiles.published,true),eq(profiles.blocked,false),category?eq(profiles.category,category):undefined,city?eq(profiles.cityKey,normalizeMarketplace(city)):undefined,uf?eq(profiles.state,uf):undefined)).orderBy(desc(sponsored),desc(profiles.updatedAt),profiles.id).limit(25).offset(offset);
    return {items:rows.slice(0,24),hasMore:rows.length>24};
  });
  app.get("/profiles/:id/avatar",{preHandler:browseLimit},async(req,reply)=>{
    const p=idInput.safeParse(req.params);
    if(!p.success)return reply.code(404).send({error:"Perfil indisponível."});
    const [profile]=await db.select({orgId:profiles.orgId}).from(profiles).where(and(eq(profiles.id,p.data.id),eq(profiles.published,true),eq(profiles.blocked,false))).limit(1);
    if(!profile)return reply.code(404).send({error:"Perfil indisponível."});
    const logo=await getOrgLogo(profile.orgId);
    if(!logo)return reply.code(404).send({error:"Imagem não cadastrada."});
    reply.header("Cache-Control","no-store");
    reply.header("X-Content-Type-Options","nosniff");
    return reply.type(logo.contentType).send(logo.buffer);
  });
  app.get("/profiles/:id/statistics", {preHandler:browseLimit}, async (req,reply) => {
    const p=idInput.safeParse(req.params);
    if(!p.success)return reply.code(400).send({error:"Perfil inválido."});
    const [profile]=await db.select({orgId:profiles.orgId,verificationStatus:profiles.verificationStatus}).from(profiles).where(and(eq(profiles.id,p.data.id),eq(profiles.published,true),eq(profiles.blocked,false))).limit(1);
    if(!profile)return reply.code(404).send({error:"Perfil indisponível."});
    const [stats]=await db.select({
      completed:sql<number>`count(*) filter (where ${jobs.status} = 'completed')::int`,
      inProgress:sql<number>`count(*) filter (where ${jobs.status} = 'in_progress')::int`,
    }).from(jobs).innerJoin(leads,and(eq(leads.jobId,jobs.id),eq(leads.orgId,jobs.orgId))).where(and(eq(leads.profileId,p.data.id),eq(leads.orgId,profile.orgId),eq(leads.status,"approved")));
    const [rating]=await db.select({average:sql<number>`coalesce(avg(${reviews.rating}),0)::float`,count:sql<number>`count(*)::int`}).from(reviews)
      .innerJoin(leads,and(eq(leads.jobId,reviews.jobId),eq(leads.orgId,reviews.orgId)))
      .where(and(eq(leads.profileId,p.data.id),eq(leads.orgId,profile.orgId),eq(leads.status,"approved")));
    return {completed:stats?.completed??0,inProgress:stats?.inProgress??0,average:rating?.average??0,reviewCount:rating?.count??0,verified:profile.verificationStatus==="approved"};
  });
  app.get("/me", async (req,reply) => {
    const u=await owner(req,reply); if(!u)return;
    const [profile]=await db.select().from(profiles).where(eq(profiles.orgId,u.orgId)).limit(1);
    const inbox=await db.select().from(leads).where(eq(leads.orgId,u.orgId)).orderBy(desc(leads.createdAt)).limit(100);
    const ads=await db.select().from(campaigns).where(eq(campaigns.orgId,u.orgId)).orderBy(desc(campaigns.createdAt)).limit(100);
    return {currency:billingCurrency(),profile:profile??null,leads:inbox.map(({trackingHash, consumerId, ...lead})=>lead),campaigns:ads,isVerificationAdmin:isVerificationAdmin(u),isTestAdmin:!!process.env.SERVPROX_TEST_ADMIN_EMAIL && u.email.toLowerCase()===process.env.SERVPROX_TEST_ADMIN_EMAIL.trim().toLowerCase()};
  });
  app.put("/me/profile",{preHandler:writeLimit},async(req,reply)=>{
    const u=await owner(req,reply); if(!u)return;
    const p=profileInput.safeParse(req.body); if(!p.success)return reply.code(400).send({error:"Confira os dados do perfil. Descrição: mínimo 20 caracteres; WhatsApp: somente números com DDD."});
    const values={...p.data,cityKey:normalizeMarketplace(p.data.city),updatedAt:new Date()};
    return db.transaction(async tx=>{
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${u.orgId}))`);
      const [previous]=await tx.select().from(profiles).where(eq(profiles.orgId,u.orgId)).limit(1).for("update");
      if(!previous){const [created]=await tx.insert(profiles).values({...values,orgId:u.orgId}).returning();return created;}
      if(reviewFieldsChanged(previous,values)&&previous.verificationStatus!=="unverified"){
        if(!await transitionVerification(tx,previous,u.id,"invalidate","Dados comerciais alterados; nova análise necessária."))throw new Error("Verification revision conflict");
      }
      const [updated]=await tx.update(profiles).set(values).where(eq(profiles.id,previous.id)).returning();
      return updated;
    });
  });
  app.post("/leads",{preHandler:quoteLimit},async(req,reply)=>{
    const p=leadInput.safeParse(req.body);if(!p.success)return reply.code(400).send({error:"Preencha nome, contato, descrição e autorização de compartilhamento."});
    const [profile]=await db.select({id:profiles.id,orgId:profiles.orgId}).from(profiles).where(and(eq(profiles.id,p.data.profileId),eq(profiles.published,true),eq(profiles.blocked,false))).limit(1);
    if(!profile)return reply.code(404).send({error:"Profissional indisponível."});
    const {customerName,contact,message}=p.data;
    const token=randomBytes(32).toString("hex");
    const consumer=await currentConsumer(req);
    await db.insert(leads).values({profileId:profile.id,orgId:profile.orgId,consumerId:consumer?.id,customerName,contact,message,trackingHash:tokenHash(token),trackingExpiresAt:new Date(Date.now()+30*86400000)});
    return reply.code(201).send({ok:true,token,linked:!!consumer});
  });
  app.get("/me/leads/:id/customer",{preHandler:browseLimit},async(req,reply)=>{
    const u=await owner(req,reply);if(!u)return;
    const i=idInput.safeParse(req.params);
    if(!i.success)return reply.code(400).send({error:"Solicitação inválida."});
    const [lead]=await db.select({id:leads.id,customerName:leads.customerName,contact:leads.contact,consumerId:leads.consumerId}).from(leads).where(and(eq(leads.id,i.data.id),eq(leads.orgId,u.orgId))).limit(1);
    if(!lead)return reply.code(404).send({error:"Solicitação não encontrada."});
    // Only the authenticated provider's own history; never disclose other providers or match by unverified contact.
    const scope=and(eq(leads.orgId,u.orgId),lead.consumerId?eq(leads.consumerId,lead.consumerId):eq(leads.id,lead.id));
    const [summary]=await db.select({
      total:sql<number>`count(*)::int`,
      active:sql<number>`count(*) filter (where ${leads.status} = 'approved' and (${jobs.status} is null or ${jobs.status} not in ('completed','canceled')))::int`,
      completed:sql<number>`count(*) filter (where ${jobs.status} = 'completed')::int`,
    }).from(leads).leftJoin(jobs,and(eq(jobs.id,leads.jobId),eq(jobs.orgId,leads.orgId))).where(scope);
    const history=await db.select({id:leads.id,title:leads.proposalTitle,status:leads.status,jobStatus:jobs.status,createdAt:leads.createdAt,
      rating:sql<number|null>`(select ${reviews.rating} from ${reviews} where ${reviews.orgId}=${leads.orgId} and ${reviews.jobId}=${leads.jobId} order by ${reviews.id} limit 1)`,
    }).from(leads).leftJoin(jobs,and(eq(jobs.id,leads.jobId),eq(jobs.orgId,leads.orgId))).where(scope).orderBy(desc(leads.createdAt),leads.id).limit(50);
    return {name:lead.customerName,contact:lead.contact,linked:!!lead.consumerId,summary,history};
  });
  app.patch("/me/leads/:id",{preHandler:writeLimit},async(req,reply)=>{
    const u=await owner(req,reply);if(!u)return;
    const i=idInput.safeParse(req.params);const p=z.object({status:z.enum(["new","contacted","closed"])}).strict().safeParse(req.body);
    if(!i.success||!p.success)return reply.code(400).send({error:"Solicitação inválida."});
    const [row]=await db.update(leads).set({status:p.data.status}).where(and(eq(leads.id,i.data.id),eq(leads.orgId,u.orgId),sql`${leads.status} in ('new','contacted','closed')`)).returning({id:leads.id,status:leads.status});
    if(!row)return reply.code(404).send({error:"Solicitação não encontrada."});
    return row;
  });
  app.post("/me/leads/:id/proposal",{preHandler:writeLimit},async(req,reply)=>{
    const u=await owner(req,reply);if(!u)return;
    const i=idInput.safeParse(req.params),p=proposalInput.safeParse(req.body);
    if(!i.success||!p.success)return reply.code(400).send({error:"Confira os dados da proposta."});
    if(p.data.date && (!Number.isFinite(Date.parse(p.data.date)) || new Date(p.data.date).toISOString().slice(0,10)!==p.data.date))return reply.code(400).send({error:"Data inválida."});
    const token=randomBytes(32).toString("hex");
    const [row]=await db.update(leads).set({status:"quoted",proposalTitle:p.data.title,proposalDescription:p.data.description,proposalCents:p.data.priceCents,proposalDate:p.data.date??null,trackingHash:tokenHash(token),trackingExpiresAt:new Date(Date.now()+30*86400000)}).where(and(eq(leads.id,i.data.id),eq(leads.orgId,u.orgId),sql`${leads.status} in ('contacted','quoted')`)).returning({id:leads.id});
    if(!row)return reply.code(409).send({error:"Aceite a solicitação antes de enviar uma proposta. Pedidos finalizados não podem ser alterados."});
    return {token};
  });
  app.post("/tracking",{preHandler:browseLimit},async(req,reply)=>{
    const p=z.union([trackingInput.strict(),accountTrackingInput.strict()]).safeParse(req.body);if(!p.success)return reply.code(400).send({error:"Acesso inválido."});
    const access=await trackingAccess(req,p.data);
    const [row]=await db.select({status:leads.status,trackingHash:leads.trackingHash,title:leads.proposalTitle,description:leads.proposalDescription,priceCents:leads.proposalCents,date:leads.proposalDate,provider:profiles.displayName,jobStatus:jobs.status}).from(leads).innerJoin(profiles,and(eq(profiles.id,leads.profileId),eq(profiles.orgId,leads.orgId))).leftJoin(jobs,and(eq(jobs.id,leads.jobId),eq(jobs.orgId,leads.orgId))).where(and(access,eq(profiles.blocked,false))).limit(1);
    if(!row)return reply.code(404).send({error:"Link inválido ou expirado. Solicite um novo link ao profissional."});
    const [linked]=await db.select({jobId:leads.jobId,orgId:leads.orgId}).from(leads).where(and(access,eq(leads.status,"approved"))).limit(1);
    const {trackingHash,...publicRow}=row;
    const result={...publicRow,revision:proposalRevision(trackingHash),billingCurrency:billingCurrency()};
    if(!linked?.jobId)return {...result,reviewed:false,invoices:[]};
    const [review]=await db.select({id:reviews.id}).from(reviews).where(and(eq(reviews.orgId,linked.orgId),eq(reviews.jobId,linked.jobId))).limit(1);
    const bills=await db.select({id:invoices.id,number:invoices.number,total:invoices.total,status:invoices.status}).from(invoices).where(and(eq(invoices.orgId,linked.orgId),eq(invoices.jobId,linked.jobId),sql`${invoices.status} in ('sent','paid')`));
    const summary=await Promise.all(bills.map(async bill=>{
      const [paid]=await db.select({amount:sql<number>`coalesce(sum(${payments.amount}),0)::int`}).from(payments).where(and(eq(payments.orgId,linked.orgId),eq(payments.invoiceId,bill.id)));
      return {number:bill.number,total:bill.total,status:bill.status,remaining:Math.max(0,bill.total-(paid?.amount??0))};
    }));
    return {...result,reviewed:!!review,invoices:summary};
  });
  app.post("/me/leads/:id/tracking-link",{preHandler:writeLimit},async(req,reply)=>{
    const u=await owner(req,reply);if(!u)return;
    const i=idInput.safeParse(req.params);if(!i.success)return reply.code(400).send({error:"Pedido inválido."});
    const token=randomBytes(32).toString("hex");
    const [row]=await db.update(leads).set({trackingHash:tokenHash(token),trackingExpiresAt:new Date(Date.now()+30*86400000)}).where(and(eq(leads.id,i.data.id),eq(leads.orgId,u.orgId),sql`${leads.status} in ('quoted','approved')`)).returning({id:leads.id});
    if(!row)return reply.code(404).send({error:"Pedido indisponível."});
    return {token};
  });
  // Client access uses the same ownership/token predicate as proposal approval.
  app.post("/tracking/photos", {preHandler:browseLimit},async(req,reply)=>{
    const p=z.union([trackingInput.strict(),accountTrackingInput.strict()]).safeParse(req.body);
    if(!p.success)return reply.code(400).send({error:"Acesso inválido."});
    const access=await trackingAccess(req,p.data);
    const rows=await db.select({id:photos.id,uploadedAt:photos.uploadedAt,contentType:photos.contentType})
      .from(photos).innerJoin(leads,and(eq(leads.jobId,photos.jobId),eq(leads.orgId,photos.orgId)))
      .innerJoin(profiles,and(eq(profiles.id,leads.profileId),eq(profiles.orgId,leads.orgId)))
      .where(and(access,eq(leads.status,"approved"),eq(profiles.blocked,false),eq(photos.sharedWithCustomer,true))).orderBy(desc(photos.uploadedAt),photos.id).limit(100);
    return {items:rows};
  });
  app.post("/tracking/photos/file",{preHandler:browseLimit},async(req,reply)=>{
    const fields={photoId:z.string().uuid()};
    const p=z.union([trackingInput.extend(fields).strict(),accountTrackingInput.extend(fields).strict()]).safeParse(req.body);
    if(!p.success)return reply.code(400).send({error:"Acesso inválido."});
    const access=await trackingAccess(req,p.data);
    const [photo]=await db.select({id:photos.id,orgId:photos.orgId}).from(photos)
      .innerJoin(leads,and(eq(leads.jobId,photos.jobId),eq(leads.orgId,photos.orgId)))
      .innerJoin(profiles,and(eq(profiles.id,leads.profileId),eq(profiles.orgId,leads.orgId)))
      .where(and(access,eq(leads.status,"approved"),eq(profiles.blocked,false),eq(photos.sharedWithCustomer,true),eq(photos.id,p.data.photoId))).limit(1);
    if(!photo)return reply.code(404).send({error:"Foto indisponível."});
    const file=await getPhotoFile(photo.id,photo.orgId);
    if(!file?.record.sharedWithCustomer)return reply.code(404).send({error:"Foto indisponível."});
    reply.header("X-Content-Type-Options","nosniff");
    reply.header("Cache-Control","private, no-store");
    return reply.type(file.record.contentType).send(file.buffer);
  });
  const messageBody=z.object({body:z.string().trim().min(1).max(2000)});
  const chatWritable=(status:string)=>["new","contacted","quoted","approved"].includes(status);
  app.post("/tracking/messages",{preHandler:browseLimit},async(req,reply)=>{
    const p=z.union([trackingInput.strict(),accountTrackingInput.strict()]).safeParse(req.body);
    if(!p.success)return reply.code(400).send({error:"Acesso inválido."});
    const access=await trackingAccess(req,p.data);
    const [lead]=await db.select({id:leads.id,orgId:leads.orgId,status:leads.status}).from(leads).innerJoin(profiles,and(eq(profiles.id,leads.profileId),eq(profiles.orgId,leads.orgId))).where(and(access,eq(profiles.blocked,false))).limit(1);
    if(!lead)return reply.code(404).send({error:"Conversa indisponível."});
    const rows=await db.select({id:messages.id,sender:messages.sender,body:messages.body,createdAt:messages.createdAt}).from(messages).where(and(eq(messages.leadId,lead.id),eq(messages.orgId,lead.orgId))).orderBy(desc(messages.createdAt),desc(messages.id)).limit(100);
    return {items:rows.reverse(),writable:chatWritable(lead.status)};
  });
  app.post("/tracking/messages/send",{preHandler:writeLimit},async(req,reply)=>{
    const p=z.union([trackingInput.merge(messageBody).strict(),accountTrackingInput.merge(messageBody).strict()]).safeParse(req.body);
    if(!p.success)return reply.code(400).send({error:"Mensagem inválida (até 2.000 caracteres)."});
    const access=await trackingAccess(req,p.data);
    const result=await db.transaction(async tx=>{
      const [lead]=await tx.select({id:leads.id,orgId:leads.orgId,status:leads.status,profileId:leads.profileId}).from(leads).where(access).limit(1).for("update");
      if(!lead||!chatWritable(lead.status))return false;
      const [profile]=await tx.select({id:profiles.id}).from(profiles).where(and(eq(profiles.id,lead.profileId),eq(profiles.orgId,lead.orgId),eq(profiles.blocked,false))).limit(1);
      if(!profile)return false;
      await tx.insert(messages).values({leadId:lead.id,orgId:lead.orgId,sender:"customer",body:p.data.body});
      return true;
    });
    if(!result)return reply.code(409).send({error:"Conversa indisponível ou encerrada."});
    return reply.code(201).send({ok:true});
  });
  app.get("/me/leads/:id/messages",{preHandler:browseLimit},async(req,reply)=>{
    const u=await owner(req,reply);if(!u)return;
    const p=idInput.safeParse(req.params);if(!p.success)return reply.code(400).send({error:"Pedido inválido."});
    const [lead]=await db.select({id:leads.id,status:leads.status}).from(leads).innerJoin(profiles,and(eq(profiles.id,leads.profileId),eq(profiles.orgId,leads.orgId))).where(and(eq(leads.id,p.data.id),eq(leads.orgId,u.orgId),eq(profiles.blocked,false))).limit(1);
    if(!lead)return reply.code(404).send({error:"Conversa indisponível."});
    const rows=await db.select({id:messages.id,sender:messages.sender,body:messages.body,createdAt:messages.createdAt}).from(messages).where(and(eq(messages.leadId,lead.id),eq(messages.orgId,u.orgId))).orderBy(desc(messages.createdAt),desc(messages.id)).limit(100);
    return {items:rows.reverse(),writable:chatWritable(lead.status)};
  });
  app.post("/me/leads/:id/messages",{preHandler:writeLimit},async(req,reply)=>{
    const u=await owner(req,reply);if(!u)return;
    const i=idInput.safeParse(req.params),p=messageBody.strict().safeParse(req.body);
    if(!i.success||!p.success)return reply.code(400).send({error:"Mensagem inválida (até 2.000 caracteres)."});
    const result=await db.transaction(async tx=>{
      const [lead]=await tx.select({id:leads.id,status:leads.status,profileId:leads.profileId}).from(leads).where(and(eq(leads.id,i.data.id),eq(leads.orgId,u.orgId))).limit(1).for("update");
      if(!lead||!chatWritable(lead.status))return false;
      const [profile]=await tx.select({id:profiles.id}).from(profiles).where(and(eq(profiles.id,lead.profileId),eq(profiles.orgId,u.orgId),eq(profiles.blocked,false))).limit(1);
      if(!profile)return false;
      await tx.insert(messages).values({leadId:lead.id,orgId:u.orgId,sender:"provider",body:p.data.body});
      return true;
    });
    if(!result)return reply.code(409).send({error:"Conversa indisponível ou encerrada."});
    return reply.code(201).send({ok:true});
  });
  app.post("/tracking/review",{preHandler:writeLimit},async(req,reply)=>{
    const fields={rating:z.number().int().min(1).max(5),comment:z.string().trim().max(1000)};
    const p=z.union([trackingInput.extend(fields).strict(),accountTrackingInput.extend(fields).strict()]).safeParse(req.body);
    if(!p.success)return reply.code(400).send({error:"Informe uma nota de 1 a 5."});
    const access=await trackingAccess(req,p.data);
    const result=await db.transaction(async tx=>{
      const [lead]=await tx.select().from(leads).where(access).limit(1).for("update");
      if(!lead||lead.status!=="approved"||!lead.jobId)return "missing";
      const [profile]=await tx.select({blocked:profiles.blocked}).from(profiles).where(and(eq(profiles.id,lead.profileId),eq(profiles.orgId,lead.orgId))).limit(1);
      if(!profile||profile.blocked)return "missing";
      const [job]=await tx.select({status:jobs.status}).from(jobs).where(and(eq(jobs.id,lead.jobId),eq(jobs.orgId,lead.orgId))).limit(1).for("update");
      if(job?.status!=="completed")return "incomplete";
      const [previous]=await tx.select({id:reviews.id}).from(reviews).where(and(eq(reviews.jobId,lead.jobId),eq(reviews.orgId,lead.orgId))).limit(1);
      if(previous)return "duplicate";
      await tx.insert(reviews).values({orgId:lead.orgId,jobId:lead.jobId,rating:p.data.rating,comment:p.data.comment||null});
      return "ok";
    });
    if(result==="missing")return reply.code(404).send({error:"Serviço indisponível."});
    if(result!=="ok")return reply.code(409).send({error:result==="duplicate"?"Este serviço já foi avaliado.":"Aguarde a conclusão do serviço."});
    return {ok:true};
  });
  app.post("/tracking/decision",{preHandler:writeLimit},async(req,reply)=>{
    const fields={decision:z.enum(["approve","decline"])};
    const p=z.union([trackingInput.extend(fields).strict(),accountTrackingInput.extend({...fields,revision:z.string().regex(/^[a-f0-9]{64}$/)}).strict()]).safeParse(req.body);
    if(!p.success)return reply.code(400).send({error:"Decisão inválida."});
    const access=await trackingAccess(req,p.data);
    const result=await db.transaction(async tx=>{
      const [lead]=await tx.select().from(leads).where(access).limit(1).for("update");
      if(!lead)return {kind:"missing" as const};
      const [profile]=await tx.select({blocked:profiles.blocked}).from(profiles).where(and(eq(profiles.id,lead.profileId),eq(profiles.orgId,lead.orgId))).limit(1);
      if(!profile||profile.blocked)return {kind:"missing" as const};
      if(lead.status==="approved"&&p.data.decision==="approve")return {kind:"ok" as const,status:"approved"};
      if(lead.status==="declined"&&p.data.decision==="decline")return {kind:"ok" as const,status:"declined"};
      if("leadId" in p.data && p.data.revision!==proposalRevision(lead.trackingHash))return {kind:"conflict" as const};
      if(lead.status!=="quoted"||!lead.proposalTitle||!lead.proposalDescription||!lead.proposalCents)return {kind:"conflict" as const};
      if(p.data.decision==="decline"){await tx.update(leads).set({status:"declined"}).where(eq(leads.id,lead.id));return {kind:"ok" as const,status:"declined"};}
      if(billingCurrency()!=="BRL")return {kind:"currency" as const};
      const [customer]=await tx.insert(customers).values({orgId:lead.orgId,name:lead.customerName,...(z.string().email().safeParse(lead.contact).success?{email:lead.contact}:{phone:lead.contact})}).returning({id:customers.id});
      const [job]=await tx.insert(jobs).values({orgId:lead.orgId,customerId:customer.id,title:lead.proposalTitle,description:lead.proposalDescription+(lead.proposalDate?"\nData prevista: "+lead.proposalDate:""),total:lead.proposalCents,status:"lead"}).returning({id:jobs.id});
      await tx.update(leads).set({status:"approved",jobId:job.id}).where(eq(leads.id,lead.id));
      return {kind:"ok" as const,status:"approved"};
    });
    if(result.kind==="missing")return reply.code(404).send({error:"Link inválido ou expirado."});
    if(result.kind==="currency")return reply.code(409).send({error:"O profissional precisa habilitar a moeda BRL no sistema antes de aceitar contratações em reais."});
    if(result.kind==="conflict")return reply.code(409).send({error:"Esta proposta não está disponível para aprovação."});
    return {status:result.status};
  });
  app.post("/me/campaigns",{preHandler:writeLimit},async(req,reply)=>{
    const u=await owner(req,reply);if(!u)return;
    const p=z.object({plan:z.enum(["day","week","month"])}).strict().safeParse(req.body);
    if(!p.success)return reply.code(400).send({error:"Plano inválido."});
    const plan=marketplacePlans.find(x=>x.id===p.data.plan)!;
    const result=await db.transaction(async tx=>{
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${u.orgId}))`);
      const [profile]=await tx.select().from(profiles).where(and(eq(profiles.orgId,u.orgId),eq(profiles.published,true),eq(profiles.blocked,false))).limit(1);
      if(!profile)return {error:"Publique seu perfil antes de solicitar destaque."};
      const [existing]=await tx.select({id:campaigns.id}).from(campaigns).where(and(eq(campaigns.orgId,u.orgId),sql`(${campaigns.status} = 'pending' OR (${campaigns.status} = 'test_active' AND ${campaigns.endsAt} > now()))`)).limit(1);
      if(existing)return {error:"Já existe uma campanha pendente ou ativa."};
      const [row]=await tx.insert(campaigns).values({profileId:profile.id,orgId:u.orgId,plan:plan.id,days:plan.days,priceCents:plan.priceCents}).returning();
      return {row};
    });
    if("error" in result)return reply.code(409).send({error:result.error});
    return reply.code(201).send(result.row);
  });
  app.patch("/me/campaigns/:id/cancel",{preHandler:writeLimit},async(req,reply)=>{
    const u=await owner(req,reply);if(!u)return;
    const i=idInput.safeParse(req.params);if(!i.success)return reply.code(400).send({error:"Campanha inválida."});
    const [row]=await db.update(campaigns).set({status:"cancelled"}).where(and(eq(campaigns.id,i.data.id),eq(campaigns.orgId,u.orgId),eq(campaigns.status,"pending"))).returning();
    if(!row)return reply.code(404).send({error:"Campanha pendente não encontrada."}); return row;
  });
  app.get("/test-admin",async(req,reply)=>{
    if(!await operator(req,reply))return;
    const listings=await db.select({ ...publicProfile, orgId:profiles.orgId, published:profiles.published, blocked:profiles.blocked, createdAt:profiles.createdAt, updatedAt:profiles.updatedAt }).from(profiles).orderBy(desc(profiles.createdAt)).limit(100);
    const pending=await db.select({id:campaigns.id,displayName:profiles.displayName,category:profiles.category,days:campaigns.days,priceCents:campaigns.priceCents,status:campaigns.status}).from(campaigns).innerJoin(profiles,eq(campaigns.profileId,profiles.id)).where(eq(campaigns.status,"pending")).orderBy(desc(campaigns.createdAt)).limit(100);
    return {profiles:listings,campaigns:pending};
  });
  app.patch("/test-admin/profiles/:id",{preHandler:writeLimit},async(req,reply)=>{
    const actor=await operator(req,reply);if(!actor)return;
    const i=idInput.safeParse(req.params);const p=z.object({blocked:z.boolean()}).strict().safeParse(req.body);
    if(!i.success||!p.success)return reply.code(400).send({error:"Dados inválidos."});
    const row=await db.transaction(async tx=>{
      const [previous]=await tx.select().from(profiles).where(eq(profiles.id,i.data.id)).limit(1).for("update");
      if(!previous)return null;
      if(p.data.blocked&&previous.verificationStatus!=="unverified"){
        if(!await transitionVerification(tx,previous,actor.id,"invalidate","Perfil bloqueado pela moderação."))throw new Error("Verification revision conflict");
      }
      const [updated]=await tx.update(profiles).set({blocked:p.data.blocked,updatedAt:new Date()}).where(eq(profiles.id,i.data.id)).returning({id:profiles.id});
      return updated;
    });
    if(!row)return reply.code(404).send({error:"Perfil não encontrado."});return row;
  });
  app.patch("/test-admin/campaigns/:id",{preHandler:writeLimit},async(req,reply)=>{
    if(!await operator(req,reply))return;
    const i=idInput.safeParse(req.params);const p=z.object({action:z.enum(["activate_test","reject"])}).strict().safeParse(req.body);
    if(!i.success||!p.success)return reply.code(400).send({error:"Dados inválidos."});
    const [row]=await db.update(campaigns).set(p.data.action==="activate_test"?{status:"test_active",startsAt:new Date(),endsAt:sql`now() + ${campaigns.days} * interval '1 day'`}:{status:"cancelled"}).where(and(eq(campaigns.id,i.data.id),eq(campaigns.status,"pending"))).returning();
    if(!row)return reply.code(404).send({error:"Campanha pendente não encontrada."});return row;
  });
}

