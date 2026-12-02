import {test} from "node:test";
import assert from "node:assert/strict";
import {PortalLoginService} from "../src/modules/cg-04-membership-volunteers/application/portal-login.service";
import {PublicPatientSignupService} from "../src/modules/cg-01-identity-access/application/public-patient-signup.service";
const applicant="10000000-0000-4000-8000-000000000001";
const realm="10000000-0000-4000-8000-000000000002";
const staff="10000000-0000-4000-8000-000000000003";
const ref="10000000-0000-4000-8000-000000000004";
const app="10000000-0000-4000-8000-000000000005";
const role="10000000-0000-4000-8000-000000000006";
const branch="10000000-0000-4000-8000-000000000007";
const initial={id:applicant,case_status:"OWNER_COMPLETED",application_status:"APPROVED",application_id:app,
 case_version:3,app_version:4,case_digest:"approved",app_digest:"approved",branch_ref:branch,name:"Test applicant",
 email:"test@example.invalid",mobile:"+919123456789",account_status:"ACTIVE",account_revision:9,
 membership_guest:false,volunteer_guest:false,normalized_email:"test@example.invalid",normalized_mobile:"9123456789",
 contact_phone:"+919123456789",role_name:"careganga community applicant",credential:true,approved:true,completed:true,whatsapp_consent:false};
function fixture(overrides:Partial<typeof initial> & {role_name?:string|null}={},options:{prior?:number;duplicate?:boolean;ready?:boolean;deny?:boolean;scoped?:boolean}={}){
 const source={...initial,...overrides},calls:{sql:string;args:unknown[]}[]=[],sent:string[]=[];
 const tx={query:async(sql:string,args:unknown[]=[])=>{
  calls.push({sql,args});
  if(sql.includes("SELECT a.id,c.status AS case_status"))return {rows:[source],rowCount:1};
  if(sql.includes("safe_context->>'revision'"))return {rows:options.prior===undefined?[]:[{revision:String(options.prior)}]};
  if(sql.includes("cg04_member_approved_source"))return {rows:[{ready:options.ready??true}]};
  if(sql.includes("SELECT 1 FROM account WHERE id<>"))return {rows:[],rowCount:options.duplicate?1:0};
  if(sql.includes("SELECT r.id FROM role"))return {rows:[{id:role}],rowCount:1};
  if(sql.includes("UPDATE account SET"))return {rows:[{revision:source.account_revision+1}],rowCount:1};
  return {rows:[],rowCount:0};
 },release:()=>{}};
 const service=new PortalLoginService({connect:async()=>tx,query:tx.query} as never,
  {requireAction:async()=>{if(options.deny)throw Error("permission denied");return {realmId:realm,accountId:staff};}} as never,
  {assertCurrent:async()=>{}} as never,{projectBranchScope:async()=>({all:!options.scoped,branches:[]})} as never,
  {isConfigured:()=>true,send:async(_email:string,_subject:string,body:string)=>{sent.push(body);return "PROVIDER_ACCEPTED";}} as never);
 return {service,calls,sent};
}
test("disable revokes all sessions and challenges without replacing the password or enrollment",async()=>{
 const {service,calls,sent}=fixture();
 const result=await service.update("staff",ref,"MEMBER",{enabled:false});
 assert.equal(result.enabled,false);
 assert.ok(calls.some(c=>c.sql.includes("UPDATE account SET status")&&c.args[1]==="SUSPENDED"));
 assert.ok(calls.some(c=>c.sql.includes("UPDATE auth_session SET revoked_at")));
 assert.ok(calls.some(c=>c.sql.includes("UPDATE auth_challenge SET consumed_at")));
 assert.ok(!calls.some(c=>/INSERT INTO identity_credential|UPDATE member SET|UPDATE volunteer SET/.test(c.sql)));
 assert.equal(sent.length,0);
});
test("reactivate only a portal-disabled account at the matching revision; retain password",async()=>{
 const {service,calls,sent}=fixture({account_status:"SUSPENDED"},{prior:9});
 assert.equal((await service.update("staff",ref,"VOLUNTEER",{enabled:true})).enabled,true);
 assert.ok(!calls.some(c=>c.sql.includes("INSERT INTO identity_credential")));
 assert.match(sent[0]??"",/existing password/);
 const other=fixture({account_status:"SUSPENDED"},{prior:8});
 await assert.rejects(other.service.update("staff",ref,"MEMBER",{enabled:true}));
 assert.ok(!other.calls.some(c=>c.sql.includes("UPDATE account SET")));
});
test("unapproved or out-of-scope case and missing reviewer permission cannot mutate accounts",async()=>{
 for(const f of [fixture({approved:false}),fixture({}, {scoped:true}),fixture({}, {deny:true})]){
  await assert.rejects(f.service.update("staff",ref,"MEMBER",{enabled:false}));
  assert.ok(!f.calls.some(c=>c.sql.includes("UPDATE account SET")));
 }
});
test("guest provisioning rejects duplicate contact and incomplete member payment before mutation",async()=>{
 const guest={membership_guest:true,credential:false,role_name:"",normalized_email:"",normalized_mobile:""};
 const duplicate=fixture(guest,{duplicate:true});
 await assert.rejects(duplicate.service.update("staff",ref,"MEMBER",{enabled:true}));
 const pending=fixture({...guest,case_status:"PENDING_OWNER",application_status:"SUBMITTED",app_version:3,completed:false},{ready:false});
 await assert.rejects(pending.service.update("staff",ref,"MEMBER",{enabled:true}));
 for(const f of [duplicate,pending])assert.ok(!f.calls.some(c=>c.sql.includes("UPDATE account SET")));
});
test("approved guest uses original account, hashes initial credential, and does not return or audit password",async()=>{
 const {service,calls,sent}=fixture({volunteer_guest:true,credential:false,role_name:"",normalized_email:"",normalized_mobile:""});
 const result=await service.update("staff",ref,"VOLUNTEER",{enabled:true});
 assert.equal(result.enabled,true);
 const password=/Password: ([A-Za-z0-9_-]+)/.exec(sent[0]??"")?.[1];
 assert.ok(password&&password.length>=32);
 const credential=calls.find(c=>c.sql.includes("INSERT INTO identity_credential"));
 assert.equal(credential?.args[0],applicant);
 assert.notEqual(credential?.args[1],password);
 assert.ok(!JSON.stringify(result).includes(password));
 assert.ok(!calls.filter(c=>c.sql.includes("INSERT INTO access_audit")).some(c=>JSON.stringify(c.args).includes(password)));
 assert.ok(calls.some(c=>c.sql.includes("UPDATE volunteer_guest_session")));
});
test("old volunteer guest claim endpoints no longer issue credentials or OTP",async()=>{
 const service=new PublicPatientSignupService({} as never,{verifyVolunteerSession:async()=>({volunteerGuest:true})} as never);
 await assert.rejects(service.startVolunteerClaim("guest","test"),(e:unknown)=>(e as {getStatus:()=>number}).getStatus()===409);
 await assert.rejects(service.completeVolunteerClaim("guest",{},"test"),(e:unknown)=>(e as {getStatus:()=>number}).getStatus()===409);
});
