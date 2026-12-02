import test from "node:test";
import assert from "node:assert/strict";
import {donationSessionState} from "../../web/src/features/campaigns/donation-session-state";

test("verified captured donation is resolved even when accounting remains pending",()=>{
 assert.equal(donationSessionState({status:"RECONCILIATION_PENDING",received:false,paymentVerified:true}),"RESOLVED");
 assert.equal(donationSessionState({status:"VERIFIED_EXTERNAL",received:false,paymentVerified:true}),"RESOLVED");
});
test("posted and refunded donations never block a new donation",()=>{
 for(const status of ["RECEIVED_POSTED","REFUNDED_FULL","REFUNDED_PARTIAL"])
  assert.equal(donationSessionState({status,received:true,paymentVerified:false}),"RESOLVED");
});
test("unpaid terminal donations release only the active pointer",()=>{
 for(const status of ["FAILED","EXPIRED"])
  assert.equal(donationSessionState({status,received:false,paymentVerified:false}),"RESOLVED");
});
test("requested, open and unverified payments remain resumable",()=>{
 for(const status of ["REQUESTED","LINK_READY","PAYMENT_PENDING","VERIFIED_EXTERNAL","RECONCILIATION_PENDING"])
  assert.equal(donationSessionState({status,received:false,paymentVerified:false}),"UNRESOLVED");
});
test("legacy status without capture flag stays conservative",()=>{
 assert.equal(donationSessionState({status:"RECONCILIATION_PENDING",received:false}),"UNRESOLVED");
 assert.equal(donationSessionState({status:"RECEIVED_POSTED",received:true}),"RESOLVED");
});
test("unavailable or malformed status cannot release an unresolved payment",()=>{
 for(const v of [null,[],{},true,{status:"LINK_READY"},{status:"LINK_READY",received:"true"},{status:"LINK_READY",received:false,paymentVerified:"true"},{status:"STATUS_UNAVAILABLE",received:false}])
  assert.equal(donationSessionState(v),"UNKNOWN");
});
test("contradictory paid or terminal status is not accepted",()=>{
 for(const v of [{status:"FAILED",received:false,paymentVerified:true},{status:"LINK_READY",received:true},{status:"LINK_READY",received:false,paymentVerified:true},{status:"RECEIVED_POSTED",received:false,paymentVerified:true}])
  assert.equal(donationSessionState(v),"UNKNOWN");
});
