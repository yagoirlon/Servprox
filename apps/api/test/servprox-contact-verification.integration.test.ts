import assert from "node:assert/strict";
import test from "node:test";
import { randomUUID } from "node:crypto";

const url = process.env.SERVPROX_TEST_DATABASE_URL;
test("authenticated account contacts: real route contracts, mocked providers, persistent throttles", {skip:!url}, async t => {
  Object.assign(process.env,{
    DATABASE_URL:url!, NODE_ENV:"test", PUBLIC_WEB_URL:"https://example.test",
    ACCOUNT_EMAIL_PROVIDER:"resend", RESEND_API_KEY:"re_test_only", RESEND_FROM:"ServProx <no-reply@example.test>",
    ACCOUNT_SMS_PROVIDER:"twilio", TWILIO_ACCOUNT_SID:"AC"+"a".repeat(32), TWILIO_VERIFY_SERVICE_SID:"VA"+"b".repeat(32),
    TWILIO_API_KEY_SID:"SK"+"c".repeat(32), TWILIO_API_KEY_SECRET:"test_only"
  });
  const [{default:Fastify},{default:jwt},{db,orgs,users,marketplaceConsumers},{eq},{authRoutes},{consumerRoutes},{providerSessionTrusted},{hashPassword}] = await Promise.all([
    import("fastify"),import("@fastify/jwt"),import("@ofp/db"),import("drizzle-orm"),
    import("../src/routes/auth.js"),import("../src/marketplace-consumer.js"),
    import("../src/account-security.js"),import("../src/auth.js"),
  ]);
  const app=Fastify();
  await app.register(jwt,{secret:"isolated-contact-integration-secret",trusted:(req,token)=>providerSessionTrusted(req,token as import("../src/auth.js").JwtClaims)});
  await app.register(authRoutes,{prefix:"/api/auth"});
  await app.register(consumerRoutes,{prefix:"/api/marketplace"});
  await app.ready();
  const [org]=await db.insert(orgs).values({name:"Contact test "+randomUUID()}).returning();
  let consumerId:string|undefined;
  const emailTokens=new Map<string,string>();
  const sms=new Map<string,string>();
  let failMail=false, failSms=false, smsSends=0, smsChecks=0;
  t.mock.method(globalThis,"fetch",async (input: string,init:RequestInit)=>{
    if(input==="https://api.resend.com/emails"){
      if(failMail)return Response.json({message:"rejected"},{status:403});
      const body=JSON.parse(init.body as string);
      const link=body.text.match(/https:\/\/example\.test\/seguranca#[^\s]+/)[0];
      emailTokens.set(body.to[0],new URLSearchParams(new URL(link).hash.slice(1)).get("token")!);
      return Response.json({id:"mock-email"});
    }
    assert.ok(input.startsWith("https://verify.twilio.com/v2/Services/"));
    const form=init.body as URLSearchParams;
    const identity={account_sid:process.env.TWILIO_ACCOUNT_SID,service_sid:process.env.TWILIO_VERIFY_SERVICE_SID,channel:"sms"};
    if(input.endsWith("/Verifications")){
      smsSends++;
      if(failSms)return Response.json({},{status:503});
      const sid="VE"+randomUUID().replace(/-/g,"");
      sms.set(sid,form.get("To")!);
      return Response.json({...identity,sid,to:sms.get(sid),status:"pending"});
    }
    assert.ok(input.endsWith("/VerificationCheck"));
    smsChecks++;
    const sid=form.get("VerificationSid")!;
    const to=sms.get(sid);
    if(!to)return Response.json({},{status:404});
    const approved=form.get("Code")==="123456";
    if(approved)sms.delete(sid);
    return Response.json({...identity,sid,to,status:approved?"approved":"pending",valid:approved});
  });
  try{
    const password="contact-test-pass-123";
    const [user]=await db.insert(users).values({orgId:org.id,name:"Test",role:"owner",email:randomUUID()+"@example.test",passwordHash:await hashPassword(password)}).returning();
    const [consumer]=await db.insert(marketplaceConsumers).values({name:"Test",email:randomUUID()+"@example.test",passwordHash:await hashPassword(password)}).returning();
    consumerId=consumer.id;
    const pl=await app.inject({method:"POST",url:"/api/auth/login",payload:{email:user.email,password}});
    const cl=await app.inject({method:"POST",url:"/api/marketplace/consumer/login",payload:{email:consumer.email,password}});
    assert.equal(pl.statusCode,200,pl.body);assert.equal(cl.statusCode,200,cl.body);
    const cookie=cl.headers["set-cookie"];
    const headers=[{authorization:"Bearer "+pl.json().token},{cookie:(Array.isArray(cookie)?cookie[0]:cookie)!.split(";")[0]}];
    for(const [index,kind] of ["provider","consumer"].entries()){
      const provider=kind==="provider",table=provider?users:marketplaceConsumers,account=provider?user:consumer;
      const base=provider?"/api/auth/account":"/api/marketplace/consumer/security";
      const post=(path:string,payload:object,authenticated=true)=>app.inject({method:"POST",url:base+path,payload,headers:authenticated?headers[index]:{}});
      const status=()=>app.inject({url:base+"/status",headers:headers[index]});
      const phone=provider?"+5586999990000":"+5511999990001";
      assert.equal((await post("/request-phone-verification",{phone},false)).statusCode,401);
      assert.equal((await post("/request-phone-verification",{phone})).statusCode,403);
      assert.equal((await status()).json().phoneVerified,false);
      failMail=true;
      assert.equal((await post("/request-verification",{})).statusCode,502);
      assert.equal((await status()).json().emailVerified,false);
      await db.update(table).set({emailVerificationExpiresAt:new Date(0)}).where(eq(table.id,account.id));
      failMail=false;
      const mail=await post("/request-verification",{});
      assert.equal(mail.statusCode,202,mail.body);
      const token=emailTokens.get(account.email)!;
      assert.ok(token);assert.ok(!mail.body.includes(token));
      assert.equal((await post("/request-verification",{})).statusCode,429);
      assert.equal((await post("/verify",{token},false)).statusCode,200);
      assert.equal((await post("/verify",{token},false)).statusCode,400);
      assert.equal((await status()).json().emailVerified,true);
      // Failed paid delivery never produces a usable pending challenge.
      failSms=true;
      assert.equal((await post("/request-phone-verification",{phone})).statusCode,502);
      assert.equal((await status()).json().pendingPhone,null);
      assert.equal((await post("/request-phone-verification",{phone})).statusCode,429);
      await db.update(table).set({phoneVerificationRequestedAt:new Date(0)}).where(eq(table.id,account.id));
      failSms=false;
      const sent=await post("/request-phone-verification",{phone});
      assert.equal(sent.statusCode,202,sent.body);
      const pending=(await status()).json();
      assert.equal(pending.pendingPhone,phone);assert.equal(pending.phoneVerified,false);
      assert.ok(!("pendingSid" in pending));
      const checksBefore=smsChecks;
      assert.equal((await post("/verify-phone",{code:"000000"})).statusCode,400);
      assert.equal(smsChecks,checksBefore+1);
      assert.equal((await post("/verify-phone",{code:"123456"})).statusCode,200);
      assert.equal((await post("/verify-phone",{code:"123456"})).statusCode,400);
      const verified=(await status()).json();
      assert.equal(verified.phoneNumber,phone);assert.equal(verified.phoneVerified,true);assert.equal(verified.pendingPhone,null);
      // New phone needs a fresh verification, previous confirmed phone preserved.
      await db.update(table).set({phoneVerificationRequestedAt:new Date(0)}).where(eq(table.id,account.id));
      const otherPhone=provider?"+5586999990002":"+5511999990003";
      assert.equal((await post("/request-phone-verification",{phone:otherPhone})).statusCode,202);
      assert.equal((await status()).json().phoneNumber,phone);
      await db.update(table).set({phoneVerificationExpiresAt:new Date(0),phoneVerificationRequestedAt:new Date(0)}).where(eq(table.id,account.id));
      assert.equal((await post("/verify-phone",{code:"123456"})).statusCode,400);
      assert.equal((await post("/request-phone-verification",{phone:otherPhone})).statusCode,429);
      assert.equal((await status()).json().phoneNumber,phone);
    }
    assert.equal(smsSends,6);
  }finally{
    if(consumerId)await db.delete(marketplaceConsumers).where(eq(marketplaceConsumers.id,consumerId));
    await db.delete(orgs).where(eq(orgs.id,org.id));
    await app.close();
  }
});
