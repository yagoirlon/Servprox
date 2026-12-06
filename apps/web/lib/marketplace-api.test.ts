import assert from "node:assert/strict";
import test from "node:test";
import { MarketplaceError, marketplaceRequest, money } from "./marketplace-api.js";

test("consulta de pedidos mantém cookie, parâmetros e cache desativado", async (t) => {
  const mocked=t.mock.method(globalThis,"fetch",async (input:RequestInfo|URL,options?:RequestInit)=>{
    assert.equal(String(input).split("/api")[1],"/marketplace/consumer/orders?offset=25&filter=review&search=manutencao");
    assert.equal(options?.method,"GET");
    assert.equal(options?.credentials,"include");
    assert.equal(options?.cache,"no-store");
    return Response.json({items:[],hasMore:false,summary:{total:0,review:0}});
  });
  const result=await marketplaceRequest<{summary:{total:number}}>("/marketplace/consumer/orders?offset=25&filter=review&search=manutencao");
  assert.equal(result.summary.total,0);
  assert.equal(mocked.mock.callCount(),1);
});

test("aprovação e revisão são enviadas como JSON com a sessão", async(t)=>{
  t.mock.method(globalThis,"fetch",async (_input:RequestInfo|URL,options?:RequestInit)=>{
    assert.equal(options?.method,"POST");
    assert.equal(options?.credentials,"include");
    assert.equal(new Headers(options?.headers).get("Content-Type"),"application/json");
    assert.deepEqual(JSON.parse(String(options?.body)),{leadId:"pedido-ficticio",decision:"approve",revision:"revisao-ficticia"});
    return Response.json({ok:true});
  });
  assert.deepEqual(await marketplaceRequest("/marketplace/tracking/decision","POST",{leadId:"pedido-ficticio",decision:"approve",revision:"revisao-ficticia"}),{ok:true});
});

test("sessão expirada preserva código 401 e mensagem do servidor",async(t)=>{
  t.mock.method(globalThis,"fetch",async()=>Response.json({error:"Entre na sua conta de cliente."},{status:401}));
  await assert.rejects(marketplaceRequest("/marketplace/consumer/me"),e=>e instanceof MarketplaceError&&e.status===401&&e.message==="Entre na sua conta de cliente.");
});

test("conflito de proposta preserva código 409",async(t)=>{
  t.mock.method(globalThis,"fetch",async()=>Response.json({error:"Proposta atualizada."},{status:409}));
  await assert.rejects(marketplaceRequest("/marketplace/tracking/decision","POST",{}),e=>e instanceof MarketplaceError&&e.status===409);
});

test("falha de conexão retorna mensagem em português",async(t)=>{
  t.mock.method(globalThis,"fetch",async()=>{throw new Error("network error")});
  await assert.rejects(marketplaceRequest("/marketplace/consumer/me"),e=>e instanceof MarketplaceError&&e.status===0&&/conectar ao servidor/.test(e.message));
});

test("erro não JSON retorna mensagem genérica",async(t)=>{
  t.mock.method(globalThis,"fetch",async()=>new Response("<html>error</html>",{status:502}));
  await assert.rejects(marketplaceRequest("/marketplace/consumer/me"),e=>e instanceof MarketplaceError&&e.status===502&&/Não foi possível/.test(e.message));
});

test("valores do marketplace aparecem em reais sem perda de centavos",()=>{
  assert.equal(money(123456).replace(/\s/g," "),"R$ 1.234,56");
  assert.equal(money(1).replace(/\s/g," "),"R$ 0,01");
});
