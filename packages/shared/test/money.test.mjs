import assert from "node:assert/strict";
import test from "node:test";
import {billingCurrency,formatBillingMoney,parseMoneyInput} from "../src/money.ts";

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

test("accepts comma and point without rounding or silent truncation",()=>{
  for(const [input,expected] of [["123,45",12345],["123.45",12345],["0,1",10],["0",0],["21474836,47",2147483647]])assert.equal(parseMoneyInput(input),expected);
  for(const input of ["","1,234","1.000,50","12abc","-1","1e3","NaN","21474836,48"])assert.equal(parseMoneyInput(input),null);
});
