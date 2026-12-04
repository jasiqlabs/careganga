import test from "node:test";
import assert from "node:assert/strict";
import {FinanceReportsService} from "../src/modules/cg-09-finance-accounting/application/finance-reports.service";
type Args=ConstructorParameters<typeof FinanceReportsService>;
const ref=(n:number)=>"00000000-0000-4000-8000-"+String(n).padStart(12,"0");
const realm=ref(1),year=ref(2),branch=ref(3),project=ref(4);
function fixture(denied=false){
 const reads:{sql:string;params:unknown[]}[]=[],authorization:string[]=[];
 const db={query:async(sql:string,params:unknown[]=[])=>{
  reads.push({sql,params});
  if(sql.startsWith("SELECT id FROM "))return {rowCount:1,rows:[{id:params[0]}]};
  if(sql.includes("WITH grouped AS"))return {rows:[{lineCount:"51",journalCount:"26",debitMinor:"300",creditMinor:"300",todayCount:"2",monthly:[],topAccounts:[{label:"Cash",code:"CASH",amountMinor:"300"}]}]};
  if(sql.includes("LIMIT $17 OFFSET $16"))return {rows:Array.from({length:51},(_,i)=>({lineRef:ref(i+20),debitMinor:"100",creditMinor:"0"}))};
  if(sql.includes("WITH page AS"))return {rows:Array.from({length:11},(_,i)=>({journalRef:ref(i+20),postingDate:"2026-12-04",postedAt:new Date("2026-12-04T05:00:00Z"),description:"Posted test journal",incomeMinor:"100",expenseMinor:"0",debitMinor:"100",creditMinor:"100"}))};
  if(sql.includes("count(DISTINCT j.id)"))return {rows:[{total:"11"}]};
  if(sql.includes("GROUP BY date_trunc('month'"))return {rows:[{month:"2026-12",incomeMinor:"100",expenseMinor:"10",cashInMinor:"100",cashOutMinor:"10"}]};
  if(sql.includes("GROUP BY g.id,g.name"))return {rows:[{label:"Materials",amountMinor:"10"}]};
  throw Error("Unexpected query "+sql);
 }};
 const sessions={requireAction:async(_bearer:string,cap:string)=>{authorization.push(cap);if(denied)throw Error("Denied");return {realmId:realm};}};
 const branches={requireFinanceReportBranch:async(_bearer:string,b:string|null)=>{assert.equal(b,branch);}};
 const svc=new FinanceReportsService(db as unknown as Args[0],sessions as unknown as Args[1],{} as Args[2],{} as Args[3],{} as Args[4],branches as unknown as Args[5],{} as Args[6],{} as Args[7]);
 return {svc,reads,authorization};
}
test("journal register uses posted scoped records, verified payment provenance, pagination and correct count",async()=>{
 const h=fixture(),out=await h.svc.dashboardTransactions("test",{yearRef:year,branchRef:branch,projectRef:project,paymentMode:"BANK_STATEMENT",from:"2026-12-01",to:"2026-12-31",pageSize:"10"});
 assert.equal(out.transactions.length,10);assert.equal(out.total,"11");assert.equal(out.nextOffset,10);
 const row=h.reads.find(x=>x.sql.includes("WITH page AS"))!;
 assert.deepEqual(row.params,[realm,year,branch,"2026-12-01","2026-12-31",project,"BANK_STATEMENT",null,11,0]);
 for(const part of ["j.status='POSTED'","GROUP BY j.id","pv.status='VERIFIED'","COALESCE(j.reversal_of_id,j.id)"])assert.ok(row.sql.includes(part));
 assert.ok(h.authorization.every(x=>x==="finance.reports.view"));
});
test("reject unsupported page size, date order, mode, account filter and denied role",async()=>{
 for(const extra of [{pageSize:"500"},{from:"2026-12-31",to:"2026-12-01"},{paymentMode:"MADE_UP"},{accountRef:ref(8)}]){
  const h=fixture();await assert.rejects(h.svc.dashboardTransactions("test",{branchRef:branch,...extra}));assert.equal(h.reads.length,0);
 }
 const h=fixture(true);await assert.rejects(h.svc.dashboardTransactions("test",{branchRef:branch}));assert.equal(h.reads.length,0);
});
test("expense group and monthly trends share authorized date and project/payment filters",async()=>{
 const h=fixture(),out=await h.svc.dashboardTrends("test",year,branch,"2026-12-01","2026-12-31",project,"CASH_RECEIPT");
 assert.equal(out.months[0].incomeMinor,"100");assert.deepEqual(out.expenseGroups,[{label:"Materials",amountMinor:"10"}]);
 const aggregate=h.reads.filter(x=>x.sql.includes("FROM journal j"));
 assert.equal(aggregate.length,2);
 for(const q of aggregate){assert.deepEqual(q.params,[realm,year,branch,"2026-12-01","2026-12-31",project,"CASH_RECEIPT"]);assert.ok(q.sql.includes("pv.status='VERIFIED'"));}
});

test("ledger group and exact decimal amount range are bound to both page and scoped aggregate",async()=>{
 const h=fixture(),group=ref(9);
 const out=await h.svc.ledger("test",{branchRef:branch,groupRef:group,min:"10.01",max:"20.99",offset:"0"});
 assert.equal(out.lines.length,50);assert.equal(out.nextOffset,50);assert.equal(out.totals?.lineCount,"51");
 const page=h.reads.find(x=>x.sql.includes("LIMIT $17 OFFSET $16"))!,totals=h.reads.find(x=>x.sql.includes("WITH grouped AS"))!;
 assert.deepEqual(page.params.slice(12),[group,"1001","2099",0,51]);
 assert.deepEqual(totals.params.slice(12),[group,"1001","2099"]);
 for(const q of [page,totals]){assert.ok(q.sql.includes("g.id=$13"));assert.ok(q.sql.includes("GREATEST(l.debit_minor,l.credit_minor)>=$14::bigint"));assert.ok(q.sql.includes("GREATEST(l.debit_minor,l.credit_minor)<=$15::bigint"));}
 assert.equal(out.totals?.topAccounts[0]?.label,"Cash");
});
test("ledger rejects malformed or reversed amount range before database reads",async()=>{
 for(const extra of [{min:"-1"},{min:"0.001"},{min:"20",max:"10"},{groupRef:"bad"},{max:"1000000000000"}]){
  const h=fixture();await assert.rejects(h.svc.ledger("test",{branchRef:branch,...extra}));assert.equal(h.reads.length,0);
 }
});
