import assert from "node:assert/strict";
import test from "node:test";
import { nextVerificationStatus, reviewFieldsChanged, verificationAdminAllowed, type VerificationAction, type VerificationStatus } from "../src/marketplace-verification-policy.js";

test("verification state machine allows only defined transitions", () => {
 const states:VerificationStatus[]=["unverified","pending","approved","rejected","revoked"];
 const actions:VerificationAction[]=["submit","withdraw","approve","reject","revoke","invalidate"];
 const expected:Record<string,VerificationStatus>={"unverified:submit":"pending","pending:withdraw":"unverified","pending:approve":"approved","pending:reject":"rejected","pending:invalidate":"unverified","approved:revoke":"revoked","approved:invalidate":"unverified","rejected:submit":"pending","rejected:invalidate":"unverified","revoked:submit":"pending","revoked:invalidate":"unverified"};
 for (const status of states) for (const action of actions) assert.equal(nextVerificationStatus(status,action),expected[status+":"+action]??null);
});
test("review invalidates on any change to reviewed commercial fields only", () => {
 const profile={displayName:"Teste",category:"Ar-condicionado",city:"Teresina",state:"PI",description:"Descrição comercial",whatsapp:"",published:true};
 assert.equal(reviewFieldsChanged(profile,{...profile}),false);
 for(const key of ["displayName","category","city","state","description","whatsapp"] as const) assert.equal(reviewFieldsChanged(profile,{...profile,[key]:profile[key]+"x"}),true);
 assert.equal(reviewFieldsChanged(profile,{...profile,published:false}),true);
});
test("reviewer is explicitly selected by user UUID, never by email or empty config",()=>{
 const id="abcdefab-1234-1234-1234-abcdefabcdef";
 assert.equal(verificationAdminAllowed(id,undefined),false);
 assert.equal(verificationAdminAllowed(id,""),false);
 assert.equal(verificationAdminAllowed(id,"admin@example.test"),false);
 assert.equal(verificationAdminAllowed(id," "+id.toUpperCase()+" "),true);
 assert.equal(verificationAdminAllowed("11111111-1111-1111-1111-111111111111",id),false);
});
