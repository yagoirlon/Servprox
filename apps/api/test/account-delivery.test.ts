import { test } from "node:test";
import assert from "node:assert/strict";
import { accountMailAvailable, sendAccountEmail, verifyConfig, startSms, checkSms, normalizeBrazilianMobile } from "../src/account-delivery.js";

const env = { ACCOUNT_SMS_PROVIDER:"twilio", TWILIO_ACCOUNT_SID:"AC"+"a".repeat(32),
  TWILIO_VERIFY_SERVICE_SID:"VA"+"b".repeat(32), TWILIO_API_KEY_SID:"SK"+"c".repeat(32), TWILIO_API_KEY_SECRET:"fake_test_only" };
const config = verifyConfig(env)!;
const phone = "+5586999990000";
const verificationSid = "VE"+"d".repeat(32);
const response = {sid:verificationSid, account_sid:config.accountSid, service_sid:config.serviceSid, to:phone, channel:"sms"};
const fakeFetch = (fn: (url: string, init: RequestInit) => Response | Promise<Response>) => ((url: string, init: RequestInit) => fn(url, init)) as typeof fetch;

test("Brazil mobile normalization is strict and rejects foreign or landline numbers", () => {
  for (const input of ["(86) 99999-0000", "86999990000", "+55 86 99999-0000", "5586999990000"]) assert.equal(normalizeBrazilianMobile(input),phone);
  for (const input of ["+1 555 9999999","(86) 3333-0000","+55 86 88888-0000","00000000000","86<script>999990000","+86999990000"]) assert.equal(normalizeBrazilianMobile(input),null);
});
test("missing, disabled, malformed configuration fails closed", () => {
  assert.equal(verifyConfig({}),null);
  assert.equal(verifyConfig({...env, ACCOUNT_SMS_PROVIDER:""}),null);
  assert.equal(verifyConfig({...env, TWILIO_VERIFY_SERVICE_SID:"invalid"}),null);
  assert.equal(accountMailAvailable({ACCOUNT_EMAIL_PROVIDER:"resend",RESEND_API_KEY:"",RESEND_FROM:"x@example.test"}),false);
  assert.equal(accountMailAvailable({ACCOUNT_EMAIL_PROVIDER:"unknown"}),false);
  assert.equal(accountMailAvailable({SMTP_HOST:"host",SMTP_USER:"user",SMTP_PASS:"secret",SMTP_PORT:"invalid"}),false);
});
test("Resend sends a real API-shaped request, never reports rejected mail as accepted", async () => {
  const env = {ACCOUNT_EMAIL_PROVIDER:"resend",RESEND_API_KEY:"re_fake_test",RESEND_FROM:"ServProx <no-reply@example.test>"};
  const message = {to:"owner@example.test",subject:"Confirme seu e-mail",text:"link"};
  const mock = fakeFetch((url,init)=>{
    assert.equal(url,"https://api.resend.com/emails");
    assert.equal(init.redirect,"error");
    assert.equal((init.headers as Record<string,string>).authorization,"Bearer re_fake_test");
    assert.deepEqual(JSON.parse(init.body as string),{from:env.RESEND_FROM,to:[message.to],subject:message.subject,text:message.text});
    return Response.json({id:"fake-email-id"});
  });
  assert.equal(await sendAccountEmail(message,env,mock),true);
  assert.equal(await sendAccountEmail(message,env,fakeFetch(()=>Response.json({error:"bad key"},{status:401}))),false);
  assert.equal(await sendAccountEmail(message,env,fakeFetch(()=>Response.json({}))),false);
  assert.equal(await sendAccountEmail(message,{},fakeFetch(()=>{throw Error("must not send");})),false);
  await assert.rejects(sendAccountEmail(message,env,fakeFetch(()=>{throw Error("timeout");})));
});
test("Twilio sends Brazilian SMS using the dedicated service and verifies only the stored SID", async () => {
  const send = fakeFetch((url,init)=>{
    assert.equal(url,"https://verify.twilio.com/v2/Services/"+config.serviceSid+"/Verifications");
    assert.equal(init.redirect,"error");
    assert.equal((init.headers as Record<string,string>).authorization,"Basic "+Buffer.from(config.username+":"+config.password).toString("base64"));
    assert.deepEqual(Object.fromEntries(init.body as URLSearchParams),{To:phone,Channel:"sms",Locale:"pt"});
    return Response.json({...response,status:"pending"});
  });
  assert.equal(await startSms(config,phone,send),verificationSid);
  const check = fakeFetch((url,init)=>{
    assert.equal(url,"https://verify.twilio.com/v2/Services/"+config.serviceSid+"/VerificationCheck");
    assert.deepEqual(Object.fromEntries(init.body as URLSearchParams),{VerificationSid:verificationSid,Code:"123456"});
    return Response.json({...response,status:"approved",valid:true});
  });
  assert.equal(await checkSms(config,phone,verificationSid,"123456",check),true);
});
test("rejected, expired, mismatched or unavailable provider replies never verify a phone", async () => {
  for (const body of [{...response,status:"pending",valid:false},{...response,status:"approved",valid:true,to:"+5511999999999"},{...response,status:"approved",valid:true,sid:"VE"+"e".repeat(32)},{...response,status:"approved",valid:true,service_sid:"VA"+"f".repeat(32)}]) {
    assert.equal(await checkSms(config,phone,verificationSid,"123456",fakeFetch(()=>Response.json(body))),false);
  }
  for (const status of [400,404,429]) assert.equal(await checkSms(config,phone,verificationSid,"123456",fakeFetch(()=>Response.json({},{status}))),false);
  await assert.rejects(checkSms(config,phone,verificationSid,"123456",fakeFetch(()=>Response.json({},{status:503}))));
  await assert.rejects(startSms(config,phone,fakeFetch(()=>Response.json({...response,to:"+5511999999999",status:"pending"}))));
  assert.equal(await checkSms(config,phone,verificationSid,"abc",fakeFetch(()=>{throw Error("must not send");})),false);
});
