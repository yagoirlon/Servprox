import assert from "node:assert/strict";
import test from "node:test";
import {randomUUID} from "node:crypto";

const isolatedUrl=process.env.SERVPROX_TEST_DATABASE_URL;
test("Servprox consumer isolation, proposal revision, chat, photos and review", {skip:!isolatedUrl}, async()=>{
  // Explicitly opt in to an isolated, migrated test database. Never use a production database.
  process.env.DATABASE_URL=isolatedUrl!;
  process.env.NODE_ENV="test";
  process.env.NEXT_PUBLIC_SERVPROX_CURRENCY="BRL";
  const [{default:Fastify},{default:jwt},dbModule,{marketplaceRoutes},{photoRoutes},{eq}]=await Promise.all([
    import("fastify"),import("@fastify/jwt"),import("@ofp/db"),import("../src/routes/marketplace.js"),import("../src/routes/photos.js"),import("drizzle-orm")
  ]);
  const {db,orgs,users,marketplaceProfiles,marketplaceConsumers,marketplaceLeads,jobs,photos}=dbModule;
  const tag=randomUUID();
  const app=Fastify();
  await app.register(jwt,{secret:"isolated-servprox-integration-test-secret"});
  await app.register(marketplaceRoutes,{prefix:"/api/marketplace"});
  await app.register(photoRoutes,{prefix:"/api/photos"});
  await app.ready();
  const orgIds:string[]=[];
  const consumerIds:string[]=[];
  try{
    async function provider(){
      const [org]=await db.insert(orgs).values({name:"Test "+tag}).returning();
      orgIds.push(org.id);
      const [user]=await db.insert(users).values({orgId:org.id,name:"Prestador",email:randomUUID()+"@example.test",role:"owner"}).returning();
      const [profile]=await db.insert(marketplaceProfiles).values({orgId:org.id,displayName:"Prestador teste",category:"Ar-condicionado",city:"Teresina",cityKey:"teresina",state:"PI",description:"Perfil fictício de teste",published:true}).returning();
      return {orgId:org.id,profileId:profile.id,headers:{authorization:"Bearer "+app.jwt.sign({userId:user.id,orgId:org.id,role:"owner"})}};
    }
    const aProvider=await provider(),bProvider=await provider();
    const request=(url:string,method:"GET"|"POST"|"PATCH"="GET",payload?:unknown,headers?:Record<string,string>)=>app.inject({url:"/api/marketplace"+url,method,headers,...(payload===undefined?{}:{payload:JSON.stringify(payload),headers:{...headers,"content-type":"application/json"}})});
    async function consumer(label:string){
      const res=await request("/consumer/register","POST",{name:label,email:label.toLowerCase().replace(/\s+/g,"-")+"-"+tag+"@example.test",password:"long-test-password-123"});
      assert.equal(res.statusCode,201,res.body);
      consumerIds.push(res.json().id);
      const header=res.headers["set-cookie"];
      const cookie=(Array.isArray(header)?header[0]:header)!.split(";")[0];
      return {cookie};
    }
    const a=await consumer("Cliente A"),b=await consumer("Cliente B");
    const created=await request("/leads","POST",{profileId:aProvider.profileId,customerName:"Cliente A",contact:"test@example.test",message:"Orçamento fictício para teste de contratação.",consent:true},a);
    assert.equal(created.statusCode,201,created.body);
    const originalToken=created.json().token;
    const orders=await request("/consumer/orders","GET",undefined,a);
    assert.equal(orders.statusCode,200,orders.body);
    const leadId=orders.json().items[0].id;
    assert.equal((await request("/consumer/orders","GET",undefined,b)).json().items.length,0);
    assert.equal((await request("/tracking","POST",{leadId},b)).statusCode,404);
    assert.equal((await request("/consumer/claim","POST",{token:originalToken},b)).statusCode,409);
    assert.equal((await request("/me/leads/"+leadId,"PATCH",{status:"contacted"},bProvider.headers)).statusCode,404);
    assert.equal((await request("/me/leads/"+leadId,"PATCH",{status:"contacted"},aProvider.headers)).statusCode,200);
    const proposal={title:"Manutenção",description:"Reparo fictício",priceCents:10000};
    assert.equal((await request("/me/leads/"+leadId+"/proposal","POST",proposal,aProvider.headers)).statusCode,200);
    const quote=await request("/tracking","POST",{leadId},a);assert.equal(quote.statusCode,200,quote.body);
    const stale=quote.json().revision;
    assert.equal((await request("/me/leads/"+leadId+"/proposal","POST",{...proposal,priceCents:20000},aProvider.headers)).statusCode,200);
    assert.equal((await request("/tracking/decision","POST",{leadId,decision:"approve",revision:stale},a)).statusCode,409);
    const current=(await request("/tracking","POST",{leadId},a)).json().revision;
    assert.equal((await request("/tracking/decision","POST",{leadId,decision:"approve",revision:current},b)).statusCode,404);
    assert.equal((await request("/tracking/decision","POST",{leadId,decision:"approve",revision:current},a)).statusCode,200);
    assert.equal((await request("/tracking/decision","POST",{leadId,decision:"approve",revision:current},a)).statusCode,200);
    const [lead]=await db.select().from(marketplaceLeads).where(eq(marketplaceLeads.id,leadId));
    assert.ok(lead.jobId);
    const [job]=await db.select().from(jobs).where(eq(jobs.id,lead.jobId!));
    assert.equal(job.total,20000);
    assert.equal((await request("/tracking/messages/send","POST",{leadId,body:"Olá, mensagem de teste"},a)).statusCode,201);
    assert.equal((await request("/tracking/messages","POST",{leadId},b)).statusCode,404);
    assert.equal((await request("/me/leads/"+leadId+"/messages","GET",undefined,bProvider.headers)).statusCode,404);
    assert.equal((await request("/me/leads/"+leadId+"/messages","GET",undefined,aProvider.headers)).json().items.length,1);
    assert.equal((await request("/me/leads/"+leadId+"/messages","POST",{body:"Resposta de teste"},aProvider.headers)).statusCode,201);
    assert.equal((await request("/tracking/messages","POST",{leadId},a)).json().items.length,2);
    const [photo]=await db.insert(photos).values({id:randomUUID(),orgId:aProvider.orgId,jobId:job.id,objectKey:"test-only",contentType:"image/png"}).returning();
    assert.equal((await request("/tracking/photos","POST",{leadId},a)).json().items.length,0);
    const shared=await app.inject({url:"/api/photos/"+photo.id+"/share",method:"PATCH",headers:aProvider.headers,payload:{shared:true}});
    assert.equal(shared.statusCode,200,shared.body);
    assert.equal((await request("/tracking/photos","POST",{leadId},a)).json().items.length,1);
    assert.equal((await request("/tracking/photos/file","POST",{leadId,photoId:photo.id},b)).statusCode,404);
    assert.equal((await app.inject({url:"/api/photos/"+photo.id+"/share",method:"PATCH",headers:bProvider.headers,payload:{shared:false}})).statusCode,404);
    assert.equal((await app.inject({url:"/api/photos/"+photo.id+"/share",method:"PATCH",headers:aProvider.headers,payload:{shared:false}})).statusCode,200);
    assert.equal((await request("/tracking/photos","POST",{leadId},a)).json().items.length,0);
    assert.equal((await request("/tracking/review","POST",{leadId,rating:5,comment:"Teste"},a)).statusCode,409);
    await db.update(jobs).set({status:"completed"}).where(eq(jobs.id,job.id));
    assert.equal((await request("/tracking/review","POST",{leadId,rating:5,comment:"Teste"},a)).statusCode,200);
    assert.equal((await request("/tracking/review","POST",{leadId,rating:5,comment:"Teste"},a)).statusCode,409);
    assert.equal((await request("/profiles/"+aProvider.profileId+"/statistics")).json().reviewCount,1);
    assert.equal((await request("/consumer/logout","POST",{},a)).statusCode,200);
    assert.equal((await request("/tracking","POST",{leadId},a)).statusCode,404);
  }finally{
    for(const id of orgIds)await db.delete(orgs).where(eq(orgs.id,id));
    for(const id of consumerIds)await db.delete(marketplaceConsumers).where(eq(marketplaceConsumers.id,id));
    await app.close();
    await db.$client.end();
  }
});
