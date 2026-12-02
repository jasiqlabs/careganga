import test from "node:test";
import assert from "node:assert/strict";
import {assertPortalLoginApproval,parsePortalLoginCommand} from "../src/modules/cg-04-membership-volunteers/domain/portal-login-policy";
test("portal login accepts only independently approved application states",()=>{
 assert.doesNotThrow(()=>assertPortalLoginApproval("PENDING_OWNER","SUBMITTED"));
 assert.doesNotThrow(()=>assertPortalLoginApproval("OWNER_COMPLETED","APPROVED"));
 for(const state of ["DRAFT","SUBMITTED","IN_REVIEW","REJECTED","RETURNED","CANCELLED"])
  assert.throws(()=>assertPortalLoginApproval(state,"SUBMITTED"));
 assert.throws(()=>assertPortalLoginApproval("PENDING_OWNER","REJECTED"));
 assert.throws(()=>assertPortalLoginApproval("OWNER_COMPLETED","SUBMITTED"));
});
test("portal login command accepts only an explicit boolean and rejects injected fields",()=>{
 assert.deepEqual(parsePortalLoginCommand({enabled:true}),{enabled:true});
 assert.deepEqual(parsePortalLoginCommand({enabled:false}),{enabled:false});
 for(const value of [undefined,null,[],{},true,{enabled:"true"},{enabled:1},{enabled:true,role:"admin"},{enabled:true,accountId:"other"}])
  assert.throws(()=>parsePortalLoginCommand(value));
});
