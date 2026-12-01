import test from "node:test";
import assert from "node:assert/strict";
import type {Pool} from "pg";
import {SessionService} from "../src/modules/cg-01-identity-access/application/session.service";
import {FoundationStructureIdentityFacade} from "../src/modules/cg-01-identity-access/application/foundation-structure-identity.facade";
const token="mg_"+"ab".repeat(32);
const row={id:"session",account_id:"guest",root_realm_id:"root",display_name:"Applicant"};
test("guest token is accepted only by membership authorizer; no password proof",async()=>{
 const queries:string[]=[];
 const db={query:async(sql:string)=>{queries.push(sql);return {rows:sql.includes("membership_guest_session")?[row]:[],rowCount:sql.includes("membership_guest_session")?1:0};}} as unknown as Pool;
 const service=new SessionService(db);
 const actor=await service.verifyMembershipSession("Bearer "+token);
 assert.equal(actor.membershipGuest,true);
 assert.equal(actor.passwordAuthenticatedAt.getTime(),0);
 assert.match(queries[0],/g\.expires_at>now\(\)/);
 assert.match(queries[0],/g\.revoked_at IS NULL/);
 await assert.rejects(()=>service.verifySession("Bearer "+token));
 await assert.rejects(()=>service.verifyMembershipSession("Bearer mg_invalid"));
});
test("guest ownership must be rechecked before original membership operations",async()=>{
 const db={query:async()=>({rows:[row],rowCount:1})} as unknown as Pool;
 const actor=await new SessionService(db).verifyMembershipSession("Bearer "+token);
 const facade=new FoundationStructureIdentityFacade();
 const tx={query:async(sql:string,values:unknown[])=>{assert.match(sql,/g\.account_id=\$2/);assert.match(sql,/g\.expires_at>now\(\)/);assert.deepEqual(values,["session","guest","root"]);return {rows:[{name:"Applicant",mobile:"+919876543210",email:"applicant@example.org"}],rowCount:1};}} as unknown as import("pg").PoolClient;
 assert.equal((await facade.membershipApplicant(tx,actor)).email,"applicant@example.org");
 const expired={query:async()=>({rows:[],rowCount:0})} as unknown as import("pg").PoolClient;
 await assert.rejects(()=>facade.membershipApplicant(expired,actor));
});
