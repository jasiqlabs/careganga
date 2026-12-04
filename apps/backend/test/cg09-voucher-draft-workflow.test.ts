import test from "node:test";
import assert from "node:assert/strict";
import {FinanceVoucherDraftService} from "../src/modules/cg-09-finance-accounting/application/finance-voucher-draft.service";
type Args=ConstructorParameters<typeof FinanceVoucherDraftService>;
const id=(n:number)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const [realm,actorId,year,debit,credit,voucher,key,branch]=[1,2,3,4,5,6,7,8].map(id);
const input={financialYearRef:year,voucherType:"EXPENSE",postingDate:"2026-12-04",payeeName:"Test supplier",purpose:"Community materials",debitAccountRef:debit,creditAccountRef:credit,lines:[{description:"Materials",quantity:2,unitRate:"10.01",unit:"Pcs"}],taxPercent:"18",charges:"0.25",requestKey:key,vendorType:"Vendor",gstNumber:"27abcde1234f1z5",invoiceNumber:"INV-TEST",remarks:"Test remark"};
function harness(opts:{closed?:boolean;wrongBranch?:boolean;deny?:boolean;writeFailure?:boolean}={}){
 const statements:string[]=[],revisions:unknown[][]=[],inserts:unknown[][]=[],events:unknown[][]=[],saved=new Map<string,{voucher_id:string;payload_digest:string;version:number;voucher_number:string}>();
 let release=0,version=1;
 const query=async(sql:string,params:unknown[]=[])=>{
  const q=sql.replace(/\s+/g," ").trim();statements.push(q);
  if(["BEGIN","COMMIT","ROLLBACK"].includes(q))return {rows:[]};
  if(q.includes("SELECT v.id AS voucher_id,r.payload_digest"))return {rows:saved.has(String(params[2]))?[saved.get(String(params[2]))]:[]};
  if(q.includes("SELECT v.voucher_number,r.voucher_id,r.version"))return {rows:saved.has(String(params[2]))?[saved.get(String(params[2]))]:[]};
  if(q.includes("FROM financial_year WHERE id="))return {rows:[{start_on:"2026-04-01",end_on:"2027-03-31",status:opts.closed?"CLOSED":"OPEN"}]};
  if(q.includes("SELECT a.id,a.status,a.account_kind"))return {rows:[{id:debit,status:"ACTIVE",account_kind:"GENERAL",branch_id:opts.wrongBranch?branch:null,category:"EXPENSE"},{id:credit,status:"ACTIVE",account_kind:"GENERAL",branch_id:null,category:"LIABILITY"}]};
  if(q.includes("FROM hr_employee e"))return {rows:[{name:"Test employee",employeeCode:"EMP-001",department:"Finance",designation:"Accountant"}]};
  if(q.startsWith("INSERT INTO finance_voucher(")){inserts.push(params);return {rows:[{id:voucher,voucher_number:"VCH-TEST-000001"}]};}
  if(q.startsWith("SELECT id,voucher_number,version,status,created_by"))return {rows:[{id:voucher,voucher_number:"VCH-TEST-000001",version,status:"DRAFT",created_by:actorId,branch_id:null}]};
  if(q.startsWith("UPDATE finance_voucher")){version=Number(params[10]);return {rows:[]};}
  if(q.startsWith("INSERT INTO finance_voucher_draft_revision")){if(opts.writeFailure)throw Error("Simulated write failure");revisions.push(params);saved.set(String(params[10]),{voucher_id:voucher,payload_digest:String(params[11]),version:Number(params[2]),voucher_number:"VCH-TEST-000001"});return {rows:[]};}
  if(q.startsWith("INSERT INTO finance_event")){events.push(params);return {rows:[]};}
  throw Error("Unexpected mock SQL: "+q);
 };
 const client={query,release:()=>{release++;}},db={query,connect:async()=>client};
 const sessions={requireAction:async(_token:string,cap:string)=>{assert.equal(cap,"finance.vouchers.manage");if(opts.deny)throw Error("Forbidden");return {realmId:realm,accountId:actorId,displayName:"Test creator"};}};
 const identity={assertCurrent:async()=>undefined};
 const branches={requireFinanceRootScope:async()=>undefined};
 const service=new FinanceVoucherDraftService(db as unknown as Args[0],sessions as unknown as Args[1],identity as unknown as Args[2],branches as unknown as Args[3]);
 return {service,statements,revisions,inserts,events,released:()=>release};
}
test("create expense voucher through actual service, persist normalized totals and immutable metadata",async()=>{
 const h=harness(),r=await h.service.save("test",input);
 assert.deepEqual(r,{voucherRef:voucher,voucherNumber:"VCH-TEST-000001",version:1,confirmed:true,replayed:false});
 assert.equal(h.inserts.length,1);assert.equal(h.inserts[0][10],"2387");
 const rev=h.revisions[0],header=JSON.parse(String(rev[3])),lines=JSON.parse(String(rev[4]));
 assert.equal(header.details.gstNumber,"27ABCDE1234F1Z5");assert.equal(header.details.invoiceNumber,"INV-TEST");
 assert.equal(header.preparedByEmployee.employeeCode,"EMP-001");assert.equal(header.creatorName,"Test creator");
 assert.equal(lines[0].unit,"Pcs");assert.equal(lines[0].lineTotalMinor,"2002");
 assert.deepEqual(rev.slice(5,9),["2002","360","25","2387"]);
 assert.equal(h.events.length,1);assert.equal(h.statements.at(-1),"COMMIT");assert.equal(h.released(),1);
 assert.ok(!h.statements.some(s=>/INSERT INTO journal|INSERT INTO finance_voucher_posting/.test(s)));
});
test("same request replays without duplicate draft; altered request key payload rejected",async()=>{
 const h=harness();await h.service.save("test",input);const again=await h.service.save("test",input);
 assert.equal(again.replayed,true);assert.equal(h.inserts.length,1);assert.equal(h.revisions.length,1);
 await assert.rejects(h.service.save("test",{...input,purpose:"Altered purpose"}));assert.equal(h.statements.at(-1),"ROLLBACK");
 const lookup=await h.service.lookup("test",key);assert.equal(lookup.confirmed,true);assert.equal(lookup.voucherRef,voucher);assert.equal(lookup.version,1);
});
test("revision retains voucher number and increments version; stale revision rejects",async()=>{
 const h=harness();await h.service.save("test",input);
 const r=await h.service.save("test",{...input,requestKey:id(9),expectedVersion:1,purpose:"Revised purpose"},voucher);
 assert.equal(r.version,2);assert.equal(r.voucherNumber,"VCH-TEST-000001");assert.equal(h.inserts.length,1);assert.equal(h.revisions.length,2);
 await assert.rejects(h.service.save("test",{...input,requestKey:id(10),expectedVersion:1},voucher));assert.equal(h.statements.at(-1),"ROLLBACK");
});
test("reject invalid amounts, date, GST, conflicting tax, forged status and unsupported account mapping before writes",async()=>{
 for(const patch of [{postingDate:"2026-02-30"},{gstNumber:"bad"},{tax:"1"},{taxPercent:"101"},{status:"POSTED"},{creditAccountRef:debit},{voucherType:"PAYMENT"},{lines:[{description:"Materials",quantity:0,unitRate:"1"}]},{lines:[{description:"Materials",quantity:1,unitRate:"0"}]}]){
  const h=harness();await assert.rejects(h.service.save("test",{...input,...patch}));assert.equal(h.inserts.length,0);
 }
});
test("closed financial year, cross-branch accounts, denied permissions and failed revision never commit",async()=>{
 for(const opts of [{closed:true},{wrongBranch:true},{deny:true},{writeFailure:true}]){
  const h=harness(opts);await assert.rejects(h.service.save("test",input));assert.ok(!h.statements.includes("COMMIT"));if(!opts.deny)assert.equal(h.statements.at(-1),"ROLLBACK");
 }
});
