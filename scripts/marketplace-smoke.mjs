// Local-only end-to-end smoke test. Creates two test organizations and hides test listings at the end.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
const base = "http://localhost:3001/api";
async function req(path, method="GET", body, token, expected=200) {
 const response=await fetch(base+path,{method,headers:{...(body===undefined?{}:{"Content-Type":"application/json"}),...(token?{Authorization:"Bearer "+token}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const data=await response.json().catch(()=>null);
 assert.equal(response.status,expected,method+" "+path+": "+JSON.stringify(data));
 return data;
}
const key=randomUUID().slice(0,8);
async function register(letter){
 const email="marketplace-"+key+"-"+letter+"@example.com";
 return req("/auth/register","POST",{orgName:"ServProx teste "+letter,name:"Responsável teste",email,password:"Test-"+randomUUID()},undefined,201);
}
const a=await register("A"), b=await register("B");
const listing={displayName:"Teste "+key,category:"Eletricista",city:"Teresina",state:"PI",description:"Perfil fictício para teste de integração.",whatsapp:"",published:true};
try{
 await req("/marketplace/me","GET",undefined,undefined,401);
 const profile=await req("/marketplace/me/profile","PUT",listing,a.token);
 const found=await req("/marketplace/profiles?category=Eletricista&city=Teresina&state=PI");
 assert.ok(found.items.some(p=>p.id===profile.id));
 assert.ok(found.items.every(p=>!Object.hasOwn(p,"orgId")));
 await req("/marketplace/leads","POST",{profileId:profile.id,customerName:"Cliente Teste",contact:"cliente@example.com",message:"Preciso de um orçamento de teste.",consent:true},undefined,201);
 const inbox=await req("/marketplace/me","GET",undefined,a.token);
 const lead=inbox.leads.find(l=>l.customerName==="Cliente Teste");
 assert.ok(lead);
 assert.equal((await req("/marketplace/me","GET",undefined,b.token)).leads.length,0);
 await req("/marketplace/me/leads/"+lead.id,"PATCH",{status:"closed"},b.token,404);
 await req("/marketplace/me/leads/"+lead.id,"PATCH",{status:"contacted"},a.token);
 const campaign=await req("/marketplace/me/campaigns","POST",{plan:"week"},a.token,201);
 assert.equal(campaign.priceCents,2490);assert.equal(campaign.status,"pending");
 await req("/marketplace/me/campaigns","POST",{plan:"week"},a.token,409);
 await req("/marketplace/test-admin/campaigns/"+campaign.id,"PATCH",{action:"activate_test"},a.token,403);
 await req("/marketplace/me/campaigns/"+campaign.id+"/cancel","PATCH",undefined,a.token);
 console.log("PASS: cadastro, perfil, pesquisa, orçamento, isolamento entre empresas e campanhas pendentes.");
} finally {
 await req("/marketplace/me/profile","PUT",{...listing,published:false},a.token);
}
console.log("Os registros fictícios de teste permanecem no banco; perfil ocultado.");
