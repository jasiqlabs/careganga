import {useCallback,useEffect,useRef,useState} from "react";
import {BackHandler,Pressable,ScrollView,Text,View} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import * as Crypto from "expo-crypto";
import {File,Paths,UploadType} from "expo-file-system";
import * as DocumentPicker from "expo-document-picker";
import {identityRequest} from "../identity-access/http-client";
import {financeNativeStyles as s,NativeFinanceAction as Action,NativeFinanceCard as Card,
 NativeFinanceField as Field,NativeFinanceOptions as Options,
 financeNativeRequest as request,financeNativeProblem as problem,
 formatFinanceMoney as money,minorToRupees} from "./finance-native-source-kit";
type OwnerPanel={title:string;fields:{label:string;value:string}[];failed?:boolean;note?:string};
const metric=(raw:unknown,key:string)=>{if(!raw||typeof raw!=="object"||!("cards" in raw)||!raw.cards||typeof raw.cards!=="object")throw Error("Source unavailable");const value=(raw.cards as Record<string,unknown>)[key];if(typeof value==="number"&&Number.isSafeInteger(value)&&value>=0)return String(value);if(typeof value==="string"&&/^-?\d+$/.test(value))return value;throw Error("Source unavailable");};
import {dashboardMonths,dashboardTransactionAmount,isMinor,type FinanceDashboardTransaction} from "../../../../../packages/api-contracts/src/finance-dashboard-preview";
import {payrollDashboardPanel} from "../../../../../packages/api-contracts/src/finance-payroll-preview";
type Trend={month:string;incomeMinor:string;expenseMinor:string;cashInMinor:string;cashOutMinor:string};
function readTrends(raw:unknown):Trend[]{
 if(!raw||typeof raw!=="object"||!("months" in raw)||!Array.isArray(raw.months)||
  !raw.months.every((m:unknown)=>{if(!m||typeof m!=="object")return false;const r=m as Record<string,unknown>;return typeof r.month==="string"&&/^\d{4}-\d{2}$/.test(r.month)&&["incomeMinor","expenseMinor","cashInMinor","cashOutMinor"].every(k=>typeof r[k]==="string"&&/^-?\d+$/.test(r[k] as string));}))throw Error("Posted trends unavailable.");
 return raw.months as Trend[];
}
type ViewKind="summary"|"general-ledger"|"trial-balance"|"day-book"|"cash-book"|"bank-book"|"receivables"|"reconciliation";
type LedgerTotals={lineCount:string;journalCount:string;debitMinor:string;creditMinor:string;todayCount:string;monthly?:{month:string;debitMinor:string;creditMinor:string}[]};
type Ledger={accountName?:string;accountCode?:string;account?:string;category?:string;
 code?:string;postingDate?:string;description?:string;postingKind?:string;
 debitMinor?:string;creditMinor?:string;netDebitMinor?:string;netCreditMinor?:string;
 invoiceNumber?:string;invoiceDate?:string;dueDate?:string;
 counterpartyName?:string;status?:string;totalMinor?:string;verifiedMinor?:string;
 outstandingMinor?:string};
type Year={ref:string;name:string;startOn?:string;endOn?:string};type Account={ref:string;code:string;name:string;kind:string};
type Bank={accountRef:string;name:string;code:string};
type Branch={branchRef:string;name:string;code:string;version:number};
type BankLine={journalRef:string;financialYearRef:string;postingDate:string;description:string;amountMinor:string};
type Match={reconciliationRef:string;accountName:string;statementDate:string;
 bankItemReference:string;statementAmountMinor:string;varianceMinor:string;status:string;canUpload:boolean};
type StatementFile={fileRef:string;fileVersion:number;mime:string;sizeBytes:string};
type Picked={uri:string;name:string;mime:string;size:number};
type UploadState={status:string;uploadRef:string;uploadUrl?:string;
 uploadHeaders?:Record<string,string>;cleanVerified?:boolean;fileRef?:string|null;fileVersion?:number|null};
type Pending={path:string;key:string;body:Record<string,unknown>};
const viewChoices:{ref:ViewKind;label:string}[]=[
 {ref:"summary",label:"Dashboard"},{ref:"general-ledger",label:"General Ledger"},
 {ref:"day-book",label:"Day Book"},{ref:"cash-book",label:"Cash Book"},
 {ref:"bank-book",label:"Bank Book"},{ref:"trial-balance",label:"Trial Balance"},
 {ref:"receivables",label:"Invoice Receivables"},
 {ref:"reconciliation",label:"Bank Reconciliation"}];
const safeCsv=(s:string)=>'"'+(/^\s*[+\-=@]/.test(s)?"'":"")+
 s.replace(/[\r\n]/g," ").replace(/"/g,'""')+'"';
export function FinanceNativeReports({token,canReconcile,canUploadStatement,canReview,showVoucher=false,showInvoice=false,showBudget=false,showPayroll=false,onExit,onExpired}:{
 token:string;canReconcile:boolean;canUploadStatement:boolean;canReview:boolean;showVoucher?:boolean;showInvoice?:boolean;showBudget?:boolean;showPayroll?:boolean;onExit:()=>void;onExpired:()=>void}){
 const [view,setView]=useState<ViewKind>("summary");
 const [years,setYears]=useState<Year[]>([]),[accounts,setAccounts]=useState<Account[]>([]);
 const [year,setYear]=useState(""),[account,setAccount]=useState("");
 const [branches,setBranches]=useState<Branch[]>([]),[branch,setBranch]=useState("");
 const [projects,setProjects]=useState<{ref:string;label:string;branchRef:string|null}[]>([]),[projectRef,setProjectRef]=useState(""),[paymentMode,setPaymentMode]=useState("");
 const [allBranches,setAllBranches]=useState(false);
 const [optionsReady,setOptionsReady]=useState(false);
 const [from,setFrom]=useState(""),[to,setTo]=useState("");
 const [offset,setOffset]=useState(0),[next,setNext]=useState<number|null>(null);
 const [ledgerTotals,setLedgerTotals]=useState<LedgerTotals|null>(null);
 const [ledgerSearch,setLedgerSearch]=useState("");
 const [ledgerSide,setLedgerSide]=useState("");
 const [ledgerCategory,setLedgerCategory]=useState("");
 const [rows,setRows]=useState<Ledger[]>([]);
 const [detailIndex,setDetailIndex]=useState<number|null>(null);
 const [summary,setSummary]=useState<{incomeMinor:string;expenseMinor:string;
  surplusMinor:string;fundsMinor:string;cashBankMinor:string;assetMinor:string;liabilityMinor:string;cashMinor:string;bankMinor:string}|null>(null);
 const [trends,setTrends]=useState<Trend[]|null>(null);
 const [trendIssue,setTrendIssue]=useState(false);
 const [ownerPanels,setOwnerPanels]=useState<OwnerPanel[]>([]);
 const [recent,setRecent]=useState<FinanceDashboardTransaction[]|null>(null),[recentIssue,setRecentIssue]=useState(false);
 const [expenseBreakdown,setExpenseBreakdown]=useState<{label:string;amountMinor:string}[]|null>(null);
 const loadGeneration=useRef(0);
 const [trial,setTrial]=useState<{totalDebitMinor:string;totalCreditMinor:string;balanced:boolean}|null>(null);
 const [banks,setBanks]=useState<Bank[]>([]);
 const [bank,setBank]=useState(""),[bankLines,setBankLines]=useState<BankLine[]>([]);
 const [journal,setJournal]=useState("");
 const [statementRef,setStatementRef]=useState(""),[statementDate,setStatementDate]=useState(""),
  [amount,setAmount]=useState("");
 const [matches,setMatches]=useState<Match[]>([]),[review,setReview]=useState("");
 const [statementFiles,setStatementFiles]=useState<StatementFile[]>([]);
 const [statementFileRef,setStatementFileRef]=useState("");
 const [inspected,setInspected]=useState(false);
 const [uploadMatch,setUploadMatch]=useState("");
 const [picked,setPicked]=useState<Picked|null>(null);
 const [uploadRef,setUploadRef]=useState(""),[uploadKey,setUploadKey]=useState("");
 const [password,setPassword]=useState(""),[decision,setDecision]=useState<"VERIFY"|"REJECT">("VERIFY");
 const [pending,setPending]=useState<Pending|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const problemView=(e:unknown)=>{setError(problem(e));
  if(e instanceof Error&&e.message==="SESSION_EXPIRED")onExpired();};
 const load=useCallback(async()=>{
  if(!optionsReady)return;
  const generation=++loadGeneration.current,current=()=>generation===loadGeneration.current;
  setBusy(true);setError("");setLedgerTotals(null);setSummary(null);setTrends(null);setTrendIssue(false);setOwnerPanels([]);setExpenseBreakdown(null);setRecent(null);setRecentIssue(false);setRows([]);setDetailIndex(null);
  try{
   if(view!=="reconciliation"&&!allBranches&&!branch)throw Error("DENIED");
   if(view==="reconciliation"){
    const [b,m]=await Promise.all([
     request<{banks:Bank[]}>(token,"/api/finance-accounting/reports/reconciliation/banks"),
     request<{items:Match[];nextOffset:number|null}>(token,
      "/api/finance-accounting/reports/reconciliation/matches?offset="+offset)]);
    if(!current())return;
    setBanks(b.banks);setMatches(m.items);setNext(m.nextOffset);
   }else if(view==="summary"){
    const query=new URLSearchParams({...(year?{yearRef:year}:{}),...(branch?{branchRef:branch}:{}),...(from?{from}:{}),...(to?{to}:{}),...(projectRef?{projectRef}:{}),...(paymentMode?{paymentMode}:{})}).toString();
    const summaryTask=(async()=>{const value=await request<typeof summary>(token,"/api/finance-accounting/reports/summary?"+query);if(current()){setSummary(value);setRows([]);setNext(null);}})();
    const ownerTasks:{title:string;path:string;fields:[string,string,boolean][]}[]=[];
    if(showVoucher)ownerTasks.push({title:"Voucher approvals",path:"/api/finance-accounting/vouchers/dashboard",fields:[["Pending review","pending",false],["Payment requested","paymentRequested",false],["Due payments","duePaymentMinor",true]]});
    if(showInvoice)ownerTasks.push({title:"Invoice approvals",path:"/api/finance-accounting/invoices/dashboard",fields:[["Pending review","pending",false],["Partially paid","partiallyPaid",false]]});
    if(showBudget)ownerTasks.push({title:"Project & Budget Utilization",path:"/api/finance-accounting/budgets/dashboard?"+new URLSearchParams({...(year?{yearRef:year}:{}),...(branch?{branchRef:branch}:{}),...(projectRef?{projectRef}:{})}),fields:[["Approved ceiling","totalCeilingMinor",true],["Utilized","utilizedMinor",true],["Outstanding commitments","committedOutstandingMinor",true],["Pending review","submitted",false]]});
    const ownerReads:Promise<OwnerPanel>[]=ownerTasks.map(async (t):Promise<OwnerPanel>=>{try{const raw=await request<unknown>(token,t.path);return {title:t.title,fields:t.fields.map(([label,key,isMoney])=>({label,value:isMoney?money(metric(raw,key)):metric(raw,key)}))};}catch(e){if(current()&&e instanceof Error&&e.message==="SESSION_EXPIRED")onExpired();return {title:t.title,fields:[],failed:true};}});
    if(showPayroll)ownerReads.push((async():Promise<OwnerPanel>=>{try{return payrollDashboardPanel(await request<unknown>(token,"/api/v1/payroll/runs/dashboard?"+new URLSearchParams(branch?{branchRef:branch}:{})),money);}catch(e){if(current()&&e instanceof Error&&e.message==="SESSION_EXPIRED")onExpired();return {title:"Payroll summary",fields:[],failed:true};}})());
    const owners=Promise.all(ownerReads).then(p=>{if(current())setOwnerPanels(p);});
    await Promise.all([summaryTask,owners,
     (async()=>{try{const raw=await request<unknown>(token,"/api/finance-accounting/reports/dashboard-trends?"+query);const months=readTrends(raw);if(current()){setTrends(months);const v=raw as {expenseGroups?:{label:string;amountMinor:string}[]};if(Array.isArray(v.expenseGroups))setExpenseBreakdown(v.expenseGroups.filter(x=>typeof x.label==="string"&&isMinor(x.amountMinor)));}}catch(e){if(current()){setTrendIssue(true);if(e instanceof Error&&e.message==="SESSION_EXPIRED")onExpired();}}})(),
     (async()=>{try{const raw=await request<{transactions:FinanceDashboardTransaction[]}>(token,"/api/finance-accounting/reports/dashboard-transactions?"+query);if(!Array.isArray(raw.transactions)||raw.transactions.some(x=>![x.incomeMinor,x.expenseMinor,x.debitMinor,x.creditMinor].every(isMinor)))throw Error("UNKNOWN");if(current())setRecent(raw.transactions.slice(0,10));}catch(e){if(current()){setRecentIssue(true);if(e instanceof Error&&e.message==="SESSION_EXPIRED")onExpired();}}})()
    ]);
   }else{
    if(view==="trial-balance"&&!year){setRows([]);setTrial(null);
     setError("Select the financial year before calculating a trial balance.");return;}
    const params=new URLSearchParams();
    if(year)params.set("yearRef",year);
    if(branch)params.set("branchRef",branch);
    if(["general-ledger","cash-book","bank-book","day-book","receivables"].includes(view)&&account)params.set("accountRef",account);
    if(from&&view!=="trial-balance")params.set("from",from);
    if(to&&view!=="trial-balance")params.set("to",to);
   if(view==="general-ledger"){if(ledgerSearch.trim())params.set("q",ledgerSearch.trim());if(ledgerSide)params.set("side",ledgerSide);if(ledgerCategory)params.set("category",ledgerCategory);}
   if(view==="general-ledger"){if(projectRef)params.set("projectRef",projectRef);if(paymentMode)params.set("paymentMode",paymentMode);}
    if(view!=="trial-balance")params.set("offset",String(offset));
    const response=await request<{lines?:Ledger[];accounts?:Ledger[];items?:Ledger[];
     totalDebitMinor?:string;totalCreditMinor?:string;balanced?:boolean;totals?:LedgerTotals|null;
     nextOffset?:number|null}>(token,
     "/api/finance-accounting/reports/"+view+"?"+params.toString());
    const v=response.lines??response.accounts??response.items;
    if(!Array.isArray(v))throw Error("UNKNOWN");
    if(!current())return;
    setRows(v);setNext(response.nextOffset??null);
    if(view==="general-ledger")setLedgerTotals(response.totals??null);
    setTrial(view==="trial-balance"?{
     totalDebitMinor:response.totalDebitMinor??"0",
     totalCreditMinor:response.totalCreditMinor??"0",
     balanced:response.balanced===true}:null);
   }
  }catch(e){if(current()){problemView(e);setRows([]);}}
  finally{if(current())setBusy(false);}
 },[token,view,year,branch,account,from,to,ledgerSearch,ledgerSide,ledgerCategory,projectRef,paymentMode,offset,onExpired,optionsReady,allBranches,showVoucher,showInvoice,showBudget,showPayroll]);
 useEffect(()=>{void load();return()=>{loadGeneration.current++;};},[load]);
 useEffect(()=>{let alive=true;void(async()=>{
  try{
   const opts=await request<{years:Year[];accounts:Account[];branches:Branch[];projects?:{ref:string;label:string;branchRef:string|null}[];allBranches:boolean}>(token,
    "/api/finance-accounting/reports/options");
   if(alive){setYears(opts.years);setAccounts(opts.accounts);setBranches(opts.branches);setProjects(opts.projects??[]);
     setAllBranches(opts.allBranches===true);const today=new Date(Date.now()+19800000).toISOString().slice(0,10);const matching=opts.years.filter(y=>y.startOn&&y.endOn&&y.startOn<=today&&today<=y.endOn);if(matching.length===1){setYear(matching[0].ref);setFrom(matching[0].startOn??"");setTo(matching[0].endOn??"");}setOptionsReady(true);
     if(opts.allBranches!==true)setBranch(current=>opts.branches.some(x=>x.branchRef===current)?current:(opts.branches[0]?.branchRef??""));
    }
  }catch(e){if(alive)problemView(e);}})();return()=>{alive=false;};
 },[token,onExpired]);
 useEffect(()=>{let alive=true;if(view!=="reconciliation"||!bank){
   setBankLines([]);return;
  }
  void(async()=>{try{
   const x=await request<{lines:BankLine[]}>(token,
    "/api/finance-accounting/reports/reconciliation/banks/"+bank+"/entries");
   if(alive)setBankLines(x.lines);
  }catch(e){if(alive)problemView(e);}})();
  return()=>{alive=false;};
 },[token,view,bank,onExpired]);
 useEffect(()=>{let live=true;
  setStatementFiles([]);setStatementFileRef("");setInspected(false);
  if(!review||!canReview)return;
  void(async()=>{try{
   const source=await request<{files:StatementFile[]}>(token,
    "/api/documents/finance-bank-statements/matches/"+review+"/files");
   if(live)setStatementFiles(source.files);
  }catch(e){if(live)problemView(e);}})();
  return()=>{live=false;};
 },[token,review,canReview,onExpired]);
 useEffect(()=>{const sub=BackHandler.addEventListener("hardwareBackPress",()=>{
  onExit();return true;});return()=>sub.remove();
 },[onExit]);
 async function post(cmd:Pending){
  if(busy)return;setBusy(true);setError("");setNotice("");
  try{
   const result=await request<{confirmed:boolean;status:string}>(token,cmd.path,"POST",cmd.body);
   if(!result.confirmed)throw Error("UNKNOWN");
   setPending(null);setReview("");setPassword("");
   setNotice("Original bank statement match: "+result.status+
    ". This is not a payment gateway settlement.");void load();
  }catch(e){setPending(cmd);problemView(e);}
  finally{setBusy(false);}
 }
 function record(){
  const x=bankLines.find(x=>x.journalRef===journal);
  if(!x||!statementRef||!statementDate||!amount||pending)return;
  const k=Crypto.randomUUID();
  void post({key:k,path:"/api/finance-accounting/reports/reconciliation/matches",
   body:{requestKey:k,bankRef:bank,journalRef:journal,
    financialYearRef:x.financialYearRef,statementDate,
    bankItemReference:statementRef,statementAmount:amount}});
 }
 function verify(){
  if(!review||password.length<8||pending)return;
  const file=statementFiles.find(x=>x.fileRef===statementFileRef);
  if(decision==="VERIFY"&&(!inspected||!file)){
   setError("Inspect and select the scanned bank statement before verification.");return;
  }
  const k=Crypto.randomUUID();
  void post({key:k,path:"/api/finance-accounting/reports/reconciliation/matches/"+
   review+"/decision",body:{requestKey:k,currentPassword:password,action:decision,
    ...(decision==="VERIFY"&&file?{statementFileRef:file.fileRef,
     statementFileVersion:file.fileVersion}:{})}});
 }
 async function chooseStatement(){
  if(busy||!canUploadStatement||!uploadMatch)return;
  try{
   const result=await DocumentPicker.getDocumentAsync({multiple:false,
    type:["application/pdf","image/jpeg","image/png","image/webp"],copyToCacheDirectory:true});
   if(result.canceled)return;
   const file=result.assets?.[0];
   if(!file||!file.mimeType||!["application/pdf","image/jpeg","image/png","image/webp"].includes(file.mimeType)||
    !file.size||file.size<1||file.size>10485760)
    throw Error("Select a PDF or image under 10 MB.");
   setPicked({uri:file.uri,name:file.name,mime:file.mimeType,size:file.size});
   setUploadKey("");setUploadRef("");setNotice("Selected private statement: "+file.name);
  }catch(e){problemView(e);}
 }
 async function checkStatement(){
  if(!uploadRef||busy)return;
  setBusy(true);setError("");
  try{
   const value=await request<UploadState>(token,
    "/api/documents/finance-bank-statements/intents/"+uploadRef);
   setNotice(value.cleanVerified?"Original private statement scanned and verified.":
    "Original statement not confirmed: "+value.status.replaceAll("_"," ")+".");
  }catch(e){problemView(e);}finally{setBusy(false);}
 }
 async function uploadStatement(){
  if(!picked||!uploadMatch||busy||!canUploadStatement)return;
  const key=uploadKey||Crypto.randomUUID();setUploadKey(key);
  setBusy(true);setError("");setNotice("");
  try{
   const file=new File(picked.uri),digest=await file.digest("SHA-256");
   if(!/^[a-f0-9]{64}$/.test(digest))throw Error("UNKNOWN");
   const init=await request<UploadState>(token,
    "/api/documents/finance-bank-statements/intents","POST",{
     reconciliationRef:uploadMatch,requestKey:key,mime:picked.mime,
     sizeBytes:picked.size,sha256:digest});
   if(!init.uploadRef)throw Error("UNKNOWN");
   setUploadRef(init.uploadRef);
   if(init.status==="UPLOAD_READY"&&init.uploadUrl?.startsWith("https://")&&
      init.uploadHeaders?.["Content-Type"]===picked.mime){
    const task=file.createUploadTask(init.uploadUrl,{
     httpMethod:"PUT",uploadType:UploadType.BINARY_CONTENT,
     mimeType:picked.mime,headers:init.uploadHeaders,sessionType:"foreground"});
    let result;
    try{result=await task.uploadAsync();}finally{task.release();}
    // Create-only object keys can return precondition failure on uncertain retry.
    if((result.status<200||result.status>=300)&&result.status!==412)
     throw Error("UNKNOWN");
   }else if(init.status!=="VALIDATED")throw Error("UNKNOWN");
   const verified=await request<UploadState>(token,
    "/api/documents/finance-bank-statements/intents/"+init.uploadRef+"/confirm","POST",{});
   if(!verified.cleanVerified||!verified.fileRef||!verified.fileVersion)throw Error("UNKNOWN");
   setNotice("Bank statement privately scanned. A different finance reviewer must inspect it.");
   setUploadMatch("");setPicked(null);setUploadKey("");setUploadRef("");
  }catch(e){problemView(e);}finally{setBusy(false);}
 }
 async function openStatement(){
  const current=statementFiles.find(x=>x.fileRef===statementFileRef);
  if(!current||busy)return;
  setBusy(true);setError("");setInspected(false);
  let local:File|null=null;
  try{
   const res=await identityRequest(
    "/api/documents/finance-bank-statements/files/"+current.fileRef+"/download",{
    method:"GET",headers:{Authorization:"Bearer "+token},cache:"no-store"});
   if(res.status===401){onExpired();throw Error("SESSION_EXPIRED");}
   if(!res.ok)throw Error("The original statement is unavailable to your role.");
   const type=(res.headers.get("content-type")??"").split(";")[0];
   if(type!==current.mime)throw Error("The private file type changed.");
   const bytes=new Uint8Array(await res.arrayBuffer());
   if(bytes.length<1||bytes.length>10485760)throw Error("Invalid original statement.");
   const ext=type==="application/pdf"?"pdf":type==="image/jpeg"?"jpg":
    type==="image/png"?"png":"webp";
   local=new File(Paths.cache,"careganga-private-bank-statement-"+Crypto.randomUUID()+"."+ext);
   local.create();await local.write(bytes);
   await local.preview({title:"CareGanga private bank statement"});
   setNotice("Compare the document with the recorded bank item, then explicitly confirm inspection.");
  }catch(e){problemView(e);}finally{try{local?.delete();}catch{}setBusy(false);}
 }

 async function exportFull(){
  if(busy||view==="reconciliation")return;
  if(view==="trial-balance"&&!year){
   setError("Select a financial year before exporting.");return;
  }
  setBusy(true);setError("");
  let file:File|null=null;
  try{
   const params=new URLSearchParams({view});
   if(year)params.set("yearRef",year);
   if(branch)params.set("branchRef",branch);
   if(account&&["general-ledger","day-book","cash-book","bank-book","receivables"].includes(view))
    params.set("accountRef",account);
   if(from&&view!=="trial-balance")params.set("from",from);
   if(to&&view!=="trial-balance")params.set("to",to);
   if(view==="general-ledger"){if(ledgerSearch.trim())params.set("q",ledgerSearch.trim());if(ledgerSide)params.set("side",ledgerSide);if(ledgerCategory)params.set("category",ledgerCategory);}
   if(view==="summary"||view==="general-ledger"){if(projectRef)params.set("projectRef",projectRef);if(paymentMode)params.set("paymentMode",paymentMode);}
   const res=await identityRequest("/api/finance-accounting/reports/export/csv?"+params,{
    headers:{Authorization:"Bearer "+token},cache:"no-store"});
   if(res.status===401){onExpired();return;}
   if(!res.ok)throw Error(res.status===403?"This report is outside your branch permissions.":
    "Export could not be confirmed. Select a narrower period.");
   if(!res.headers.get("content-type")?.startsWith("text/csv"))
    throw Error("The financial export format is invalid.");
   const csv=await res.text();
   if(csv.length<4||csv.length>1048576)throw Error("Export exceeds the safe file limit.");
   file=new File(Paths.cache,"careganga-"+view+"-filtered-"+Crypto.randomUUID()+".csv");
   file.create();await file.write(csv);
   await file.preview({title:"CareGanga full filtered finance report"});
   setNotice("All filtered financial source rows exported; limit 2,000.");
  }catch(e){setError(e instanceof Error?e.message:
   "The full finance report could not be exported.");}
  finally{try{file?.delete();}catch{}setBusy(false);}
 }
 async function exportVisible(){
  if(!rows.length||busy)return;
  setBusy(true);setError("");
  let file:File|null=null;
  try{
   const headers=view==="trial-balance"?
    ["accountName","code","category","netDebitMinor","netCreditMinor"]:
    view==="general-ledger"?
    ["postingDate","accountName","description","debitMinor","creditMinor"]:
    view==="receivables"?
    ["invoiceNumber","invoiceDate","dueDate","counterpartyName","status","totalMinor",
     "verifiedMinor","outstandingMinor"]:
    ["postingDate","account","description","debitMinor","creditMinor"];
   const csv=[headers.map(safeCsv).join(","),...rows.map(x=>headers.map(k=>
    safeCsv(String((x as Record<string,unknown>)[k]??""))).join(","))].join("\r\n");
   file=new File(Paths.cache,"careganga-"+view+"-visible-page-"+Crypto.randomUUID()+".csv");
   file.create();await file.write(csv);
   await file.preview({title:"CareGanga posted finance report (visible page)"});
  }catch{setError("The current posted report could not be exported to a local file.");}
  finally{try{file?.delete();}catch{}setBusy(false);}
 }
 return <SafeAreaView style={s.screen} edges={["left","right"]}>
  <View style={s.header}><Pressable accessibilityRole="button" onPress={onExit}>
   <Text style={s.back}>‹ Back</Text></Pressable>
   <Text accessibilityRole="header" style={s.title}>Financial Ledger & Reports</Text></View>
  <ScrollView contentContainerStyle={s.scroll} keyboardShouldPersistTaps="handled">
   <Text style={s.muted}>Only original posted double-entry lines. No invented fund collections.</Text>
   {!!error&&<Text accessibilityRole="alert" style={s.alert}>{error}</Text>}
   {!!notice&&<Text accessibilityRole="alert" style={s.muted}>{notice}</Text>}
   {pending&&<Card title="Original bank decision uncertain">
    <Action label="Refresh original register" secondary onPress={()=>void load()}/>
    <Text style={s.muted}>Review the existing bank statement item before another financial action.</Text>
   </Card>}
   <Options label="Finance book" value={view} options={viewChoices}
    onChange={v=>{setView(v as ViewKind);setOffset(0);}}/>
   {view==="general-ledger"&&ledgerTotals&&<Card title="Ledger overview"><View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{[["Posted lines",ledgerTotals.lineCount],["Journals",ledgerTotals.journalCount],["Total debit",money(ledgerTotals.debitMinor)],["Total credit",money(ledgerTotals.creditMinor)],["Net debit movement",money((BigInt(ledgerTotals.debitMinor)-BigInt(ledgerTotals.creditMinor)).toString())],["Today (IST)",ledgerTotals.todayCount]].map(([label,value])=><View key={label} style={[s.card,{flexBasis:"46%",flexGrow:1,padding:10}]}><Text style={s.muted}>{label}</Text><Text style={s.heading}>{value}</Text></View>)}</View></Card>}
   {view==="general-ledger"&&ledgerTotals&&<Card title="Monthly debit / credit trend">{Array.isArray(ledgerTotals.monthly)?ledgerTotals.monthly.length?ledgerTotals.monthly.map(m=><View key={m.month} style={s.card}><Text style={s.heading}>{m.month}</Text><Text style={s.text}>Debit {money(m.debitMinor)} · Credit {money(m.creditMinor)}</Text></View>):<Text style={s.muted}>No posted lines in this selection.</Text>:<Text style={s.muted}>Monthly breakdown unavailable.</Text>}</Card>}
   {view!=="reconciliation"&&<>
    {view==="general-ledger"&&<><Field label="Search ledger" value={ledgerSearch} onChange={v=>{setLedgerSearch(v.slice(0,80));setOffset(0);}}/><Options label="Entry side" value={ledgerSide} options={[{ref:"",label:"All entries"},{ref:"DEBIT",label:"Debit"},{ref:"CREDIT",label:"Credit"}]} onChange={v=>{setLedgerSide(v);setOffset(0);}}/><Options label="Account category" value={ledgerCategory} options={[{ref:"",label:"All categories"},...["ASSET","LIABILITY","FUND","INCOME","EXPENSE"].map(ref=>({ref,label:ref[0]+ref.slice(1).toLowerCase()}))]} onChange={v=>{setLedgerCategory(v);setOffset(0);}}/></>}
    <Options label="Financial year" value={year}
     options={[{ref:"",label:"All years"},...years.map(y=>({ref:y.ref,label:y.name}))]}
     onChange={v=>{setYear(v);setOffset(0);}}/>
    <Options label="Foundation / branch" value={branch}
     options={[...(allBranches?[{ref:"",label:"All Foundation branches"}]:[]),...branches.map(x=>({
      ref:x.branchRef,label:x.code+" · "+x.name}))]}
     onChange={v=>{setBranch(v);setProjectRef("");setOffset(0);}}/>
    {(view==="summary"||view==="general-ledger")&&<><Options label="Project (posted vouchers)" value={projectRef} options={[{ref:"",label:"All projects"},...projects.filter(p=>!branch||p.branchRef===branch).filter((p,i,a)=>a.findIndex(x=>x.ref===p.ref)===i).map(p=>({ref:p.ref,label:p.label}))]} onChange={v=>{setProjectRef(v);setOffset(0);}}/><Options label="Verified voucher payment mode" value={paymentMode} options={[{ref:"",label:"All modes"},{ref:"BANK_STATEMENT",label:"Verified bank statement"},{ref:"CASH_RECEIPT",label:"Verified cash receipt"}]} onChange={v=>{setPaymentMode(v);setOffset(0);}}/>{(projectRef||paymentMode)&&<Text style={s.muted}>Filtered posted vouchers and their reversals only. Project expenses and payment vouchers are separate sources.</Text>}</>}
    {["general-ledger","cash-book","bank-book","day-book","receivables"].includes(view)&&<Options label="Finance account" value={account}
     options={[{ref:"",label:"All accounts"},...accounts.map(a=>({
      ref:a.ref,label:a.code+" · "+a.name}))]}
     onChange={v=>{setAccount(v);setOffset(0);}}/>}
    {view!=="trial-balance"&&<>
     <Field label="Date from (YYYY-MM-DD)" value={from} onChange={setFrom}/>
     <Field label="Date to (YYYY-MM-DD)" value={to} onChange={setTo}/>
    </>}
   </>}
   {view!=="reconciliation"&&<Action label="Reset filters" secondary disabled={busy} onPress={()=>{setYear("");setAccount("");setBranch(allBranches?"":branches[0]?.branchRef??"");setFrom("");setTo("");setLedgerSearch("");setLedgerSide("");setLedgerCategory("");setProjectRef("");setPaymentMode("");setOffset(0);}}/>}
   <Action label="Refresh original financial source" secondary onPress={()=>void load()}/>
   {view==="summary"&&summary&&<Card title="Posted finance dashboard">
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{([["Posted income",summary.incomeMinor],["Posted expenses",summary.expenseMinor],
     ["Surplus",summary.surplusMinor],["Fund balances",summary.fundsMinor],
     ["Cash & bank net",summary.cashBankMinor],["Assets (net movement)",summary.assetMinor],["Liabilities (net movement)",summary.liabilityMinor],["Cash (net movement)",summary.cashMinor],["Bank (net movement)",summary.bankMinor]] as [string,string][])
     .map(([k,v])=><View key={k} style={[s.card,{flexBasis:"46%",flexGrow:1,padding:10}]}><Text style={s.muted}>{k}</Text><Text style={s.heading}>{money(v)}</Text></View>)}
    </View>
    <Text style={s.muted}>Net movements reflect the selected period, not opening or closing balances.</Text>
    <Text style={s.muted}>Drafts, claim approvals and invoice issuance are not cash receipts.</Text>
    <Action label="Export financial summary (CSV)" secondary disabled={busy}
     onPress={()=>void exportFull()}/>
   </Card>}
   {view==="summary"&&summary&&<Card title="Monthly posted trends">{trendIssue?<Text style={s.alert}>Trend unavailable. Refresh the report.</Text>:!trends?<Text style={s.muted}>Loading trends…</Text>:!trends.length?<Text style={s.muted}>No posted transactions in this selection.</Text>:dashboardMonths(trends,from,to).map(m=><View key={m.month} style={s.card}><Text style={s.heading}>{m.month}</Text><Text style={s.text}>Income {money(m.incomeMinor)} · Expenses {money(m.expenseMinor)}</Text><Text style={s.text}>Cash/bank debits {money(m.cashInMinor)} · Credits {money(m.cashOutMinor)}</Text><Text style={s.text}>Net cash movement {money(m.netCashMinor)}</Text></View>)}<Text style={s.muted}>Latest 12 active months. Cash and bank movements include internal transfers.</Text></Card>}
   {view==="summary"&&summary&&ownerPanels.map(p=><Card key={p.title} title={p.title}>{p.failed?<Text style={s.alert}>Source unavailable.</Text>:p.fields.map(x=><View key={x.label} style={s.row}><Text style={s.muted}>{x.label}</Text><Text style={s.heading}>{x.value}</Text></View>)}<Text style={s.muted}>{p.note??(p.title.includes("Budget")?"Selected year, branch and project; budget authorizations are not cash.":"Current permitted module backlog, independent of date filters.")}</Text></Card>)}
   {view==="summary"&&summary&&<Card title="Expense Summary (Period)">{expenseBreakdown===null?<Text style={s.muted}>Expense breakdown unavailable.</Text>:expenseBreakdown.length?expenseBreakdown.map((x,i)=><View key={x.label+i} style={s.row}><Text style={s.muted}>{x.label}</Text><Text style={s.heading}>{money(x.amountMinor)}</Text></View>):<Text style={s.muted}>No expenses in this selection.</Text>}<Text style={s.heading}>Total {money(summary.expenseMinor)}</Text></Card>}
   {view==="summary"&&summary&&<Card title="Recent Posted Transactions">{recentIssue?<Text style={s.alert}>Recent ledger entries are unavailable.</Text>:recent===null?<Text style={s.muted}>Loading recent entries…</Text>:!recent.length?<Text style={s.muted}>No posted entries in this selection.</Text>:recent.map(x=>{const a=dashboardTransactionAmount(x);return <View key={x.journalRef} style={s.card}><Text style={s.heading}>{x.voucherNumber??x.postingKind} · {a.type}</Text><Text style={s.muted}>{x.postingDate} · {x.description}</Text><Text style={s.text}>{a.amountMinor===null?"Debit "+money(x.debitMinor)+" · Credit "+money(x.creditMinor):money(a.amountMinor)}</Text><Text style={s.muted}>Project: {x.projectLabel??"—"} · {x.paymentMode==="BANK_STATEMENT"?"Verified bank":x.paymentMode==="CASH_RECEIPT"?"Verified cash":"Mode unavailable"}</Text></View>;})}<Action label="View ledger" secondary onPress={()=>{setView("general-ledger");setOffset(0);}}/></Card>}
   {view==="trial-balance"&&trial&&<Card title="Original balanced trial">
    <Text style={s.text}>Total debits: {money(trial.totalDebitMinor)}</Text>
    <Text style={s.text}>Total credits: {money(trial.totalCreditMinor)}</Text>
    <Text style={trial.balanced?s.muted:s.alert}>{trial.balanced?
     "Balanced source":"Unbalanced source — investigate original journal"}</Text>
   </Card>}
   {!["summary","reconciliation"].includes(view)&&<Card title="Actual posted ledger lines">
    {rows.map((x,i)=><View key={i} style={s.card}>
     {view==="receivables"?<>
      <Text style={s.heading}>{x.invoiceNumber??"Original invoice"}</Text>
      <Text style={s.muted}>{x.invoiceDate??""} · Due {x.dueDate??""} ·
       {x.status==="ISSUED"?" Issued":" Posted, not yet issued"}</Text>
      <Text style={s.text}>{x.counterpartyName??"Foundation financial counterparty"}</Text>
      <Text style={s.text}>Original accrual: {money(x.totalMinor??"0")}</Text>
      <Text style={s.text}>Verified receipts: {money(x.verifiedMinor??"0")}</Text>
      <Text style={s.text}>Outstanding: {money(x.outstandingMinor??"0")}</Text>
     </>:<>
      <Text style={s.heading}>{x.code??x.accountCode??x.account??""} {x.accountName??""}</Text>
      <Text style={s.muted}>{x.postingDate??""} · {x.description??x.category??""}</Text>
      <Text style={s.text}>Debit: {money(x.netDebitMinor??x.debitMinor??"0")}</Text>
      <Text style={s.text}>Credit: {money(x.netCreditMinor??x.creditMinor??"0")}</Text>
      {view==="general-ledger"&&<><Action label={detailIndex===i?"Close ledger details":"View ledger details"} secondary onPress={()=>setDetailIndex(v=>v===i?null:i)}/>{detailIndex===i&&<View style={s.card}><Text style={s.heading}>Ledger Entry Details</Text><Text style={s.text}>Category: {x.category??"Unavailable"}</Text><Text style={s.text}>Posting type: {x.postingKind??"Unavailable"}</Text><Text style={s.muted}>Posted journal lines are immutable.</Text></View>}</>}
     </>}
    </View>)}
    {!rows.length&&<Text style={s.muted}>No matching posted lines.</Text>}
    <Action label="Export all filtered rows (CSV)" secondary disabled={busy}
     onPress={()=>void exportFull()}/>
    <Action label="Export visible report page" secondary disabled={!rows.length||busy}
     onPress={()=>void exportVisible()}/>
    <View style={s.row}>
     <Action label="Previous" secondary disabled={offset===0}
      onPress={()=>setOffset(v=>Math.max(0,v-50))}/>
     <Action label="Next" secondary disabled={next===null} onPress={()=>setOffset(next??0)}/>
    </View>
   </Card>}
   {view==="reconciliation"&&<Card title="Actual bank statement matching">
    <Text style={s.muted}>A separate reviewer validates a real zero-variance bank
     statement item. It never automatically settles an outgoing payment.</Text>
    {canReconcile&&<>
     <Options label="Registered active bank" value={bank}
      options={banks.map(b=>({ref:b.accountRef,label:b.code+" · "+b.name}))}
      onChange={v=>{setBank(v);setJournal("");}}/>
     <Options label="Original posted bank journal" value={journal}
      options={bankLines.map(x=>({ref:x.journalRef,
       label:x.postingDate+" · "+x.description+" · "+money(x.amountMinor)}))}
      onChange={v=>{setJournal(v);const x=bankLines.find(x=>x.journalRef===v);
       if(x)setAmount(minorToRupees(x.amountMinor));}}/>
     <Field label="Statement item reference" value={statementRef} onChange={setStatementRef}/>
     <Field label="Statement date (YYYY-MM-DD)" value={statementDate} onChange={setStatementDate}/>
     <Field label="Signed statement amount (₹; enter - for outgoing refund)" value={amount}
      keyboardType="default" onChange={setAmount}/>
     <Action label="Record original pending statement match"
      disabled={busy||Boolean(pending)||!journal||!statementRef||!statementDate||!amount}
      onPress={record}/>
    </>}
    <Text style={s.heading}>Statement reconciliation register</Text>
    {matches.map(x=><View key={x.reconciliationRef} style={s.card}>
     <Text style={s.heading}>{x.accountName} · {x.statementDate}</Text>
     <Text style={s.text}>Bank item: {x.bankItemReference}</Text>
     <Text style={s.text}>Statement: {money(x.statementAmountMinor)}
      · Difference: {money(x.varianceMinor)}</Text>
     <Text style={s.muted}>{x.status==="VERIFIED"?"Bank statement reviewed":x.status}</Text>
     {x.status==="PENDING"&&x.canUpload&&canUploadStatement&&
      <Action label="Attach original bank statement" secondary onPress={()=>{
       setUploadMatch(x.reconciliationRef);setPicked(null);setUploadKey("");setUploadRef("");}}/>}
     {x.status==="PENDING"&&canReview&&<Action label="Review original bank item"
      secondary onPress={()=>{setReview(x.reconciliationRef);setPassword("");}}/>}
    </View>)}
    {uploadMatch&&canUploadStatement&&<Card title="Original private bank statement">
     <Text style={s.muted}>Only the genuine PDF or image can proceed to an independent review.</Text>
     <Action label="Choose bank statement" secondary disabled={busy} onPress={()=>void chooseStatement()}/>
     {picked&&<Text style={s.text}>{picked.name}</Text>}
     {picked&&<Action label="Upload and scan original" disabled={busy}
      onPress={()=>void uploadStatement()}/>}
     {!!uploadRef&&<Action label="Check existing upload status" secondary disabled={busy}
      onPress={()=>void checkStatement()}/>}
     <Action label="Close upload" secondary disabled={busy} onPress={()=>setUploadMatch("")}/>
    </Card>}
    {review&&canReview&&<Card title="Independent bank verifier">
     <Text style={s.muted}>Open and inspect the actual protected statement document before signing.</Text>
     <Options label="Scanned bank statement" value={statementFileRef}
      options={statementFiles.map((f,i)=>({ref:f.fileRef,label:
       "Statement document "+(i+1)+" · "+f.mime.replace("application/","").replace("image/","")}))}
      onChange={v=>{setStatementFileRef(v);setInspected(false);}}/>
     {!!statementFileRef&&<Action label="Open private statement" secondary
      disabled={busy} onPress={()=>void openStatement()}/>}
     {!!statementFileRef&&<Action label={inspected?
      "Statement inspection acknowledged":"I inspected the bank item, date and amount"}
      secondary disabled={busy} onPress={()=>setInspected(v=>!v)}/>}
     <Options label="Protected decision" value={decision}
      options={[{ref:"VERIFY",label:"Verify exact match"},{ref:"REJECT",label:"Reject mismatch"}]}
      onChange={v=>setDecision(v as typeof decision)}/>
     <Field label="Current reviewer password" value={password} secure onChange={setPassword}/>
     <Action label="Confirm independent bank decision" disabled={busy||Boolean(pending)||
      password.length<8||(decision==="VERIFY"&&(!inspected||!statementFileRef))}
      onPress={verify}/>
    </Card>}
   </Card>}
  </ScrollView>
 </SafeAreaView>;
}
