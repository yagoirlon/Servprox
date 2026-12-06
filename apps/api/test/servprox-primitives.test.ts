import assert from "node:assert/strict";
import test from "node:test";
import type { FastifyReply, FastifyRequest } from "fastify";
import { hashPassword, verifyPassword } from "../src/auth.js";
import { createFixedWindowRateLimit, requestIpKey } from "../src/rate-limit.js";

test("senha correta funciona e senha incorreta é rejeitada", async () => {
  const stored = await hashPassword("senha-ficticia-123");
  assert.notEqual(stored, "senha-ficticia-123");
  assert.match(stored, /^[a-f0-9]{32}:[a-f0-9]{128}$/);
  assert.equal(await verifyPassword("senha-ficticia-123", stored), true);
  assert.equal(await verifyPassword("senha-incorreta-123", stored), false);
});

test("a mesma senha utiliza sais diferentes", async () => {
  const hashes = await Promise.all([hashPassword("senha-ficticia-123"), hashPassword("senha-ficticia-123")]);
  assert.notEqual(hashes[0], hashes[1]);
  assert.equal(await verifyPassword("senha-ficticia-123", hashes[1]), true);
});

test("hash inválido não autentica", async () => {
  for (const stored of ["", "invalid", "00:ff", "00:zz"]) {
    assert.equal(await verifyPassword("senha-ficticia-123", stored), false);
  }
});

function request(ip: string) { return { ip } as FastifyRequest; }
function reply() {
  const headers = new Map<string,string>();
  let status = 200;
  const mock = {
    header(name:string,value:string){ headers.set(name,value); return mock; },
    code(value:number){status=value;return mock;},
    send(body:unknown){return body;},
  };
  return { mock:mock as unknown as FastifyReply, headers, status:()=>status };
}

test("limite de tentativas bloqueia excesso e libera após a janela", async () => {
  let now=1000;
  const limit=createFixedWindowRateLimit({max:2,windowMs:10000,key:requestIpKey,now:()=>now});
  const r1=reply();await limit(request("a"),r1.mock);
  assert.equal(r1.headers.get("X-RateLimit-Remaining"),"1");
  const r2=reply();await limit(request("a"),r2.mock);
  assert.equal(r2.headers.get("X-RateLimit-Remaining"),"0");
  const r3=reply();await limit(request("a"),r3.mock);
  assert.equal(r3.status(),429);
  assert.equal(r3.headers.get("Retry-After"),"10");
  now=11000;
  const r4=reply();await limit(request("a"),r4.mock);
  assert.equal(r4.status(),200);
  assert.equal(r4.headers.get("X-RateLimit-Remaining"),"1");
});

test("limite de tentativas é independente entre endereços IP", async () => {
  const limit=createFixedWindowRateLimit({max:1,windowMs:10000,key:requestIpKey});
  await limit(request("a"),reply().mock);
  const blocked=reply();await limit(request("a"),blocked.mock);
  const other=reply();await limit(request("b"),other.mock);
  assert.equal(blocked.status(),429);
  assert.equal(other.status(),200);
});
