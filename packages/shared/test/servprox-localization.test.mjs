import assert from "node:assert/strict";
import test from "node:test";
import {businessSettingsDefaults,mergeBusinessSettings} from "../src/business-settings.ts";
test("Brazilian defaults use Portuguese text and São Paulo timezone",()=>{
 const settings=businessSettingsDefaults(true);
 assert.equal(settings.businessHours.timezone,"America/Sao_Paulo");
 assert.deepEqual(settings.estimate.optionLabels,["Básico","Intermediário","Completo"]);
 assert.match(settings.messages.invoiceEmailSubject,/Fatura/);
 assert.match(settings.messages.portalLinkBody,/\{\{portalLink\}\}/);
 assert.match(settings.messages.portalLinkBody,/\{\{#portalExpiresAt\}\}/);
});
test("BRL defaults preserve customized messages and existing timezone",()=>{
 const previous=process.env.NEXT_PUBLIC_SERVPROX_CURRENCY;
 try{process.env.NEXT_PUBLIC_SERVPROX_CURRENCY="BRL";
 const settings=mergeBusinessSettings({invoice:{defaultMessage:"Minha política de cobrança"},businessHours:{timezone:"America/Manaus"},estimate:{optionLabels:["Especial","Extra","VIP"]}});
 assert.equal(settings.invoice.defaultMessage,"Minha política de cobrança");
 assert.equal(settings.businessHours.timezone,"America/Manaus");
 assert.deepEqual(settings.estimate.optionLabels,["Especial","Extra","VIP"]);
 }finally{if(previous===undefined)delete process.env.NEXT_PUBLIC_SERVPROX_CURRENCY;else process.env.NEXT_PUBLIC_SERVPROX_CURRENCY=previous;}
});
