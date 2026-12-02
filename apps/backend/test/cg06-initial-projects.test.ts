import test from "node:test";
import assert from "node:assert/strict";
import {parseInitialProjects,parseProfile} from "../src/modules/cg-06-beneficiaries-assistance/domain/beneficiary-input";
const a="11111111-1111-4111-8111-111111111111",b="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const profile={requestKey:a,name:"Example Person",stateRef:a,beneficiaryType:"Individual",consentKind:"SELF",consentPurpose:"Foundation assistance",consentAcknowledged:true};
test("initial project selection is optional, normalized and deterministic",()=>{
 assert.deepEqual(parseInitialProjects(undefined),[]);
 assert.deepEqual(parseInitialProjects([b.toUpperCase(),a]),[a,b]);
 assert.equal("initialProjectRefs" in parseProfile(profile,true),false);
 assert.deepEqual(parseProfile({...profile,initialProjectRefs:[b,a]},true).initialProjectRefs,[a,b]);
});
test("invalid, duplicate, oversized and edit-only project selection is denied",()=>{
 for(const value of [null,a,["invalid"],[b,b.toUpperCase()],Array(21).fill(a)])assert.throws(()=>parseInitialProjects(value));
 assert.throws(()=>parseProfile({...profile,expectedRevision:1,initialProjectRefs:[a]},false));
});
