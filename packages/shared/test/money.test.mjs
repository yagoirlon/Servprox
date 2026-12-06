import assert from "node:assert/strict";
import test from "node:test";
import {billingCurrency,formatBillingMoney} from "../src/money.ts";

test("formats integer cents in Brazilian reais without changing their value",()=>{
  assert.equal(formatBillingMoney(123456,"BRL").replace(/\s/g," "),"R$ 1.234,56");
  assert.equal(formatBillingMoney(0,"BRL").replace(/\s/g," "),"R$ 0,00");
});
test("preserves legacy USD format",()=>{
  assert.equal(formatBillingMoney(123456,"USD"),"$1234.56");
});
test("requires an explicit currency setting for BRL",()=>{
  const prior=process.env.NEXT_PUBLIC_SERVPROX_CURRENCY;
  try{delete process.env.NEXT_PUBLIC_SERVPROX_CURRENCY;assert.equal(billingCurrency(),"USD");process.env.NEXT_PUBLIC_SERVPROX_CURRENCY="BRL";assert.equal(billingCurrency(),"BRL");}
  finally{if(prior===undefined)delete process.env.NEXT_PUBLIC_SERVPROX_CURRENCY;else process.env.NEXT_PUBLIC_SERVPROX_CURRENCY=prior;}
});
