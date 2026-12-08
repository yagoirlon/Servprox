import assert from "node:assert/strict";
import test from "node:test";
import {randomUUID} from "node:crypto";

const isolatedUrl=process.env.SERVPROX_TEST_DATABASE_URL;
test("marketplace verification authorization, decisions, public badge and invalidation",{skip:!isolatedUrl},async()=>{
 process.env.DATABASE_URL=isolatedUrl!;
 process.env.NODE_ENV="test";
 const [{default:Fastify},{default:jwt},{db,orgs,users,marketplaceProfiles:profiles,marketplaceVerificationEvents:events},{eq},{marketplaceRoutes}]=await Promise.all([
  import("fastify"),import("@fastify/jwt"),import("@ofp/db"),import("drizzle-orm"),import("../src/routes/marketplace.js")
 ]);
 const app=Fastify();
 await app.register(jwt,{secret:"isolated-verification-integration-secret"});
 await app.register(marketplaceRoutes,{prefix:"/api/marketplace"});
 await app.ready();
 const orgIds:string[]=[];
 const previousAdmin=process.env.SERVPROX_VERIFICATION_ADMIN_USER_ID;
 const previousLegacy=process.env.SERVPROX_PLATFORM_ADMIN_USER_ID;
 delete process.env.SERVPROX_VERIFICATION_ADMIN_USER_ID;
 try{
  const tag=randomUUID().slice(0,8);
  const input={displayName:"Teste "+tag,category:"Ar-condicionado",city:"Teresina",state:"PI",description:"Perfil comercial fictício para teste.",whatsapp:"",published:true};
  async function provider(confirmed:boolean){
   const [org]=await db.insert(orgs).values({name:"Teste "+randomUUID()}).returning();
   orgIds.push(org.id);
   const [user]=await db.insert(users).values({orgId:org.id,name:"Prestador",email:randomUUID()+"@example.test",role:"owner",emailVerifiedAt:confirmed?new Date():null}).returning();
   const [profile]=await db.insert(profiles).values({...input,orgId:org.id,cityKey:"teresina"}).returning();
   return {org,user,profile,headers:{authorization:"Bearer "+app.jwt.sign({userId:user.id,orgId:org.id,role:"owner"})}};
  }
  const a=await provider(false), b=await provider(true);
  type Header=Record<string,string>;
  const request=(path:string,method:"GET"|"POST"|"PATCH"|"PUT"="GET",payload?:object,headers?:Header)=>app.inject({url:"/api/marketplace"+path,method,headers,...(payload===undefined?{}:{payload})});
  const state=async(headers:Header)=>{const r=await request("/me/verification","GET",undefined,headers);assert.equal(r.statusCode,200,r.body);return r.json();};
  const listing=async()=>{const r=await request("/profiles");assert.equal(r.statusCode,200,r.body);return r.json().items.find((item:{id:string})=>item.id===a.profile.id);};
  const decide=(action:string,revision:number,checked=true,headers=b.headers)=>request("/verification-admin/"+a.profile.id,"PATCH",{action,revision,checked,reason:"Justificativa comercial fictícia."},headers);
  const submit=(revision:number)=>request("/me/verification","POST",{action:"submit",revision},a.headers);
  assert.equal((await request("/me/verification")).statusCode,401);
  assert.equal((await request("/verification-admin","GET",undefined,b.headers)).statusCode,403);
  assert.equal((await submit(0)).statusCode,403);
  await db.update(users).set({emailVerifiedAt:new Date()}).where(eq(users.id,a.user.id));
  process.env.SERVPROX_VERIFICATION_ADMIN_USER_ID=b.user.id;
  process.env.SERVPROX_PLATFORM_ADMIN_USER_ID=b.user.id;
  assert.equal((await request("/verification-admin","GET",undefined,a.headers)).statusCode,403);
  assert.equal((await submit(0)).statusCode,200);
  assert.equal((await state(a.headers)).profile.status,"pending");
  assert.equal((await state(b.headers)).profile.status,"unverified");
  const queue=await request("/verification-admin","GET",undefined,b.headers);
  assert.equal(queue.statusCode,200,queue.body);assert.ok(queue.json().items.some((x:{id:string})=>x.id===a.profile.id));
  assert.equal((await decide("approve",1,false)).statusCode,400);
  assert.equal((await decide("approve",0)).statusCode,409);
  assert.equal((await decide("approve",1,true,a.headers)).statusCode,403);
  process.env.SERVPROX_VERIFICATION_ADMIN_USER_ID=a.user.id;
  assert.equal((await decide("approve",1,true,a.headers)).statusCode,404);
  process.env.SERVPROX_VERIFICATION_ADMIN_USER_ID=b.user.id;
  assert.equal((await decide("approve",1)).statusCode,200);
  assert.equal((await listing()).verified,true);
  assert.equal("verificationReason" in await listing(),false);
  assert.equal("verificationRevision" in await listing(),false);
  assert.equal((await state(a.headers)).history.length,2);
  assert.equal((await request("/me/profile","PUT",input,a.headers)).statusCode,200);
  assert.equal((await listing()).verified,true);
  assert.equal((await request("/me/profile","PUT",{...input,description:"Descrição comercial foi alterada."},a.headers)).statusCode,200);
  assert.equal((await listing()).verified,false);
  assert.equal((await state(a.headers)).profile.status,"unverified");
  assert.equal((await decide("approve",1)).statusCode,409);
  let rev=(await state(a.headers)).profile.revision;
  assert.equal((await submit(rev)).statusCode,200);
  assert.equal((await decide("reject",rev+1)).statusCode,200);
  assert.equal((await state(a.headers)).profile.status,"rejected");
  rev=(await state(a.headers)).profile.revision;
  assert.equal((await submit(rev)).statusCode,200);
  assert.equal((await request("/me/verification","POST",{action:"withdraw",revision:rev+1},a.headers)).statusCode,200);
  rev=(await state(a.headers)).profile.revision;
  assert.equal((await submit(rev)).statusCode,200);
  assert.equal((await decide("approve",rev+1)).statusCode,200);
  assert.equal((await decide("revoke",rev+2)).statusCode,200);
  assert.equal((await listing()).verified,false);
  rev=(await state(a.headers)).profile.revision;
  assert.equal((await submit(rev)).statusCode,200);
  assert.equal((await decide("approve",rev+1)).statusCode,200);
  assert.equal((await request("/admin/profiles/"+a.profile.id,"PATCH",{blocked:true,expectedBlocked:false,reason:"Bloqueio de teste controlado."},b.headers)).statusCode,200);
  assert.equal(await listing(),undefined);
  assert.equal((await request("/admin/profiles/"+a.profile.id,"PATCH",{blocked:false,expectedBlocked:true,reason:"Desbloqueio de teste controlado."},b.headers)).statusCode,200);
  assert.equal((await listing()).verified,false);
  const history=await db.select().from(events).where(eq(events.profileId,a.profile.id));
  assert.ok(history.some(e=>e.action==="approve"&&e.actorId===b.user.id));
  assert.ok(history.some(e=>e.action==="invalidate"));
 }finally{
  if(previousAdmin===undefined)delete process.env.SERVPROX_VERIFICATION_ADMIN_USER_ID;else process.env.SERVPROX_VERIFICATION_ADMIN_USER_ID=previousAdmin;
  if(previousLegacy===undefined)delete process.env.SERVPROX_PLATFORM_ADMIN_USER_ID;else process.env.SERVPROX_PLATFORM_ADMIN_USER_ID=previousLegacy;
  for(const id of orgIds)await db.delete(orgs).where(eq(orgs.id,id));
  await app.close();
 }
});
