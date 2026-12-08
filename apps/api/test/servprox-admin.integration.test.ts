import assert from "node:assert/strict";
import test from "node:test";
import {randomUUID} from "node:crypto";
const isolatedUrl=process.env.SERVPROX_TEST_DATABASE_URL;
test("platform administration isolates permissions, moderation, campaigns and audit",{skip:!isolatedUrl},async()=>{
 process.env.DATABASE_URL=isolatedUrl!;
 process.env.NODE_ENV="test";
 const [{default:Fastify},{default:jwt},{db,orgs,users,marketplaceProfiles:profiles,marketplaceCampaigns:campaigns,marketplaceAdminEvents:events},{eq},{marketplaceRoutes}]=await Promise.all([
  import("fastify"),import("@fastify/jwt"),import("@ofp/db"),import("drizzle-orm"),import("../src/routes/marketplace.js")
 ]);
 const app=Fastify();await app.register(jwt,{secret:"isolated-platform-admin-test-secret"});await app.register(marketplaceRoutes,{prefix:"/api/marketplace"});await app.ready();
 const old=process.env.SERVPROX_PLATFORM_ADMIN_USER_ID;
 const orgIds:string[]=[], targets:string[]=[];
 const tag=randomUUID();
 async function provider(confirmed:boolean){
  const [org]=await db.insert(orgs).values({name:"Teste "+randomUUID()}).returning();orgIds.push(org.id);
  const [actor]=await db.insert(users).values({orgId:org.id,name:"Prestador",email:randomUUID()+"@example.test",role:"owner",emailVerifiedAt:confirmed?new Date():null}).returning();
  const [profile]=await db.insert(profiles).values({orgId:org.id,displayName:"Teste "+tag,category:"Ar-condicionado",city:"Teresina",cityKey:"teresina",state:"PI",description:"Descrição comercial fictícia.",published:true}).returning();targets.push(profile.id);
  return {org,actor,profile,headers:{authorization:"Bearer "+app.jwt.sign({userId:actor.id,orgId:org.id,role:"owner"})}};
 }
 try{
  const a=await provider(false), b=await provider(true);
  const request=(path:string,headers?:Record<string,string>,payload?:object)=>app.inject({url:"/api/marketplace"+path,method:payload?"PATCH":"GET",headers,...(payload?{payload}:{})});
  process.env.SERVPROX_PLATFORM_ADMIN_USER_ID=a.actor.id;
  assert.equal((await request("/admin/overview")).statusCode,401);
  assert.equal((await request("/admin/overview",a.headers)).statusCode,403);
  await db.update(users).set({emailVerifiedAt:new Date()}).where(eq(users.id,a.actor.id));
  assert.equal((await request("/admin/overview",b.headers)).statusCode,403);
  assert.equal((await request("/test-admin/profiles/"+b.profile.id,a.headers,{blocked:true})).statusCode,410);
  const overview=await request("/admin/overview",a.headers);assert.equal(overview.statusCode,200,overview.body);assert.ok(overview.json().profileCounts.length);
  const list=await request("/admin/profiles?search="+tag,a.headers);assert.equal(list.statusCode,200,list.body);assert.equal(list.json().items.length,2);assert.ok(!("whatsapp" in list.json().items[0]));
  const moderation={blocked:true,expectedBlocked:false,reason:"Moderação de teste controlada."};
  assert.equal((await request("/admin/profiles/"+a.profile.id,a.headers,moderation)).statusCode,404);
  assert.equal((await request("/admin/profiles/"+b.profile.id,b.headers,moderation)).statusCode,403);
  assert.equal((await request("/admin/profiles/"+b.profile.id,a.headers,{...moderation,reason:"x"})).statusCode,400);
  assert.equal((await request("/admin/profiles/"+b.profile.id,a.headers,moderation)).statusCode,200);
  assert.equal((await request("/admin/profiles/"+b.profile.id,a.headers,moderation)).statusCode,409);
  const [campaign]=await db.insert(campaigns).values({orgId:b.org.id,profileId:b.profile.id,plan:"day",days:1,priceCents:1000}).returning();targets.push(campaign.id);
  const action={action:"activate_test",reason:"Campanha de teste gratuito."};
  assert.equal((await request("/admin/campaigns/"+campaign.id,a.headers,action)).statusCode,409);
  assert.equal((await request("/admin/profiles/"+b.profile.id,a.headers,{...moderation,blocked:false,expectedBlocked:true})).statusCode,200);
  assert.equal((await request("/admin/campaigns/"+campaign.id,a.headers,action)).statusCode,200);
  assert.equal((await request("/admin/campaigns/"+campaign.id,a.headers,action)).statusCode,409);
  const active=await request("/admin/campaigns?status=test_active",a.headers);assert.equal(active.statusCode,200,active.body);assert.ok(active.json().items.some((x:{id:string})=>x.id===campaign.id));
  assert.equal((await request("/admin/campaigns/"+campaign.id,a.headers,{...action,action:"stop_test"})).statusCode,200);
  assert.equal((await request("/admin/history",b.headers)).statusCode,403);
  const history=await request("/admin/history",a.headers);assert.equal(history.statusCode,200,history.body);assert.ok(history.json().items.some((x:{targetId:string;actorId:string})=>x.targetId===campaign.id&&x.actorId===a.actor.id));
  assert.equal((await db.select().from(events).where(eq(events.targetId,campaign.id))).length,2);
  await db.update(users).set({active:false}).where(eq(users.id,a.actor.id));
  assert.equal((await request("/admin/overview",a.headers)).statusCode,401);
 }finally{
  if(old===undefined)delete process.env.SERVPROX_PLATFORM_ADMIN_USER_ID;else process.env.SERVPROX_PLATFORM_ADMIN_USER_ID=old;
  for(const id of targets)await db.delete(events).where(eq(events.targetId,id));
  for(const id of orgIds)await db.delete(orgs).where(eq(orgs.id,id));
  await app.close();
 }
});
