import test from "node:test";
import assert from "node:assert/strict";
import {MembershipRosterService} from "../src/modules/cg-04-membership-volunteers/application/membership-roster.service";

const realm="11111111-1111-4111-8111-111111111111",branch="22222222-2222-4222-8222-222222222222";
function fixture(){
 const calls:{sql:string;args:unknown[]}[]=[],permissions:string[]=[];
 const tx={query:async(sql:string,args:unknown[]=[])=>{
  calls.push({sql,args});
  if(sql.startsWith("SELECT m.id AS ref"))return {rows:[]};
  if(sql.startsWith("SELECT DISTINCT"))return {rows:[]};
  if(sql.startsWith("WITH scoped"))return {rows:[]};
  return {rows:[]};
 },release(){}};
 const actor={realmId:realm,accountId:realm};
 const service=new MembershipRosterService({connect:async()=>tx} as never,{requireAction:async(_token:string,p:string)=>{permissions.push(p);return actor;}} as never,{assertCurrent:async(_tx:unknown,_a:unknown,p:string)=>{permissions.push(p);}} as never,{projectBranchScope:async()=>({all:false,branches:[{value:branch,label:"Test branch"}]})} as never);
 return {service,calls,permissions};
}
test("patron exact plan and expiry filters preserve realm and branch scope and cursor parameters",async()=>{
 const {service,calls,permissions}=fixture();
 const result=await service.list("test",{plan:"Care Start",expiry:"NEXT_30"});
 const query=calls.find(x=>x.sql.startsWith("SELECT m.id AS ref"))!;
 assert.ok(query);assert.ok(query.sql.includes("v.name=$12"));assert.ok(query.sql.includes("$13='NEXT_30'"));assert.ok(query.sql.includes("$14::timestamptz"));assert.ok(query.sql.includes("$15::uuid"));
 assert.deepEqual(query.args,[realm,[branch],false,"ALL","ALL","",null,"ALL",null,null,null,"Care Start","NEXT_30",null,null]);
 assert.deepEqual(permissions,["membership.members.view","membership.members.view"]);assert.equal(result.items.length,0);
});
test("legacy roster defaults and filtered CSV remain compatible",async()=>{
 const {service,calls,permissions}=fixture();
 await service.list("test",{});
 const query=calls.find(x=>x.sql.startsWith("SELECT m.id AS ref"))!;
 assert.deepEqual(query.args.slice(11),["","ALL",null,null]);
 calls.length=0;
 await service.export("test",{plan:"Care Start",expiry:"LIFETIME"});
 const exported=calls.find(x=>x.sql.startsWith("SELECT m.id AS ref"))!;
 assert.deepEqual(exported.args.slice(11),["Care Start","LIFETIME"]);
 assert.ok(!exported.sql.includes("$14::timestamptz"));
 assert.ok(permissions.includes("membership.members.export"));
 assert.ok(calls.some(x=>x.sql.includes("INSERT INTO membership_member_export_audit")));
});
test("invalid filters and out-of-scope branches are refused",async()=>{
 const {service,calls}=fixture();
 await assert.rejects(service.list("test",{expiry:"INVALID"}));
 await assert.rejects(service.list("test",{plan:"<script>"}));
 await assert.rejects(service.list("test",{branch:realm}));
 assert.ok(!calls.some(x=>x.sql.startsWith("SELECT m.id AS ref")));
});
