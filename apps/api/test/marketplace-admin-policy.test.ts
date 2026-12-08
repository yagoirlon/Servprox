import assert from "node:assert/strict";
import test from "node:test";
import {platformAdminAllowed,campaignDecision} from "../src/marketplace-admin-policy.js";
test("platform admin requires explicitly configured UUID and verified email",()=>{
 const id="12345678-1234-1234-1234-123456789012",actor={id,emailVerifiedAt:new Date()};
 assert.equal(platformAdminAllowed(actor,id),true);
 for(const config of [undefined,"","owner@example.test","bad", "12345678-1234-1234-1234-123456789013"])assert.equal(platformAdminAllowed(actor,config),false);
 assert.equal(platformAdminAllowed({...actor,emailVerifiedAt:null},id),false);
});
test("test campaign decisions enforce status, visibility and expiry",()=>{
 assert.equal(campaignDecision("pending","activate_test",true,false,false),"test_active");
 assert.equal(campaignDecision("pending","activate_test",true,true,false),null);
 assert.equal(campaignDecision("pending","activate_test",false,false,false),null);
 assert.equal(campaignDecision("pending","reject",false,true,false),"cancelled");
 assert.equal(campaignDecision("test_active","stop_test",true,false,false),"cancelled");
 assert.equal(campaignDecision("test_active","stop_test",true,false,true),null);
 assert.equal(campaignDecision("cancelled","activate_test",true,false,false),null);
});
