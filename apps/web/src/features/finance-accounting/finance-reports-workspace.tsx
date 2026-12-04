"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {AdminDataTable,AdminTablePagination,AdminStatus} from "../../shared/admin-data-table";
import {FinanceManualJournalWorkspace} from "./finance-manual-journal-workspace";
import {FinanceDashboardTransactions} from "./finance-dashboard-transactions";
import {dashboardMonths,isMinor} from "../../../../../packages/api-contracts/src/finance-dashboard-preview";
type OwnerPanel={title:string;fields:{label:string;value:string}[];failed?:boolean;note?:string};
const metric=(raw:unknown,key:string)=>{if(!raw||typeof raw!=="object"||!("cards" in raw)||!raw.cards||typeof raw.cards!=="object")throw Error("Source unavailable");const value=(raw.cards as Record<string,unknown>)[key];if(typeof value==="number"&&Number.isSafeInteger(value)&&value>=0)return String(value);if(typeof value==="string"&&/^-?\d+$/.test(value))return value;throw Error("Source unavailable");};
import {payrollDashboardPanel} from "../../../../../packages/api-contracts/src/finance-payroll-preview";
type Trend={month:string;incomeMinor:string;expenseMinor:string;cashInMinor:string;cashOutMinor:string};
function readTrends(raw:unknown):Trend[]{
 if(!raw||typeof raw!=="object"||!("months" in raw)||!Array.isArray(raw.months)||
  !raw.months.every((m:unknown)=>{if(!m||typeof m!=="object")return false;const r=m as Record<string,unknown>;return typeof r.month==="string"&&/^\d{4}-\d{2}$/.test(r.month)&&["incomeMinor","expenseMinor","cashInMinor","cashOutMinor"].every(k=>typeof r[k]==="string"&&/^-?\d+$/.test(r[k] as string));}))throw Error("Posted trends unavailable.");
 return raw.months as Trend[];
}
type Year={ref:string;name:string;startOn?:string;endOn?:string;status?:string};
type Account={ref:string;name:string;code:string;kind:string};
type LedgerMonthly={month:string;debitMinor:string;creditMinor:string};
type LedgerTotals={lineCount:string;journalCount:string;debitMinor:string;creditMinor:string;todayCount:string;monthly?:LedgerMonthly[];topAccounts?:{label:string;code:string;amountMinor:string}[]};
type Ledger={journalRef?:string;lineRef?:string;accountName:string;accountCode:string;category:string;postingDate:string;
 description:string;postingKind:string;debitMinor:string;creditMinor:string};
type Trial={accountName:string;code:string;category:string;netDebitMinor:string;netCreditMinor:string};
type Book={postingDate:string;account:string;kind:string;debitMinor:string;creditMinor:string;
 description:string;postingKind:string};
type Receivable={invoiceNumber:string;invoiceDate:string;dueDate:string;
 counterpartyName:string;status:string;totalMinor:string;verifiedMinor:string;
 outstandingMinor:string};
type Bank={accountRef:string;name:string;code:string};
type Branch={branchRef:string;name:string;code:string;version:number};
type BankLine={journalRef:string;financialYearRef:string;postingDate:string;description:string;amountMinor:string};
type Match={reconciliationRef:string;accountName:string;statementDate:string;
 bankItemReference:string;statementAmountMinor:string;varianceMinor:string;status:string;canUpload:boolean};
type StatementFile={fileRef:string;fileVersion:number;mime:string;sizeBytes:string};
type UploadResult={status:string;uploadRef:string;uploadUrl?:string;uploadHeaders?:Record<string,string>;
 cleanVerified?:boolean;fileRef?:string|null;fileVersion?:number|null};
type View="summary"|"general-ledger"|"trial-balance"|"day-book"|"cash-book"|"bank-book"|"receivables"|"reconciliation";
const format=(n:string)=>{try{const v=BigInt(n),sign=v<0n?"-":"",a=v<0n?-v:v;
 return sign+"₹"+(a/100n).toLocaleString("en-IN")+"."+
  (a%100n).toString().padStart(2,"0");}catch{return "Unavailable";}};
async function message(r:Response){
 const v:unknown=await r.json().catch(()=>null);
 if(v&&typeof v==="object"&&!Array.isArray(v)&&"message" in v&&
   typeof v.message==="string"&&v.message.length<=300)return v.message;
 return r.status===403?"Your role cannot read this financial source.":
  r.status===409?"The original statement or journal entry changed. Refresh.":
  "The current financial report could not be confirmed. Refresh its source.";
}
function csvCell(s:string){
 const clean=s.replace(/[\r\n]/g," ").replace(/"/g,'""');
 return '"'+(/^\s*[=+\-@]/.test(clean)?"'"+clean:clean)+'"';
}
export function FinanceReportsWorkspace({canReconcile,canVerify,canUploadStatement,quickActions=[],canOpenJournal=false,showPayroll=false,showSalarySetup=false,showClaimApprovals=false,initialView="summary",entryTitle="Financial Statements & Ledger",incomeOnly=false}:{
 canReconcile:boolean;canVerify:boolean;canUploadStatement:boolean;quickActions?:{label:string;href:string}[];canOpenJournal?:boolean;showPayroll?:boolean;showSalarySetup?:boolean;showClaimApprovals?:boolean;initialView?:"summary"|"general-ledger";entryTitle?:string;incomeOnly?:boolean}){
 const [view,setView]=useState<View>(initialView);
 const [ledgerCategory,setLedgerCategory]=useState(incomeOnly?"INCOME":"");
 const showVoucher=quickActions.some(x=>x.href==="/admin/finance/vouchers"),showInvoice=quickActions.some(x=>x.href==="/admin/finance/invoices"),showBudget=quickActions.some(x=>x.href==="/admin/finance/budgets");
 const [years,setYears]=useState<Year[]>([]);
 const [accounts,setAccounts]=useState<Account[]>([]);
 const [branches,setBranches]=useState<Branch[]>([]);
 const [projects,setProjects]=useState<{ref:string;label:string;branchRef:string|null}[]>([]),[projectRef,setProjectRef]=useState(""),[paymentMode,setPaymentMode]=useState("");
 const [allBranches,setAllBranches]=useState(false);
 const [optionsReady,setOptionsReady]=useState(false);
 const reportGeneration=useRef(0);
 const [branch,setBranch]=useState("");
 const [year,setYear]=useState("");
 const [account,setAccount]=useState("");
 const [from,setFrom]=useState("");
 const [to,setTo]=useState("");
 const [offset,setOffset]=useState(0);
 const [next,setNext]=useState<number|null>(null);
 const [ledgerTotals,setLedgerTotals]=useState<LedgerTotals|null>(null);
 const [ledgerSearch,setLedgerSearch]=useState("");
 const [ledgerGroups,setLedgerGroups]=useState<{ref:string;name:string;code:string;category:string}[]>([]);
 const [ledgerGroup,setLedgerGroup]=useState(""),[ledgerMin,setLedgerMin]=useState(""),[ledgerMax,setLedgerMax]=useState("");
 const [ledgerDraft,setLedgerDraft]=useState({q:"",side:"",category:incomeOnly?"INCOME":"",year:"",branch:"",project:"",mode:"",account:"",from:"",to:"",group:"",min:"",max:""});
 const [ledgerSide,setLedgerSide]=useState("");
 const [rows,setRows]=useState<Ledger[]|Trial[]|Book[]|Receivable[]>([]);
 const [summary,setSummary]=useState<Record<string,string>|null>(null);
 const [trends,setTrends]=useState<Trend[]|null>(null);
 const [trendIssue,setTrendIssue]=useState(false);
 const [ownerPanels,setOwnerPanels]=useState<OwnerPanel[]>([]);
 const showAudit=quickActions.some(a=>a.href==="/admin/audit");
 const [audit,setAudit]=useState<{events:{eventRef:string;actionLabel:string;actorDisplay:string;occurredAt:string}[];coverage:string}|null>(null);
 const [auditIssue,setAuditIssue]=useState(false);
 useEffect(()=>{if(view!=="summary"||!showAudit)return;let live=true;const ctrl=new AbortController();setAudit(null);setAuditIssue(false);void fetch("/api/platform/audit?source=CG-21&category=PAYROLL&limit=5",{cache:"no-store",signal:ctrl.signal}).then(async r=>{if(!r.ok)throw Error("Audit unavailable");const d=await r.json();if(!Array.isArray(d.events)||!["COMPLETE","PARTIAL"].includes(d.coverage)||!d.events.every((e:unknown)=>!!e&&typeof e==="object"&&"eventRef" in e&&typeof e.eventRef==="string"&&"actionLabel" in e&&typeof e.actionLabel==="string"&&"actorDisplay" in e&&typeof e.actorDisplay==="string"&&"occurredAt" in e&&typeof e.occurredAt==="string"))throw Error("Audit unavailable");if(live)setAudit({events:d.events,coverage:d.coverage});}).catch(()=>{if(live)setAuditIssue(true);});return()=>{live=false;ctrl.abort();};},[view,showAudit]);
 const [ledgerDetail,setLedgerDetail]=useState<Ledger|null>(null);
 const [expenseBreakdown,setExpenseBreakdown]=useState<{label:string;amountMinor:string}[]|null>(null);
 const [budgetProjects,setBudgetProjects]=useState<{label:string;ceilingMinor:string;utilizedMinor:string}[]|null>(null);
 const [transactionRevision,setTransactionRevision]=useState(0);
 const [filterOpen,setFilterOpen]=useState(true);
 const [filterDraft,setFilterDraft]=useState({from:"",to:"",branch:"",projectRef:"",paymentMode:""});
 const [incomeInterval,setIncomeInterval]=useState("monthly"),[cashInterval,setCashInterval]=useState("monthly");
 const [trialTotal,setTrialTotal]=useState<{debit:string;credit:string;balanced:boolean}|null>(null);
 const [banks,setBanks]=useState<Bank[]>([]);
 const [bank,setBank]=useState("");
 const [bankLines,setBankLines]=useState<BankLine[]>([]);
 const [matches,setMatches]=useState<Match[]>([]);
 const [selectedBankLine,setSelectedBankLine]=useState("");
 const [statementDate,setStatementDate]=useState("");
 const [statementAmount,setStatementAmount]=useState("");
 const [statementReference,setStatementReference]=useState("");
 const [reviewMatch,setReviewMatch]=useState("");
 const [password,setPassword]=useState("");
 const [statementFiles,setStatementFiles]=useState<StatementFile[]>([]);
 const [statementFileRef,setStatementFileRef]=useState("");
 const [inspectedStatement,setInspectedStatement]=useState(false);
 const [uploadMatch,setUploadMatch]=useState("");
 const [chosenFile,setChosenFile]=useState<File|null>(null);
 const [uploadKey,setUploadKey]=useState("");
 const [uploadRef,setUploadRef]=useState("");
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [pending,setPending]=useState<{url:string;key:string;body:Record<string,unknown>}|null>(null);
 useEffect(()=>{
  let live=true;void(async()=>{
   try{
    const r=await fetch("/api/finance/reports/options",{cache:"no-store"});
    if(!r.ok)throw Error(await message(r));
    const data=await r.json() as {years?:Year[];accounts?:Account[];branches?:Branch[];projects?:{ref:string;label:string;branchRef:string|null}[];groups?:{ref:string;name:string;code:string;category:string}[];allBranches?:boolean};
    if(!Array.isArray(data.years)||!Array.isArray(data.accounts)||!Array.isArray(data.branches))
     throw Error("Current report options unavailable.");
    if(live){setYears(data.years);setAccounts(data.accounts);setBranches(data.branches);setProjects(data.projects??[]);setLedgerGroups(data.groups??[]);
      setAllBranches(data.allBranches===true);const today=new Date(Date.now()+19800000).toISOString().slice(0,10);const matches=data.years.filter(y=>y.startOn&&y.endOn&&y.startOn<=today&&today<=y.endOn);if(initialView==="summary"&&matches.length===1){const y=matches[0];setYear(y.ref);setFrom(y.startOn??"");setTo(y.endOn??"");setFilterDraft(old=>({...old,from:y.startOn??"",to:y.endOn??""}));}setOptionsReady(true);
      if(data.allBranches!==true){const first=data.branches![0]?.branchRef??"";setBranch(first);setFilterDraft(old=>({...old,branch:first}));setLedgerDraft(old=>({...old,branch:first}));}
     }
   }catch(e){if(live)setError(e instanceof Error?e.message:"Financial period options unavailable.");}
  })();return()=>{live=false;};
 },[]);
 const load=useCallback(async()=>{
  if(!optionsReady)return;
  const generation=++reportGeneration.current;
  const current=()=>generation===reportGeneration.current;
  setBusy(true);setError("");setLedgerTotals(null);setTrialTotal(null);setSummary(null);setTrends(null);setTrendIssue(false);setOwnerPanels([]);setExpenseBreakdown(null);setBudgetProjects(null);setLedgerDetail(null);setRows([]);setNext(null);setMatches([]);setBanks([]);
  try{
   if(view!=="reconciliation"&&!allBranches&&!branch)throw Error("No permitted branch is available for this report.");
   if(view==="reconciliation"){
    const [a,b]=await Promise.all([
     fetch("/api/finance/reports/reconciliation/banks",{cache:"no-store"}),
     fetch("/api/finance/reports/reconciliation/matches?offset="+offset,{cache:"no-store"})]);
    if(!a.ok||!b.ok)throw Error(await message(!a.ok?a:b));
    const options=await a.json() as {banks?:Bank[]};
    const status=await b.json() as {items?:Match[];nextOffset?:number|null};
    if(!Array.isArray(options.banks)||!Array.isArray(status.items))
     throw Error("Bank reconciliation register unavailable.");
    if(!current())return;
    setBanks(options.banks);setMatches(status.items);setNext(status.nextOffset??null);
   }else if(view==="summary"){
    const q=new URLSearchParams();
    if(year)q.set("yearRef",year);
    if(branch)q.set("branchRef",branch);
    if(from)q.set("from",from);if(to)q.set("to",to);if(projectRef)q.set("projectRef",projectRef);if(paymentMode)q.set("paymentMode",paymentMode);
    // Independent, authorized read requests: start the primary summary, trends and
    // recent ledger together. Secondary owner panels never delay the first render.
    const summaryTask=(async()=>{
     const res=await fetch("/api/finance/reports/summary?"+q,{cache:"no-store"});
     if(!res.ok)throw Error(await message(res));
     const data=await res.json() as Record<string,string>;
     if(!data||typeof data.incomeMinor!=="string")throw Error("Posted GL summary unavailable.");
     if(current()){setSummary(data);setRows([]);setNext(null);}
    })();
    const ownerTasks:{title:string;path:string;fields:[string,string,boolean][]}[]=[];
    if(showVoucher)ownerTasks.push({title:"Voucher approvals",path:"/api/finance/vouchers/dashboard",fields:[["Pending review","pending",false],["Payment requested","paymentRequested",false],["Due payments","duePaymentMinor",true]]});
    if(showInvoice)ownerTasks.push({title:"Invoice approvals",path:"/api/finance/invoices/dashboard",fields:[["Pending review","pending",false],["Partially paid","partiallyPaid",false]]});
    const budgetQuery=new URLSearchParams();if(year)budgetQuery.set("yearRef",year);if(branch)budgetQuery.set("branchRef",branch);if(projectRef)budgetQuery.set("projectRef",projectRef);
    if(showClaimApprovals)ownerTasks.push({title:"Expense approvals",path:"/api/finance/claims/dashboard",fields:[["Pending review","pending",false]]});
    if(showBudget)ownerTasks.push({title:"Project & Budget Utilization",path:"/api/finance/budgets/dashboard?"+budgetQuery,fields:[["Approved ceiling","totalCeilingMinor",true],["Utilized","utilizedMinor",true],["Outstanding commitments","committedOutstandingMinor",true],["Pending review","submitted",false]]});
    const ownerReads:Promise<OwnerPanel>[] = ownerTasks.map(async (t):Promise<OwnerPanel>=>{
     try{const r=await fetch(t.path,{cache:"no-store"});if(!r.ok)throw Error("Unavailable");
      const raw:unknown=await r.json();if(t.title==="Project & Budget Utilization"&&current()&&raw&&typeof raw==="object"&&"topProjects" in raw&&Array.isArray(raw.topProjects)){setBudgetProjects(raw.topProjects.filter((x:unknown)=>!!x&&typeof x==="object"&&"label" in x&&typeof x.label==="string"&&"ceilingMinor" in x&&isMinor(x.ceilingMinor)&&"utilizedMinor" in x&&isMinor(x.utilizedMinor)));}return {title:t.title,fields:t.fields.map(([label,key,money])=>({label,value:money?format(metric(raw,key)):metric(raw,key)}))};
     }catch{return {title:t.title,fields:[],failed:true};}
    });
    if(showPayroll)ownerReads.push((async():Promise<OwnerPanel>=>{
     try{const r=await fetch("/api/payroll/runs/dashboard?"+new URLSearchParams(branch?{branchRef:branch}:{}),{cache:"no-store"});
      if(!r.ok)throw Error("Unavailable");return payrollDashboardPanel(await r.json(),format);
     }catch{return {title:"Payroll summary",fields:[],failed:true};}
    })());
    if(showSalarySetup)ownerReads.push((async():Promise<OwnerPanel>=>{try{const r=await fetch("/api/payroll/employee-options?"+new URLSearchParams(branch?{branchRef:branch}:{}),{cache:"no-store"});if(!r.ok)throw Error("Unavailable");const d=await r.json(),s=d.summary;if(!s||![s.total,s.active,s.configured].every((n:unknown)=>typeof n==="number"&&Number.isSafeInteger(n)&&n>=0)||!isMinor(s.gross))throw Error("Unavailable");return {title:"Salary Structure Overview",fields:[{label:"Total Employees",value:String(s.total)},{label:"Active Employees",value:String(s.active)},{label:"With Salary Structure",value:String(s.configured)},{label:"Monthly payroll budget",value:format(s.gross)}]};}catch{return {title:"Salary Structure Overview",fields:[],failed:true};}})());
    const owners=Promise.all(ownerReads).then(p=>{if(current())setOwnerPanels(p);});
    await Promise.all([
     summaryTask,
     (async()=>{try{const tr=await fetch("/api/finance/reports/dashboard-trends?"+q,{cache:"no-store"});if(!tr.ok)throw Error("Unavailable");const raw=await tr.json();const months=readTrends(raw);if(current()){setTrends(months);if(Array.isArray(raw.expenseGroups))setExpenseBreakdown(raw.expenseGroups.filter((x:unknown)=>!!x&&typeof x==="object"&&"label" in x&&typeof x.label==="string"&&"amountMinor" in x&&isMinor(x.amountMinor)));}}catch{if(current())setTrendIssue(true);}})(),
     owners
    ]);
   }else{
    if(view==="trial-balance"&&!year){
     setRows([]);setNext(null);setError("Select a financial year to calculate the trial balance.");return;
    }
    const q=new URLSearchParams();
    if(year)q.set("yearRef",year);
    if(branch)q.set("branchRef",branch);
    if(account&&["general-ledger","bank-book","cash-book","day-book","receivables"].includes(view))q.set("accountRef",account);
    if(from&&view!=="trial-balance")q.set("from",from);
    if(to&&view!=="trial-balance")q.set("to",to);
   if(view==="general-ledger"){if(ledgerSearch.trim())q.set("q",ledgerSearch.trim());if(ledgerSide)q.set("side",ledgerSide);if(ledgerCategory)q.set("category",ledgerCategory);if(ledgerGroup)q.set("groupRef",ledgerGroup);if(ledgerMin)q.set("min",ledgerMin);if(ledgerMax)q.set("max",ledgerMax);}
   if(view==="general-ledger"){if(projectRef)q.set("projectRef",projectRef);if(paymentMode)q.set("paymentMode",paymentMode);}
    if(view!=="trial-balance")q.set("offset",String(offset));
    const res=await fetch("/api/finance/reports/"+view+"?"+q,{cache:"no-store"});
    if(!res.ok)throw Error(await message(res));
    const data=await res.json() as {lines?:Ledger[]|Book[];accounts?:Trial[];
     items?:Receivable[];nextOffset?:number|null;totalDebitMinor?:string;
     totalCreditMinor?:string;balanced?:boolean;totals?:LedgerTotals|null};
    const records=data.lines??data.accounts??data.items;
    if(!Array.isArray(records))throw Error("Cannot verify posted ledger lines.");
    if(!current())return;
    setRows(records);setNext(data.nextOffset??null);
    if(view==="general-ledger")setLedgerTotals(data.totals??null);
    if(view==="trial-balance"){
     if(typeof data.totalDebitMinor!=="string"||typeof data.totalCreditMinor!=="string"||typeof data.balanced!=="boolean")throw Error("Trial balance totals unavailable.");
     setTrialTotal({debit:data.totalDebitMinor,credit:data.totalCreditMinor,balanced:data.balanced});
    }
   }
  }catch(e){if(current()){setError(e instanceof Error?e.message:"Original posted report unavailable.");
   setRows([]);setSummary(null);setTrialTotal(null);setNext(null);}}
  finally{if(current())setBusy(false);}
 },[view,year,branch,account,from,to,ledgerSearch,ledgerSide,ledgerCategory,ledgerGroup,ledgerMin,ledgerMax,projectRef,paymentMode,offset,optionsReady,allBranches,showVoucher,showInvoice,showBudget,showPayroll,showClaimApprovals,showSalarySetup]);
 useEffect(()=>{const timer=setTimeout(()=>void load(),view==="general-ledger"?220:0);return()=>{clearTimeout(timer);reportGeneration.current++;};},[load,view]);
 useEffect(()=>{
  let live=true;setStatementFiles([]);setStatementFileRef("");setInspectedStatement(false);
  if(!reviewMatch||!canVerify)return;
  void(async()=>{try{
   const result=await fetch("/api/finance-bank-statements/matches/"+reviewMatch+"/files",{cache:"no-store"});
   if(!result.ok)throw Error(await message(result));
   const data=await result.json() as {files?:StatementFile[]};
   if(!Array.isArray(data.files))throw Error("No confirmed private statement files.");
   if(live)setStatementFiles(data.files);
  }catch(e){if(live)setError(e instanceof Error?e.message:"Bank proof is unavailable.");}
  })();
  return()=>{live=false;};
 },[reviewMatch,canVerify]);
 useEffect(()=>{
  let current=true;if(view!=="reconciliation"||!bank){setBankLines([]);return;}
  void(async()=>{
   try{
    const r=await fetch("/api/finance/reports/reconciliation/banks/"+bank+"/entries",{cache:"no-store"});
    if(!r.ok)throw Error(await message(r));
    const data=await r.json() as {lines?:BankLine[]};
    if(current)setBankLines(data.lines??[]);
   }catch(e){if(current)setError(e instanceof Error?e.message:"Posted bank entries unavailable.");}
  })();return()=>{current=false;};
 },[bank,view]);
 async function action(path:string,raw:Record<string,unknown>){
  if(busy||pending)return;
  const key=crypto.randomUUID(),body={...raw,requestKey:key};
  setPending({url:path,key,body});setBusy(true);setError("");setNotice("");
  try{
   const res=await fetch("/api/finance/reports/"+path,{method:"POST",
    headers:{"Content-Type":"application/json"},body:JSON.stringify(body)});
   if(!res.ok)throw Error(await message(res));
   const state=await res.json() as {confirmed?:boolean;status?:string};
   if(!state.confirmed)throw Error("Original bank match cannot be confirmed.");
   setPending(null);setPassword("");setReviewMatch("");setInspectedStatement(false);
   setNotice("Bank statement match: "+state.status+
    ". This is not a provider payment confirmation.");void load();
  }catch(e){setError(e instanceof Error?e.message:"Original bank reconciliation is unconfirmed.");}
  finally{setBusy(false);}
 }
 async function checkUploadedStatement(){
  if(!uploadRef||busy)return;
  setBusy(true);setError("");setNotice("");
  try{
   const res=await fetch("/api/finance-bank-statements/intents/"+uploadRef,{cache:"no-store"});
   if(!res.ok)throw Error(await message(res));
   const data=await res.json() as UploadResult;
   setNotice(data.cleanVerified?"The original scanned bank statement is confirmed.":
    "Statement not verified yet: "+String(data.status).replaceAll("_"," ")+".");
  }catch(e){setError(e instanceof Error?e.message:"Original statement status unavailable.");}
  finally{setBusy(false);}
 }
 async function uploadStatement(){
  if(!uploadMatch||!chosenFile||busy)return;
  if(chosenFile.size<1||chosenFile.size>10485760||
   !["application/pdf","image/jpeg","image/png","image/webp"].includes(chosenFile.type)){
   setError("Choose a PDF, JPG, PNG or WebP bank statement under 10 MB.");return;
  }
  const key=uploadKey||crypto.randomUUID();setUploadKey(key);
  setBusy(true);setError("");setNotice("");
  try{
   const buffer=await chosenFile.arrayBuffer();
   const digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",buffer)))
    .map(x=>x.toString(16).padStart(2,"0")).join("");
   const init=await fetch("/api/finance-bank-statements/intents",{method:"POST",
    headers:{"Content-Type":"application/json"},body:JSON.stringify({
     reconciliationRef:uploadMatch,requestKey:key,mime:chosenFile.type,
     sizeBytes:chosenFile.size,sha256:digest})});
   if(!init.ok)throw Error(await message(init));
   const started=await init.json() as UploadResult;
   if(!started.uploadRef)throw Error("The original upload request is unconfirmed.");
   setUploadRef(started.uploadRef);
   if(started.status==="UPLOAD_READY"&&started.uploadUrl&&started.uploadHeaders&&
     started.uploadUrl.startsWith("https://")&&started.uploadHeaders["Content-Type"]===chosenFile.type){
    const sent=await fetch(started.uploadUrl,{method:"PUT",body:chosenFile,
     headers:started.uploadHeaders});
    // An immutable object already written during a lost response may return
    // precondition failure; only provider byte/checksum verification can accept it.
    if(!sent.ok&&sent.status!==412)throw Error("Bank statement upload unconfirmed. Check original request.");
   }else if(started.status!=="VALIDATED")throw Error(
    "Secure statement storage is not ready. Check original request.");
   const confirm=await fetch("/api/finance-bank-statements/intents/"+
    started.uploadRef+"/confirm",{method:"POST",headers:{"Content-Type":"application/json"},
    body:"{}"});
   if(!confirm.ok)throw Error(await message(confirm));
   const result=await confirm.json() as UploadResult;
   if(!result.cleanVerified||!result.fileRef||!result.fileVersion)
    throw Error("The private statement has not passed file and malware verification.");
   setNotice("Scanned statement uploaded. A different reviewer must inspect and approve the exact match.");
   setUploadMatch("");setChosenFile(null);setUploadRef("");setUploadKey("");
  }catch(e){setError(e instanceof Error?e.message:"Original statement upload result uncertain. Check its status.");}
  finally{setBusy(false);}
 }
 async function exportFull(){
  if(busy||!optionsReady||(!allBranches&&!branch)||view==="reconciliation")return;
  if(view==="trial-balance"&&!year){
   setError("Choose a financial year to export the trial balance.");return;
  }
  setBusy(true);setError("");setNotice("");
  try{
   const q=new URLSearchParams({view});
   if(year)q.set("yearRef",year);
   if(branch)q.set("branchRef",branch);
   if(account&&["general-ledger","bank-book","cash-book","day-book","receivables"].includes(view))
    q.set("accountRef",account);
   if(from&&view!=="trial-balance")q.set("from",from);
   if(to&&view!=="trial-balance")q.set("to",to);
   if(view==="general-ledger"){if(ledgerSearch.trim())q.set("q",ledgerSearch.trim());if(ledgerSide)q.set("side",ledgerSide);if(ledgerCategory)q.set("category",ledgerCategory);if(ledgerGroup)q.set("groupRef",ledgerGroup);if(ledgerMin)q.set("min",ledgerMin);if(ledgerMax)q.set("max",ledgerMax);}
   if(view==="summary"||view==="general-ledger"){if(projectRef)q.set("projectRef",projectRef);if(paymentMode)q.set("paymentMode",paymentMode);}
   const res=await fetch("/api/finance/reports/export/csv?"+q,{cache:"no-store"});
   if(!res.ok)throw Error(await message(res));
   if(!res.headers.get("content-type")?.startsWith("text/csv"))
    throw Error("The financial export format could not be confirmed.");
   const blob=await res.blob();
   if(blob.size<4||blob.size>1048576)throw Error("Choose a narrower date or account range.");
   const url=URL.createObjectURL(blob),a=document.createElement("a");
   a.href=url;a.download="CareGanga-"+view+"-filtered.csv";
   document.body.appendChild(a);a.click();a.remove();
   window.setTimeout(()=>URL.revokeObjectURL(url),1000);
   setNotice("All filtered report rows downloaded (up to 2,000).");
  }catch(e){setError(e instanceof Error?e.message:"Finance export could not be confirmed.");}
  finally{setBusy(false);}
 }
 function exportCurrent(){
  const cols=view==="trial-balance"?["accountName","code","category","netDebitMinor","netCreditMinor"]:
   view==="general-ledger"?["accountName","postingDate","description","debitMinor","creditMinor"]:
   view==="receivables"?["invoiceNumber","invoiceDate","dueDate","counterpartyName",
    "status","totalMinor","verifiedMinor","outstandingMinor"]:
   ["postingDate","account","description","debitMinor","creditMinor"];
  const lines=[cols.join(","),...rows.map(x=>cols.map(k=>csvCell(String(
   (x as unknown as Record<string,unknown>)[k]??""))).join(","))];
  const blob=new Blob([lines.join("\r\n")],{type:"text/csv;charset=utf-8"});
  const href=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=href;a.download="CareGanga-"+view+"-visible-page.csv";a.click();
  URL.revokeObjectURL(href);
 }
 const ledgerQuery=new URLSearchParams();if(year)ledgerQuery.set("yearRef",year);if(branch)ledgerQuery.set("branchRef",branch);if(from)ledgerQuery.set("from",from);if(to)ledgerQuery.set("to",to);if(projectRef)ledgerQuery.set("projectRef",projectRef);if(paymentMode)ledgerQuery.set("paymentMode",paymentMode);
 const panel=(title:string)=>ownerPanels.find(p=>p.title===title||p.title.startsWith(title+" ·"));
 const panelValue=(title:string,label:string)=>panel(title)?.fields.find(x=>x.label===label)?.value;
 const pendingRows=[["Voucher Approval",panelValue("Voucher approvals","Pending review")],["Invoice Approval",panelValue("Invoice approvals","Pending review")],["Salary Approval",panelValue("Payroll summary","Pending approvals")??(panel("Payroll summary")?.fields.some(f=>f.label==="Payroll runs")?"0":undefined)],["Budget Approval",panelValue("Project & Budget Utilization","Pending review")],["Expense Approval",panelValue("Expense approvals","Pending review")],["Payments to Release",panelValue("Voucher approvals","Payment requested")]] as const;
 const approvalTotal=pendingRows.slice(0,5).every(([,v])=>v!==undefined)?pendingRows.slice(0,5).reduce((n,[,v])=>n+Number(v),0):null;
 const reportView=(v:View)=>{if(v==="summary")setFilterDraft({from,to,branch,projectRef,paymentMode});if(v==="general-ledger")setLedgerDraft({q:ledgerSearch,side:ledgerSide,category:ledgerCategory,year,branch,project:projectRef,mode:paymentMode,account,from,to,group:ledgerGroup,min:ledgerMin,max:ledgerMax});setView(v);setOffset(0);};
 const applyLedger=(d:typeof ledgerDraft)=>{if(d.from&&d.to&&d.from>d.to){setError("Date From must not be after Date To.");return;}const valid=(s:string)=>!s||/^(0|[1-9][0-9]{0,11})(\\.[0-9]{1,2})?$/.test(s);if(!valid(d.min)||!valid(d.max)||d.min&&d.max&&Number(d.min)>Number(d.max)){setError("Enter a valid minimum and maximum amount.");return;}setError("");setLedgerSearch(d.q.trim());setLedgerSide(d.side);setLedgerCategory(incomeOnly?"INCOME":d.category);setLedgerGroup(d.group);setLedgerMin(d.min);setLedgerMax(d.max);setYear(d.year);setBranch(d.branch);setProjectRef(d.project);setPaymentMode(d.mode);setAccount(d.account);setFrom(d.from);setTo(d.to);setOffset(0);};
 const chooseYear=(value:string)=>{const y=years.find(x=>x.ref===value);setYear(value);setFrom(y?.startOn??"");setTo(y?.endOn??"");setFilterDraft(old=>({...old,from:y?.startOn??"",to:y?.endOn??""}));};
 const resetDashboard=()=>{const y=years.find(x=>x.ref===year);const initial={from:y?.startOn??"",to:y?.endOn??"",branch:allBranches?"":branches[0]?.branchRef??"",projectRef:"",paymentMode:""};setFilterDraft(initial);setFrom(initial.from);setTo(initial.to);setBranch(initial.branch);setProjectRef("");setPaymentMode("");};
 const applyDashboard=()=>{if(filterDraft.from&&filterDraft.to&&filterDraft.from>filterDraft.to){setError("Date From must not be after Date To.");return;}setFrom(filterDraft.from);setTo(filterDraft.to);setBranch(filterDraft.branch);setProjectRef(filterDraft.projectRef);setPaymentMode(filterDraft.paymentMode);setOffset(0);};
 const moneyField=(key:string)=>summary&&isMinor(summary[key])?format(summary[key]):"—";
 const salaryPanel=panel("Payroll summary"),structurePanel=panel("Salary Structure Overview");
 const fields=(p:OwnerPanel|undefined)=>p?.failed?<p role="alert">Source unavailable.</p>:p?p.fields.map(f=><div className="cg-fd-field-row" key={f.label}><span>{f.label}</span><strong>{f.value}</strong></div>):<p>Not available for this role or still loading.</p>;
 return <section className="cg-fin-manual cg-reference-reports" data-view={view}>
  <div className="cg-fin-toolbar"><div><h1>{incomeOnly?entryTitle:view==="summary"?"Finance Dashboard":view==="general-ledger"?"Ledger":view.replaceAll("-"," ").replace(/\b\w/g,x=>x.toUpperCase())}</h1>
   <p>{incomeOnly?"Posted income accounts, including reversing debit entries. These are ledger-recognized amounts, not necessarily cash receipts.":view==="summary"?"Dashboard › Finance & Accounts › Finance Dashboard":"Track posted income, expenses, account movements and financial statements."}</p></div>
   <div className="cg-fin-toolbar-actions">{view==="summary"&&<select aria-label="Financial year" value={year} onChange={e=>chooseYear(e.target.value)}><option value="">All financial years</option>{years.map(y=><option key={y.ref} value={y.ref}>{y.name}{y.startOn&&y.endOn?" ("+y.startOn+" – "+y.endOn+")":""}</option>)}</select>}<button type="button" disabled={busy||!optionsReady} onClick={()=>{setTransactionRevision(n=>n+1);void load();}}>Refresh</button>{view==="summary"&&summary&&<button type="button" disabled={busy} onClick={()=>void exportFull()}>Export summary (CSV)</button>}</div></div>
  {error&&<p className="cg-fin-notice" role="alert">{error}</p>}
  {notice&&<p className="cg-fin-notice" role="status">{notice}</p>}
  {pending&&<p role="alert" className="cg-fin-card">
   Previous reconciliation command unconfirmed. Do not submit another statement match until verified.</p>}
  {view==="summary"?null:incomeOnly?<nav className="cg-fin-toolbar-actions"><a href="/admin/finance/reports">Finance Dashboard</a><a href="/admin/finance/reports?view=general-ledger">Full Ledger</a></nav>:<div className="cg-fin-toolbar-actions">
   {([
    ["summary","Finance Dashboard"],["general-ledger","General Ledger"],
    ["day-book","Day Book"],["cash-book","Cash Book"],["bank-book","Bank Book"],
    ["trial-balance","Trial Balance"],["receivables","Invoice Receivables"],
    ["reconciliation","Bank Reconciliation"]
   ] as [View,string][]).map(([key,name])=><button type="button" key={key}
    aria-current={key===view?"page":undefined} disabled={busy||!!pending||!!uploadRef} onClick={()=>reportView(key)}>
    {name}</button>)}
  </div>}
  {view==="summary"&&<div className="cg-fin-voucher-tiles cg-fd-metrics">{[["Total cash / bank movement",moneyField("cashBankMinor"),"Posted net movement"],["Total Income (Period)",moneyField("incomeMinor"),"Recognized income"],["Total Expense (Period)",moneyField("expenseMinor"),"Recognized expense"],["Net Surplus (Period)",moneyField("surplusMinor"),"Income less expense"],["Pending Approvals",approvalTotal===null?"—":String(approvalTotal),"Permitted owner queues"],["Due Payments",panelValue("Voucher approvals","Due payments")??"—","Approved unpaid payment vouchers"],["Cash in Hand (Net)",moneyField("cashMinor"),"Posted cash movement"]].map(([name,amt,note],i)=><article className="cg-fin-voucher-tile cg-reference-fin-metric" key={name}><span aria-hidden="true" className={"cg-fin-metric-icon cg-fd-icon-"+i}>{["₹","↗","↘","%","◷","▣","₹"][i]}</span><div><p>{name}</p><strong>{amt}</strong><small>{note}</small></div></article>)}</div>}
  {view==="summary"&&<section className="cg-fd-filter"><div className="cg-fd-card-heading"><h3>Advanced Search &amp; Filters</h3><button type="button" onClick={()=>setFilterOpen(v=>!v)} aria-expanded={filterOpen}>{filterOpen?"Hide Filters":"Show Filters"}</button></div>{filterOpen&&<><div className="cg-fd-filter-fields"><label className="cg-fin-field">Date From<input type="date" value={filterDraft.from} onChange={e=>setFilterDraft(d=>({...d,from:e.target.value}))}/></label><label className="cg-fin-field">Date To<input type="date" value={filterDraft.to} onChange={e=>setFilterDraft(d=>({...d,to:e.target.value}))}/></label><label className="cg-fin-field">Branch / Location<select value={filterDraft.branch} onChange={e=>setFilterDraft(d=>({...d,branch:e.target.value,projectRef:""}))}>{allBranches&&<option value="">All branches</option>}{branches.map(b=><option key={b.branchRef} value={b.branchRef}>{b.name}</option>)}</select></label><label className="cg-fin-field">Project / Program<select value={filterDraft.projectRef} onChange={e=>setFilterDraft(d=>({...d,projectRef:e.target.value}))}><option value="">All projects</option>{projects.filter(p=>!filterDraft.branch||p.branchRef===filterDraft.branch).filter((p,i,a)=>a.findIndex(x=>x.ref===p.ref)===i).map(p=><option key={p.ref} value={p.ref}>{p.label}</option>)}</select></label><label className="cg-fin-field">Verified Payment Mode<select value={filterDraft.paymentMode} onChange={e=>setFilterDraft(d=>({...d,paymentMode:e.target.value}))}><option value="">All modes</option><option value="BANK_STATEMENT">Verified bank</option><option value="CASH_RECEIPT">Verified cash</option></select></label></div><div className="cg-fin-toolbar-actions"><button type="button" onClick={resetDashboard}>Reset</button><button type="button" className="primary" disabled={!optionsReady} onClick={applyDashboard}>Apply Filters</button></div>{(projectRef||paymentMode)&&<small>Project and payment mode filters apply to posted voucher provenance only.</small>}</>}</section>}
  {view==="general-ledger"&&ledgerTotals&&<div className="cg-fin-voucher-tiles cg-ledger-metrics">{[["Posted lines",ledgerTotals.lineCount],["Journals",ledgerTotals.journalCount],["Total debit",format(ledgerTotals.debitMinor)],["Total credit",format(ledgerTotals.creditMinor)],[incomeOnly?"Net recognized income":"Net debit movement",format((incomeOnly?BigInt(ledgerTotals.creditMinor)-BigInt(ledgerTotals.debitMinor):BigInt(ledgerTotals.debitMinor)-BigInt(ledgerTotals.creditMinor)).toString())],["Today (IST)",ledgerTotals.todayCount]].map(([label,value])=><article className="cg-fin-voucher-tile cg-reference-fin-metric" key={label}><span className="cg-fin-metric-icon" aria-hidden="true">{label.includes("debit")?"↗":label.includes("credit")?"↘":"▤"}</span><div><p>{label}</p><strong>{value}</strong></div></article>)}</div>}
  {view==="general-ledger"&&<form className="cg-fin-filters cg-reference-report-filters" onSubmit={e=>{e.preventDefault();applyLedger(ledgerDraft);}}><h3>Advanced Search &amp; Filters</h3>
   <label className="cg-fin-field">Search Keyword<input value={ledgerDraft.q} maxLength={80} placeholder="Account or particulars" onChange={e=>setLedgerDraft(d=>({...d,q:e.target.value}))}/></label>
   <label className="cg-fin-field">Date From<input type="date" value={ledgerDraft.from} onChange={e=>setLedgerDraft(d=>({...d,from:e.target.value}))}/></label><label className="cg-fin-field">Date To<input type="date" value={ledgerDraft.to} onChange={e=>setLedgerDraft(d=>({...d,to:e.target.value}))}/></label>
   <label className="cg-fin-field">Account Head<select value={ledgerDraft.account} onChange={e=>setLedgerDraft(d=>({...d,account:e.target.value}))}><option value="">All accounts</option>{accounts.map(a=><option key={a.ref} value={a.ref}>{a.code} · {a.name}</option>)}</select></label>
   <label className="cg-fin-field">Ledger Group<select value={ledgerDraft.group} onChange={e=>setLedgerDraft(d=>({...d,group:e.target.value}))}><option value="">All groups</option>{ledgerGroups.filter(g=>!ledgerDraft.category||g.category===ledgerDraft.category).map(g=><option key={g.ref} value={g.ref}>{g.name}</option>)}</select></label>
   <label className="cg-fin-field">Debit / Credit<select value={ledgerDraft.side} onChange={e=>setLedgerDraft(d=>({...d,side:e.target.value}))}><option value="">All entries</option><option value="DEBIT">Debit</option><option value="CREDIT">Credit</option></select></label>
   <label className="cg-fin-field">Verified Payment Mode<select value={ledgerDraft.mode} onChange={e=>setLedgerDraft(d=>({...d,mode:e.target.value}))}><option value="">All modes</option><option value="BANK_STATEMENT">Verified bank</option><option value="CASH_RECEIPT">Verified cash</option></select></label>
   <label className="cg-fin-field">Project / Program<select value={ledgerDraft.project} onChange={e=>setLedgerDraft(d=>({...d,project:e.target.value}))}><option value="">All projects</option>{projects.filter(p=>!ledgerDraft.branch||p.branchRef===ledgerDraft.branch).filter((p,i,a)=>a.findIndex(x=>x.ref===p.ref)===i).map(p=><option key={p.ref} value={p.ref}>{p.label}</option>)}</select></label>
   <label className="cg-fin-field">Branch / Location<select value={ledgerDraft.branch} onChange={e=>setLedgerDraft(d=>({...d,branch:e.target.value,project:""}))}>{allBranches&&<option value="">All branches</option>}{branches.map(b=><option key={b.branchRef} value={b.branchRef}>{b.name}</option>)}</select></label>
   <label className="cg-fin-field">Account category<select disabled={incomeOnly} value={ledgerDraft.category} onChange={e=>setLedgerDraft(d=>({...d,category:e.target.value,group:""}))}><option value="">All categories</option>{["ASSET","LIABILITY","FUND","INCOME","EXPENSE"].map(x=><option key={x} value={x}>{x}</option>)}</select></label>
   <label className="cg-fin-field">Financial year<select value={ledgerDraft.year} onChange={e=>setLedgerDraft(d=>({...d,year:e.target.value}))}><option value="">All years</option>{years.map(y=><option key={y.ref} value={y.ref}>{y.name}</option>)}</select></label>
   <label className="cg-fin-field">Entry status<input value="Posted entries only" readOnly/></label>
   <label className="cg-fin-field">Minimum amount (₹)<input inputMode="decimal" value={ledgerDraft.min} onChange={e=>setLedgerDraft(d=>({...d,min:e.target.value}))} placeholder="Min. ₹"/></label><label className="cg-fin-field">Maximum amount (₹)<input inputMode="decimal" value={ledgerDraft.max} onChange={e=>setLedgerDraft(d=>({...d,max:e.target.value}))} placeholder="Max. ₹"/></label>
   <div className="cg-fin-toolbar-actions cg-ledger-apply"><button type="button" onClick={()=>{const d={q:"",side:"",category:incomeOnly?"INCOME":"",year:"",branch:allBranches?"":branches[0]?.branchRef??"",project:"",mode:"",account:"",from:"",to:"",group:"",min:"",max:""};setLedgerDraft(d);applyLedger(d);}}>Reset</button><button type="submit" className="primary" disabled={!optionsReady||busy}>Apply Filters</button></div>{(projectRef||paymentMode)&&<p className="cg-fin-help">Project and payment filters apply to posted vouchers and their reversals only.</p>}
  </form>}
  {view!=="reconciliation"&&view!=="summary"&&view!=="general-ledger"&&<div className="cg-fin-filters cg-reference-report-filters"><h3>Advanced Search &amp; Filters</h3>
   <label className="cg-fin-field">Financial year
    <select value={year} onChange={e=>{setYear(e.target.value);setOffset(0);}}>
     <option value="">All years</option>{years.map(y=><option key={y.ref} value={y.ref}>{y.name}</option>)}
    </select></label>
   <label className="cg-fin-field">Foundation / branch
    <select value={branch} onChange={e=>{setBranch(e.target.value);setProjectRef("");setOffset(0);}}>
     {allBranches&&<option value="">All Foundation branches</option>}
     {branches.map(b=><option key={b.branchRef} value={b.branchRef}>
      {b.code} · {b.name}</option>)}
    </select></label>
   {["bank-book","cash-book","day-book","receivables"].includes(view)&&<label className="cg-fin-field">Account
    <select value={account} onChange={e=>{setAccount(e.target.value);setOffset(0);}}>
     <option value="">All permitted accounts</option>
     {accounts.map(a=><option key={a.ref} value={a.ref}>{a.code} · {a.name}</option>)}
    </select></label>}
   {view!=="trial-balance"&&(["from","to"] as const).map(k=>
    <label className="cg-fin-field" key={k}>{k==="from"?"From":"To"}
     <input type="date" value={k==="from"?from:to}
      onChange={e=>{if(k==="from")setFrom(e.target.value);else setTo(e.target.value);setOffset(0);}}/>
    </label>)}
   <button type="button" onClick={()=>{setYear("");setAccount("");setFrom("");setTo("");setLedgerSearch("");setLedgerSide("");setLedgerCategory(incomeOnly?"INCOME":"");setProjectRef("");setPaymentMode("");setBranch(allBranches?"":branches[0]?.branchRef??"");setOffset(0);}}>Reset filters</button>
  </div>}
  {view==="summary"&&<><div className="cg-fd-top-grid">
   <TrendPanel title="Income vs Expense Overview" data={trends===null?null:dashboardMonths(trends,from,to,incomeInterval==="quarterly")} failed={trendIssue} series={[["incomeMinor","Income","#49ad73"],["expenseMinor","Expense","#e44661"]]} interval={incomeInterval} onInterval={setIncomeInterval}/>
   <TrendPanel title="Cash Flow Overview" data={trends===null?null:dashboardMonths(trends,from,to,cashInterval==="quarterly")} failed={trendIssue} series={[["cashInMinor","Inflow","#49ad73"],["cashOutMinor","Outflow","#e44661"],["netCashMinor","Net Cash Flow","#245ce4"]]} interval={cashInterval} onInterval={setCashInterval}/>
   <article className="cg-fin-voucher-chart"><div className="cg-fd-card-heading"><h4>Project Budget Utilization</h4>{showBudget&&<a href="/admin/finance/budgets">View All</a>}</div>{budgetProjects?.length?budgetProjects.map((p,i)=><div className="cg-fd-budget" key={p.label+i}><div className="cg-fd-field-row"><span>{p.label}</span><strong>{format(p.utilizedMinor)}</strong></div><progress max={100} value={Number(BigInt(p.ceilingMinor)>0n?BigInt(p.utilizedMinor)*100n/BigInt(p.ceilingMinor):0n)}/><small>Approved ceiling {format(p.ceilingMinor)}</small></div>):budgetProjects?<p className="cg-fd-empty">No approved project budgets in this selection.</p>:<p className="cg-fd-empty">Budget source unavailable or loading.</p>}{fields(panel("Project & Budget Utilization"))}</article>
   <article className="cg-fin-voucher-chart"><h4>Quick Actions</h4><div className="cg-fd-quick-actions">{canOpenJournal&&<a href="/admin/finance?view=journals">＋ Add Entry</a>}{quickActions.map((a,i)=><a key={a.href+"-"+a.label} href={a.href} className={"cg-fd-action-"+i%4}><span aria-hidden="true">{["▤","✓","▣","↗"][i%4]}</span>{a.label}</a>)}<button type="button" disabled={busy||!summary} onClick={()=>void exportFull()}>↓ Export Summary</button></div></article>
  </div>
  <div className="cg-fd-secondary-grid">
   <article className="cg-fin-voucher-chart"><div className="cg-fd-card-heading"><h4>Balance by Account Mode</h4>{quickActions.some(a=>a.href==="/admin/finance")&&<a href="/admin/finance">View All</a>}</div><div className="cg-fd-field-row"><span>Cash movement</span><strong>{moneyField("cashMinor")}</strong></div><div className="cg-fd-field-row"><span>Bank movement</span><strong>{moneyField("bankMinor")}</strong></div><div className="cg-fd-field-row cg-fd-total"><span>Total</span><strong>{moneyField("cashBankMinor")}</strong></div><small>Account movement, not provider payment-mode balance.</small></article>
   <article className="cg-fin-voucher-chart"><div className="cg-fd-card-heading"><h4>Salary Summary (This Month)</h4>{showPayroll&&<a href="/admin/payroll">View All</a>}</div>{fields(salaryPanel)}{showPayroll&&<a className="cg-fd-bottom-link" href="/admin/payroll">Manage Payroll</a>}</article>
   <article className="cg-fin-voucher-chart"><h4>Pending Approvals</h4>{pendingRows.map(([label,value])=><div className="cg-fd-field-row" key={label}><span>{label}</span><strong className="cg-fd-status">{value??"—"}</strong></div>)}<small>Owner queue counts; not filtered by ledger period.</small></article>
   <article className="cg-fin-voucher-chart"><div className="cg-fd-card-heading"><h4>Expense Summary (Period)</h4><button type="button" onClick={()=>{reportView("general-ledger");setLedgerCategory("EXPENSE");setLedgerGroup("");setLedgerDraft(d=>({...d,category:"EXPENSE",group:""}));}}>View All</button></div><ExpenseBreakdown rows={expenseBreakdown} format={format}/><div className="cg-fd-field-row cg-fd-total"><span>Total Expense</span><strong>{moneyField("expenseMinor")}</strong></div></article>
   {optionsReady&&(allBranches||!!branch)&&<FinanceDashboardTransactions key={ledgerQuery.toString()} query={ledgerQuery.toString()} revision={transactionRevision} format={format} onLedger={()=>{reportView("general-ledger");setLedgerCategory("");setLedgerGroup("");setLedgerDraft(d=>({...d,category:"",group:""}));}}/>}
  </div>
  <div className="cg-fd-top-grid cg-fd-bottom-grid">
   <article className="cg-fin-voucher-chart"><h4>Salary Structure Overview</h4>{fields(structurePanel)}{showSalarySetup&&<a className="cg-fd-bottom-link" href="/admin/payroll?view=setup">Manage Salary Structure</a>}</article>
   <article className="cg-fin-voucher-chart"><h4>Payroll Status (This Month)</h4>{fields(salaryPanel)}{showPayroll&&<a className="cg-fd-bottom-link" href="/admin/payroll">Salary Approval</a>}</article>
   <article className="cg-fin-voucher-chart"><h4>Audit Trail (Recent)</h4>{!showAudit?<p className="cg-fd-empty">Audit access is not permitted.</p>:auditIssue?<p role="alert">Audit source unavailable.</p>:audit===null?<p>Loading audit events…</p>:audit.events.length?audit.events.map(e=><div className="cg-fd-field-row" key={e.eventRef}><span>{e.actionLabel}<small>{e.actorDisplay}</small></span><small>{new Date(e.occurredAt).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</small></div>):<p className="cg-fd-empty">No recent payroll audit events in this source.</p>}{audit?.coverage==="PARTIAL"&&<small>Partial audit coverage.</small>}{showAudit&&<a className="cg-fd-bottom-link" href="/admin/audit?category=PAYROLL">View Audit Logs</a>}<small>Recent payroll events from the authorized audit feed; not a complete finance approval history.</small></article>
   <article className="cg-fin-voucher-chart"><h4>Reports Center</h4><div className="cg-fd-report-links">{([["general-ledger","Ledger Book"],["trial-balance","Trial Balance"],["day-book","Day Book"],["cash-book","Cash Book"],["bank-book","Bank Book"],["receivables","Invoice Receivables"],["reconciliation","Bank Reconciliation"]] as [View,string][]).map(([k,label])=><button type="button" key={k} onClick={()=>{setLedgerCategory("");reportView(k);}}>{label}</button>)}{showPayroll&&<a href="/admin/payroll">Payroll Reports & Salary Slips</a>}{quickActions.some(a=>a.href==="/admin/mis")&&<a href="/admin/mis">MIS Reports</a>}</div></article>
  </div><div className="cg-fd-footer"><span>All amounts in INR. Posted ledger only; drafts, rejected and unposted entries are excluded. Owner queues and payroll have independent scope.</span><span>Period: {from||"All dates"} – {to||"All dates"}</span></div>
  {summary&&<details><summary>Additional accounting totals</summary>{[["Fund balances","fundsMinor"],["Assets (net movement)","assetMinor"],["Liabilities (net movement)","liabilityMinor"]].map(([label,key])=><div className="cg-fd-field-row" key={key}><span>{label}</span><strong>{moneyField(key)}</strong></div>)}</details>}
  </>}
  {view==="trial-balance"&&trialTotal&&<p role="status">
   Total debit {format(trialTotal.debit)} · total credit {format(trialTotal.credit)} ·
   {trialTotal.balanced?" Posted trial balance reconciles.":" Discrepancy — verify the journal source."}
  </p>}
  {!optionsReady&&!error&&<p role="status">Checking permitted financial report options…</p>}
  {busy&&<p role="status">Loading current financial report…</p>}
  {!["summary","reconciliation"].includes(view)&&<div className="cg-fin-table-wrap">
   <div className="cg-fin-toolbar"><h3>{incomeOnly?"Posted Income Register":view.replaceAll("-"," ").toUpperCase()}</h3>{view==="general-ledger"&&canOpenJournal&&<FinanceManualJournalWorkspace compact canPost={canOpenJournal} canReverse={false} years={years.filter(y=>y.status==="OPEN"&&y.startOn&&y.endOn).map(y=>({yearRef:y.ref,name:y.name,startOn:y.startOn!,endOn:y.endOn!,status:y.status!}))} onUpdated={()=>void load()}/>}
    <button type="button" disabled={busy||!optionsReady||(!allBranches&&!branch)} onClick={()=>void exportFull()}>
     Export all filtered rows (CSV)</button>
    <button type="button" disabled={!rows.length||busy||!optionsReady||(!allBranches&&!branch)} onClick={exportCurrent}>
     Export visible page (CSV)</button></div>
   <AdminDataTable label={view==="general-ledger"?"Ledger entries":view.replaceAll("-"," ")} empty={!rows.length&&!error&&!busy&&optionsReady&&(allBranches||!!branch)} emptyMessage="No matching posted journal lines."><thead><tr>
    {view==="general-ledger"?<><th>Date</th><th>Account code</th><th>Account head</th><th>Category</th><th>Particulars</th><th>Posting type</th></>:<><th>{view==="trial-balance"?"Account":"Date / Account"}</th><th>{view==="trial-balance"?"Category":"Original journal detail"}</th></>}
    <th>Debit</th><th>Credit</th>{view==="general-ledger"&&<th>Action</th>}</tr></thead><tbody>
    {rows.map((entry,i)=>{
     if(view==="receivables"){
      const x=entry as Receivable;
      return <tr key={i}><td>{x.invoiceNumber} · {x.invoiceDate}</td>
       <td>{x.counterpartyName} · {x.status==="ISSUED"?"Issued":"Posted, not yet issued"}
        {" · Due "+x.dueDate}</td><td>{format(x.verifiedMinor)} verified</td>
       <td>{format(x.outstandingMinor)} outstanding</td></tr>;
     }
     if(view==="trial-balance"){
      const x=entry as Trial;
      return <tr key={i}><td>{x.code} · {x.accountName}</td><td>{x.category}</td>
       <td>{format(x.netDebitMinor)}</td><td>{format(x.netCreditMinor)}</td></tr>;
     }
     if(view==="general-ledger"){
      const x=entry as Ledger;
      return <tr key={x.lineRef??i}><td>{x.postingDate}</td><td>{x.accountCode}</td><td><strong>{x.accountName}</strong></td><td><AdminStatus>{x.category}</AdminStatus></td><td>{x.description}</td><td>{x.postingKind}</td><td>{format(x.debitMinor)}</td>
       <td>{format(x.creditMinor)}</td><td><button type="button" onClick={()=>setLedgerDetail(x)}>View</button></td></tr>;
     }
     const x=entry as Book;
     return <tr key={i}><td>{x.postingDate} · {x.account}</td>
      <td>{x.description} · {x.postingKind}</td><td>{format(x.debitMinor)}</td>
      <td>{format(x.creditMinor)}</td></tr>;
    })}</tbody></AdminDataTable>
   <AdminTablePagination offset={offset} count={rows.length} total={view==="general-ledger"?ledgerTotals?.lineCount:null} pageSize={50} nextOffset={next} busy={busy} onPage={setOffset}/>
  </div>}
  {view==="general-ledger"&&ledgerTotals&&<div className="cg-fin-voucher-charts cg-ledger-analysis"><TrendPanel title="Monthly Trend" data={ledgerTotals.monthly??null} failed={!Array.isArray(ledgerTotals.monthly)} series={[["debitMinor","Debit","#2563eb"],["creditMinor","Credit","#16a34a"]]}/><article className="cg-fin-voucher-chart"><h4>Debit vs Credit</h4><LedgerDonut debit={ledgerTotals.debitMinor} credit={ledgerTotals.creditMinor}/><div className="cg-ledger-balance-bar" aria-label="Filtered debit and credit totals">{[["Debit",ledgerTotals.debitMinor],["Credit",ledgerTotals.creditMinor]].map(([label,value])=><div key={label}><span>{label}</span><strong>{format(value)}</strong><progress max={100} value={Number(BigInt(value)*10000n/(BigInt(ledgerTotals.debitMinor)+BigInt(ledgerTotals.creditMinor)||1n))/100}/></div>)}</div></article><article className="cg-fin-voucher-chart"><h4>Top Account Heads</h4>{Array.isArray(ledgerTotals.topAccounts)?ledgerTotals.topAccounts.length?ledgerTotals.topAccounts.map(x=><div className="cg-fd-field-row" key={x.code}><span>{x.label}</span><strong>{format(x.amountMinor)}</strong></div>):<p>No matching posted accounts.</p>:<p>Account breakdown unavailable.</p>}<small>Gross debit and credit movement.</small></article><article className="cg-fin-voucher-chart"><h4>Ledger Activity</h4><div className="cg-fd-field-row"><span>Posted journals</span><strong>{ledgerTotals.journalCount}</strong></div><div className="cg-fd-field-row"><span>Today (IST)</span><strong>{ledgerTotals.todayCount}</strong></div><div className="cg-fd-field-row"><span>Matching lines</span><strong>{ledgerTotals.lineCount}</strong></div></article><article className="cg-fin-voucher-chart"><h4>Quick Reports</h4><div className="cg-fin-toolbar-actions">{(["trial-balance","day-book","cash-book","bank-book"] as const).map(k=><button key={k} type="button" onClick={()=>{if(incomeOnly){window.location.assign("/admin/finance/reports?view=general-ledger");return;}setView(k);setOffset(0);}}>{k.replaceAll("-"," ")}</button>)}</div></article></div>}
  {ledgerDetail&&view==="general-ledger"&&<div className="drawer-backdrop" role="presentation"><section className="role-drawer cg-fin-drawer" role="dialog" aria-modal="true" aria-label="Ledger entry details"><div className="cg-fin-drawer-header"><h2>Ledger Entry Details</h2><button type="button" aria-label="Close ledger details" onClick={()=>setLedgerDetail(null)}>×</button></div><dl>{[["Date",ledgerDetail.postingDate],["Account",ledgerDetail.accountCode+" · "+ledgerDetail.accountName],["Category",ledgerDetail.category],["Description",ledgerDetail.description],["Posting type",ledgerDetail.postingKind],["Debit",format(ledgerDetail.debitMinor)],["Credit",format(ledgerDetail.creditMinor)],["Status","Posted"]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><p className="cg-fin-help">This posted journal line is immutable.</p></section></div>}
  {view==="reconciliation"&&<div className="cg-fin-card">
   <h3>Real Bank Statement Matching</h3>
   <p>Enter the original bank item and compare it with one posted bank line.
    Attach the real private bank-statement PDF/image. A different authorized reviewer
    must inspect that document and confirm a zero variance; this does not release payments.</p>
   {canReconcile&&<>
    <label className="cg-fin-field">Bank account
     <select value={bank} onChange={e=>{setBank(e.target.value);setSelectedBankLine("");}}>
      <option value="">Select registered bank account</option>
      {banks.map(v=><option key={v.accountRef} value={v.accountRef}>{v.code} · {v.name}</option>)}
     </select></label>
    <label className="cg-fin-field">Original posted bank journal
     <select value={selectedBankLine} onChange={e=>{
      setSelectedBankLine(e.target.value);
      const j=bankLines.find(x=>x.journalRef===e.target.value);
      if(j)setStatementAmount((Number(j.amountMinor)/100).toFixed(2));
     }}>
      <option value="">Choose actual posted bank entry</option>
      {bankLines.map(j=><option key={j.journalRef} value={j.journalRef}>
       {j.postingDate} · {j.description} · {format(j.amountMinor)}</option>)}
     </select></label>
    <label className="cg-fin-field">Bank statement item reference
     <input maxLength={100} value={statementReference} onChange={e=>setStatementReference(e.target.value)}/></label>
    <label className="cg-fin-field">Bank statement date
     <input type="date" value={statementDate} onChange={e=>setStatementDate(e.target.value)}/></label>
    <label className="cg-fin-field">Signed bank amount in rupees
     <input inputMode="decimal" value={statementAmount} onChange={e=>setStatementAmount(e.target.value)}/></label>
    <button type="button" className="primary" disabled={busy||Boolean(pending)||!selectedBankLine||
      !statementDate||!statementReference||!statementAmount}
     onClick={()=>{
      const journal=bankLines.find(x=>x.journalRef===selectedBankLine);
      if(journal)void action("reconciliation/matches",{
       bankRef:bank,journalRef:selectedBankLine,financialYearRef:journal.financialYearRef,
       statementDate,bankItemReference:statementReference,statementAmount});
     }}>Record pending statement comparison</button>
   </>}
   <h4>Existing statement comparisons</h4>
   <div className="cg-fin-table-wrap"><table className="cg-fin-table"><thead><tr>
    <th>Account & date</th><th>Statement ref</th><th>Amount</th><th>Variance</th><th>Status</th><th>Review</th>
   </tr></thead><tbody>
    {matches.map(m=><tr key={m.reconciliationRef}>
     <td>{m.accountName} · {m.statementDate}</td><td>{m.bankItemReference}</td>
     <td>{format(m.statementAmountMinor)}</td><td>{format(m.varianceMinor)}</td>
     <td>{m.status==="VERIFIED"?"Statement reviewed":m.status}</td>
     <td>{m.status==="PENDING"&&<>
      {m.canUpload&&canUploadStatement&&<button type="button"
       onClick={()=>{setUploadMatch(m.reconciliationRef);setChosenFile(null);
        setUploadKey("");setUploadRef("");}}>Attach original bank statement</button>}
      {canVerify&&<button type="button"
       onClick={()=>setReviewMatch(m.reconciliationRef)}>Review</button>}
     </>}</td></tr>)}
   </tbody></table></div>
   {uploadMatch&&canUploadStatement&&<div className="cg-fin-card">
    <h4>Attach genuine bank statement</h4>
    <p>This file is private. A source/checksum/malware scan must succeed before review.</p>
    <label className="cg-fin-field">Bank statement PDF or image
     <input type="file" accept=".pdf,.jpg,.jpeg,.png,.webp,application/pdf,image/jpeg,image/png,image/webp"
      onChange={e=>{setChosenFile(e.target.files?.[0]??null);
       setUploadRef("");setUploadKey("");}}/></label>
    <button type="button" disabled={busy||!chosenFile} onClick={()=>void uploadStatement()}>
     Upload and scan bank statement</button>
    {uploadRef&&<button type="button" disabled={busy}
     onClick={()=>void checkUploadedStatement()}>Check existing upload status</button>}
    <button type="button" disabled={busy} onClick={()=>setUploadMatch("")}>Close</button>
   </div>}
   {reviewMatch&&canVerify&&<div className="cg-fin-card">
    <h4>Independent protected bank statement review</h4>
    <p>Open the original document, compare the statement date, item reference and signed amount,
     then select the specific scanned file used for this decision.</p>
    <label className="cg-fin-field">Verified private bank statement
     <select value={statementFileRef} onChange={e=>{setStatementFileRef(e.target.value);
      setInspectedStatement(false);}}>
      <option value="">Select inspected document</option>
      {statementFiles.map((file,i)=><option key={file.fileRef} value={file.fileRef}>
       Statement document {i+1} · {file.mime.replace("application/","").replace("image/","").toUpperCase()}
      </option>)}
     </select></label>
    {statementFileRef&&<a href={"/api/finance-bank-statements/files/"+statementFileRef+"/download"}
     target="_blank" rel="noopener noreferrer">Download the private statement document for review</a>}
    <label className="cg-fin-field"><input type="checkbox" checked={inspectedStatement}
     onChange={e=>setInspectedStatement(e.target.checked)} disabled={!statementFileRef}/>
     I inspected this statement and checked the exact bank item and amount.</label>
    <label className="cg-fin-field">Current reviewer password
     <input type="password" value={password} autoComplete="current-password"
      onChange={e=>setPassword(e.target.value)}/></label>
    <div className="cg-fin-toolbar-actions">
     <button type="button" disabled={busy||password.length<8||Boolean(pending)||
      !inspectedStatement||!statementFiles.some(f=>f.fileRef===statementFileRef)}
      onClick={()=>{const file=statementFiles.find(f=>f.fileRef===statementFileRef);
       if(file)void action("reconciliation/matches/"+reviewMatch+"/decision",{
        action:"VERIFY",currentPassword:password,statementFileRef:file.fileRef,
        statementFileVersion:file.fileVersion});}}>Confirm reviewed bank match</button>
     <button type="button" disabled={busy||password.length<8||Boolean(pending)}
      onClick={()=>void action("reconciliation/matches/"+reviewMatch+"/decision",{
       action:"REJECT",currentPassword:password})}>Reject mismatch</button>
    </div>
   </div>}
  </div>}
 </section>;
}

function TrendPanel<T extends {month:string}>({title,data,failed,series,interval,onInterval}:{title:string;data:T[]|null;failed:boolean;series:[Exclude<Extract<keyof T,string>,"month">,string,string][];interval?:string;onInterval?:(v:string)=>void}){
 const values=(data??[]).flatMap(m=>series.map(([key])=>Number(m[key])));
 const min=Math.min(0,...values),max=Math.max(1,...values),span=max-min;
 const x=(i:number)=>44+i*244/Math.max(1,(data?.length??1)-1);
 const y=(v:number)=>12+(max-v)*122/span;
 return <article className="cg-fin-voucher-chart"><div className="cg-fd-card-heading"><h4>{title}</h4>{onInterval&&<select aria-label={title+" interval"} value={interval} onChange={e=>onInterval(e.target.value)}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option></select>}</div>{failed?<p role="alert">Trend unavailable. Refresh the report.</p>:!data?<p role="status">Loading posted trends…</p>:!data.length?<p>No posted transactions in this selection.</p>:<>
 <div className="cg-fin-chart-legend">{series.map(([,label,color])=><span key={label} style={{color}}>{label} </span>)}</div>
 <svg viewBox="0 0 304 162" role="img" aria-label={title+" by month"} style={{width:"100%",height:"auto"}}>
 {[0,1,2,3].map(i=>{const v=max-span*i/3;return <g key={i}><line x1="44" x2="288" y1={y(v)} y2={y(v)} stroke="#e2e8f0"/><text x="40" y={y(v)+3} textAnchor="end" fontSize="8" fill="#64748b">{Intl.NumberFormat("en-IN",{notation:"compact",maximumFractionDigits:1}).format(v/100)}</text></g>})}
 <line x1="44" x2="288" y1={y(0)} y2={y(0)} stroke="#94a3b8"/>
 {series.map(([key,label,color])=><g key={key}><polyline fill="none" stroke={color} strokeWidth="2" strokeLinejoin="round" points={data.map((m,i)=>x(i)+","+y(Number(m[key]))).join(" ")}/>{data.map((m,i)=><circle key={m.month} cx={x(i)} cy={y(Number(m[key]))} r="2.8" fill={color}><title>{m.month+" "+label+": "+format(String(m[key]))}</title></circle>)}</g>)}
 {data.map((m,i)=>(i===0||i===data.length-1||i%Math.ceil(data.length/5)===0)&&<text key={m.month} x={x(i)} y="150" textAnchor="middle" fontSize="8" fill="#64748b">{m.month.slice(2)}</text>)}
 </svg><details><summary>View monthly amounts</summary><table className="cg-fin-table"><thead><tr><th>Month</th>{series.map(([,label])=><th key={label}>{label}</th>)}</tr></thead><tbody>{data.map(m=><tr key={m.month}><td>{m.month}</td>{series.map(([key])=><td key={key}>{format(String(m[key]))}</td>)}</tr>)}</tbody></table></details></>}</article>;
}

function ExpenseBreakdown({rows,format}:{rows:{label:string;amountMinor:string}[]|null;format:(v:string)=>string}){
 if(!rows)return <p className="cg-fd-empty">Expense breakdown unavailable or loading.</p>;
 if(!rows.length)return <p className="cg-fd-empty">No expenses in this period.</p>;
 const positive=rows.filter(r=>BigInt(r.amountMinor)>0n),total=positive.reduce((n,r)=>n+BigInt(r.amountMinor),0n);let at=0;const colors=["#4cb481","#2862db","#edab4c","#935eea","#e35b73"];
 const stops=positive.map((r,i)=>{const start=at;at+=Number(BigInt(r.amountMinor)*10000n/(total||1n))/100;return colors[i%colors.length]+" "+start+"% "+at+"%";}).join(",");
 return <div className="cg-fd-expense-breakdown">{total>0n&&<div className="cg-fd-expense-donut" role="img" aria-label="Positive net expenses by group" style={{background:"conic-gradient("+stops+")"}}/>}<div>{rows.map((r,i)=><div className="cg-fd-field-row" key={r.label+i}><span>{r.label}</span><strong>{format(r.amountMinor)}</strong></div>)}</div><small>Includes reversals. Ring shows positive groups only; up to 30 groups.</small></div>;
}

function LedgerDonut({debit,credit}:{debit:string;credit:string}){const d=BigInt(debit),cr=BigInt(credit),total=d+cr;const share=total>0n?Number(d*10000n/total)/100:0;return <div className="cg-ledger-donut" role="img" aria-label={"Debit "+format(debit)+", credit "+format(credit)} style={{background:total>0n?"conic-gradient(#3278e6 0% "+share+"%, #4aab73 "+share+"% 100%)":"#e7ebf1"}}><div><small>Total movement</small><strong>{format(total.toString())}</strong></div></div>}
