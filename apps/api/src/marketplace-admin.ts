import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify";
import { and, count, desc, eq, ilike, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db, marketplaceProfiles as profiles, marketplaceConsumers as consumers, marketplaceLeads as leads, marketplaceCampaigns as campaigns, marketplaceAdminEvents as events, jobs } from "@ofp/db";
import { transitionVerification } from "./marketplace-verification.js";
import { createFixedWindowRateLimit, requestIpKey } from "./rate-limit.js";
import { platformAdminAllowed, campaignDecision } from "./marketplace-admin-policy.js";

type Actor = { id:string; orgId:string; emailVerifiedAt:Date|null };
type ResolveOwner = (req:FastifyRequest, reply:FastifyReply)=>Promise<Actor|null>;
export const isPlatformAdmin = (actor:Actor) => platformAdminAllowed(actor,process.env.SERVPROX_PLATFORM_ADMIN_USER_ID);
const idInput=z.object({id:z.string().uuid()});
const reason=z.string().trim().min(8).max(300);
const page=z.object({offset:z.coerce.number().int().min(0).max(10000).default(0)});
const limit=25;
const writeLimit=createFixedWindowRateLimit({max:30,windowMs:60000,key:requestIpKey});
const readLimit=createFixedWindowRateLimit({max:120,windowMs:60000,key:requestIpKey});

export async function platformAdminRoutes(app:FastifyInstance,owner:ResolveOwner){
  async function admin(req:FastifyRequest,reply:FastifyReply){
    const actor=await owner(req,reply);
    if(!actor)return null;
    if(!isPlatformAdmin(actor)){reply.code(403).send({error:"Acesso restrito à administração da ServProx."});return null;}
    return actor;
  }
  app.get("/admin/overview",{preHandler:readLimit},async(req,reply)=>{
    if(!await admin(req,reply))return;
    const [profileCounts,consumerCounts,leadCounts,campaignCounts,jobCounts]=await Promise.all([
      db.select({published:profiles.published,blocked:profiles.blocked,verification:profiles.verificationStatus,total:count()}).from(profiles).groupBy(profiles.published,profiles.blocked,profiles.verificationStatus),
      db.select({confirmed:sql<boolean>`${consumers.emailVerifiedAt} is not null`,total:count()}).from(consumers).groupBy(sql`${consumers.emailVerifiedAt} is not null`),
      db.select({status:leads.status,total:count()}).from(leads).groupBy(leads.status),
      db.select({status:sql<string>`case when ${campaigns.status} = 'test_active' and ${campaigns.endsAt} <= now() then 'expired' else ${campaigns.status} end`,total:count()}).from(campaigns).groupBy(sql`1`),
      db.select({status:jobs.status,total:count()}).from(leads).innerJoin(jobs,and(eq(leads.jobId,jobs.id),eq(leads.orgId,jobs.orgId))).where(eq(leads.status,"approved")).groupBy(jobs.status)
    ]);
    return {profileCounts,consumerCounts,leadCounts,campaignCounts,jobCounts};
  });
  app.get("/admin/profiles",{preHandler:readLimit},async(req,reply)=>{
    const actor=await admin(req,reply);if(!actor)return;
    const q=page.extend({status:z.enum(["all","published","private","blocked","pending"]).default("all"),search:z.string().trim().max(100).default("")}).safeParse(req.query);
    if(!q.success)return reply.code(400).send({error:"Filtro inválido."});
    const {status,search,offset}=q.data;
    const filter=status==="published"?and(eq(profiles.published,true),eq(profiles.blocked,false)):status==="private"?and(eq(profiles.published,false),eq(profiles.blocked,false)):status==="blocked"?eq(profiles.blocked,true):status==="pending"?eq(profiles.verificationStatus,"pending"):undefined;
    const pattern="%"+search.replace(/[\\%_]/g,"\\$&")+"%";
    const rows=await db.select({id:profiles.id,displayName:profiles.displayName,category:profiles.category,city:profiles.city,state:profiles.state,published:profiles.published,blocked:profiles.blocked,verification:profiles.verificationStatus,updatedAt:profiles.updatedAt,canModerate:sql<boolean>`${profiles.orgId} <> ${actor.orgId}::uuid`}).from(profiles).where(and(filter,search?or(ilike(profiles.displayName,pattern),ilike(profiles.city,pattern),ilike(profiles.category,pattern)):undefined)).orderBy(desc(profiles.updatedAt),profiles.id).limit(limit+1).offset(offset);
    return {items:rows.slice(0,limit),nextOffset:rows.length>limit?offset+limit:null};
  });
  app.get("/admin/campaigns",{preHandler:readLimit},async(req,reply)=>{
    const actor=await admin(req,reply);if(!actor)return;
    const q=page.extend({status:z.enum(["all","pending","test_active","cancelled","expired"]).default("pending")}).safeParse(req.query);
    if(!q.success)return reply.code(400).send({error:"Filtro inválido."});
    const effective=sql<string>`case when ${campaigns.status} = 'test_active' and ${campaigns.endsAt} <= now() then 'expired' else ${campaigns.status} end`;
    const rows=await db.select({id:campaigns.id,displayName:profiles.displayName,plan:campaigns.plan,days:campaigns.days,priceCents:campaigns.priceCents,status:effective,blocked:profiles.blocked,published:profiles.published,createdAt:campaigns.createdAt,endsAt:campaigns.endsAt,canModerate:sql<boolean>`${campaigns.orgId} <> ${actor.orgId}::uuid`}).from(campaigns).innerJoin(profiles,and(eq(campaigns.profileId,profiles.id),eq(campaigns.orgId,profiles.orgId))).where(q.data.status==="all"?undefined:sql`${effective} = ${q.data.status}`).orderBy(desc(campaigns.createdAt),campaigns.id).limit(limit+1).offset(q.data.offset);
    return {items:rows.slice(0,limit),nextOffset:rows.length>limit?q.data.offset+limit:null};
  });
  app.get("/admin/history",{preHandler:readLimit},async(req,reply)=>{
    if(!await admin(req,reply))return;
    const q=page.safeParse(req.query);
    if(!q.success)return reply.code(400).send({error:"Filtro inválido."});
    const rows=await db.select().from(events).orderBy(desc(events.createdAt),desc(events.id)).limit(limit+1).offset(q.data.offset);
    return {items:rows.slice(0,limit),nextOffset:rows.length>limit?q.data.offset+limit:null};
  });
  app.patch("/admin/profiles/:id",{preHandler:writeLimit},async(req,reply)=>{
    const actor=await admin(req,reply);if(!actor)return;
    const id=idInput.safeParse(req.params), p=z.object({blocked:z.boolean(),expectedBlocked:z.boolean(),reason}).strict().safeParse(req.body);
    if(!id.success||!p.success||p.data.blocked===p.data.expectedBlocked)return reply.code(400).send({error:"Informe a alteração e uma justificativa válida."});
    const result=await db.transaction(async tx=>{
      const [row]=await tx.select().from(profiles).where(eq(profiles.id,id.data.id)).limit(1).for("update");
      if(!row||row.orgId===actor.orgId)return "missing";
      if(row.blocked!==p.data.expectedBlocked)return "conflict";
      if(p.data.blocked&&row.verificationStatus!=="unverified"){
        if(!await transitionVerification(tx,row,actor.id,"invalidate","Perfil bloqueado pela moderação."))throw new Error("Verification revision conflict");
      }
      await tx.update(profiles).set({blocked:p.data.blocked,updatedAt:new Date()}).where(eq(profiles.id,row.id));
      await tx.insert(events).values({actorId:actor.id,targetType:"profile",targetId:row.id,action:p.data.blocked?"block":"unblock",previousState:String(row.blocked),nextState:String(p.data.blocked),reason:p.data.reason});
      return "ok";
    });
    if(result==="missing")return reply.code(404).send({error:"Perfil não encontrado ou pertence à sua empresa."});
    if(result==="conflict")return reply.code(409).send({error:"O perfil mudou. Atualize a lista antes de decidir."});
    return {ok:true};
  });
  app.patch("/admin/campaigns/:id",{preHandler:writeLimit},async(req,reply)=>{
    const actor=await admin(req,reply);if(!actor)return;
    const id=idInput.safeParse(req.params), p=z.object({action:z.enum(["activate_test","reject","stop_test"]),reason}).strict().safeParse(req.body);
    if(!id.success||!p.success)return reply.code(400).send({error:"Informe uma decisão e sua justificativa."});
    const result=await db.transaction(async tx=>{
      const [candidate]=await tx.select({profileId:campaigns.profileId,orgId:campaigns.orgId}).from(campaigns).where(eq(campaigns.id,id.data.id)).limit(1);
      if(!candidate||candidate.orgId===actor.orgId)return "missing";
      // Lock profile before campaign, consistent with moderation.
      const [profile]=await tx.select().from(profiles).where(and(eq(profiles.id,candidate.profileId),eq(profiles.orgId,candidate.orgId))).limit(1).for("update");
      if(!profile)return "missing";
      const [row]=await tx.select().from(campaigns).where(eq(campaigns.id,id.data.id)).limit(1).for("update");
      if(!row)return "missing";
      const next=campaignDecision(row.status,p.data.action,profile.published,profile.blocked,!row.endsAt||row.endsAt.getTime()<=Date.now());
      if(!next)return "conflict";
      await tx.update(campaigns).set(next==="test_active"?{status:next,startsAt:new Date(),endsAt:sql`now() + ${campaigns.days} * interval '1 day'`}:{status:next}).where(eq(campaigns.id,row.id));
      await tx.insert(events).values({actorId:actor.id,targetType:"campaign",targetId:row.id,action:p.data.action,previousState:row.status,nextState:next,reason:p.data.reason});
      return "ok";
    });
    if(result==="missing")return reply.code(404).send({error:"Campanha não encontrada ou pertence à sua empresa."});
    if(result==="conflict")return reply.code(409).send({error:"Campanha indisponível para essa decisão. Atualize a lista."});
    return {ok:true};
  });
}
