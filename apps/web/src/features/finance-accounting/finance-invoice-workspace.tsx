"use client";
import {collectRegisterRows,downloadRegisterCsv} from "../../shared/admin-register-export";
import {AdminDataTable,AdminTablePagination,AdminStatus} from "../../shared/admin-data-table";
import {FinanceClaimManagementWorkspace} from "./finance-claim-management-workspace";
import {FinanceExpenseClaimWorkspace} from "./finance-expense-claim-workspace";
import {useCallback,useEffect,useState,useRef} from "react";
import {useRouter} from "next/navigation";
import {voucherPreview} from "../../../../../packages/api-contracts/src/finance-preview";
import {FinanceInvoiceReceiptTools} from "./finance-invoice-receipt-tools";
import {FinanceInvoiceAdjustmentTools} from "./finance-invoice-adjustment-tools";
type Stage="INFO"|"ITEMS"|"PAYMENT"|"REVIEW";
type Invoice={invoiceRef:string;invoiceNumber:string;status:string;version:number;
 counterpartyName:string|null;totalMinor:string|null;invoiceDate:string|null;dueDate?:string|null;category?:string|null;receivedMinor?:string;paymentStatus?:string};
type Account={accountRef:string;name:string;code:string;category:string;branchName:string|null};
type Dashboard={cards:{total:number;drafts:number;pending:number;approved:number;
 issued:number;rejected:number;returned:number;paidVerified:number;partiallyPaid:number;
 faceValueMinor:string;issuedMinor:string;receivedVerifiedMinor:string;createdLast24h?:number;postedOrIssued?:number};
 monthly:{month:string;count:number;issuedMinor:string}[];explanation:string};
type Year={yearRef:string;name:string;status:string};
type Branch={branchRef:string;name:string;version:number};
type InventoryReceiptOption={receiptRef:string;receiptNumber:string;supplierName:string;branchRef:string|null;date:string};
type CorrectedInvoice={invoiceRef:string;invoiceNumber:string;counterpartyName:string;branchRef:string|null};
type Detail={invoiceRef:string;invoiceNumber:string;version:number;status:string;
 draft:{info?:Record<string,unknown>;items?:Record<string,unknown>;payment?:Record<string,unknown>}};
type Form={financialYearRef:string;branchRef:string;branchVersion:number|null;
 invoiceDate:string;dueDate:string;category:string;purpose:string;
 counterpartyName:string;counterpartyAddress:string;replacesInvoiceRef:string;inventoryReceiptRef:string;inventoryReceiptLabel:string;
 rows:{description:string;quantity:number;unitRate:string;unit?:string;category?:string}[];
 tax:string;charges:string;receivableAccountRef:string;incomeAccountRef:string;
 taxAccountRef:string;terms:string;notes:string;expectedPaymentMethod:string};
const empty=():Form=>({financialYearRef:"",branchRef:"",branchVersion:null,
 invoiceDate:"",dueDate:"",category:"",purpose:"",counterpartyName:"",counterpartyAddress:"",
 replacesInvoiceRef:"",inventoryReceiptRef:"",inventoryReceiptLabel:"",
 rows:[{description:"",quantity:1,unitRate:"0.00"}],tax:"0.00",charges:"0.00",
 receivableAccountRef:"",incomeAccountRef:"",taxAccountRef:"",terms:"Payment due per invoice",notes:"",expectedPaymentMethod:""});
type Active={ref:string;number:string;version:number;status:string};
function errorMessage(e:unknown){return e instanceof Error?e.message:"The original invoice request could not be confirmed.";}
async function errorFor(r:Response){
 const v:unknown=await r.json().catch(()=>null);
 if(v&&typeof v==="object"&&!Array.isArray(v)&&"message" in v&&
  typeof v.message==="string"&&v.message.length<301)return v.message;
 return r.status===409?"This invoice changed. Refresh before saving.":
  r.status===403?"Your current role does not allow this invoice action.":
  "This invoice action could not be confirmed. Check its original request state.";
}
const format=(v:string|null)=>{if(!v)return "Not calculated";
 try{const n=BigInt(v);return "₹"+(n/100n).toLocaleString("en-IN")+"."+
  (n%100n).toString().padStart(2,"0");}catch{return "Not calculated";}};
export function FinanceInvoiceWorkspace({canManage,canIssue,canPost,canCancel,canViewAllowance=false,canManageAllowance=false,canRequestAllowance=false,canUploadAllowanceBill=false,initialCreate=false,initialRef,dedicatedRoutes=false}:{
 canManage:boolean;canIssue:boolean;canPost:boolean;canCancel:boolean;canViewAllowance?:boolean;canManageAllowance?:boolean;canRequestAllowance?:boolean;canUploadAllowanceBill?:boolean;initialCreate?:boolean;initialRef?:string;dedicatedRoutes?:boolean}){
 const router=useRouter();
 const dedicatedEditor=initialCreate||Boolean(initialRef);
 const [rows,setRows]=useState<Invoice[]>([]);
 const [listLoading,setListLoading]=useState(false);
 const [allowanceTab,setAllowanceTab]=useState(false);
 const [allowanceVisited,setAllowanceVisited]=useState(false);
 const [dashboard,setDashboard]=useState<Dashboard|null>(null);
 const [filter,setFilter]=useState("ALL");
 const [refreshVersion,setRefreshVersion]=useState(0);
 const [years,setYears]=useState<Year[]>([]);
 const [branches,setBranches]=useState<Branch[]>([]);
 const [allowFoundation,setAllowFoundation]=useState(false);
 const [correctedInvoices,setCorrectedInvoices]=useState<CorrectedInvoice[]>([]);
 const [inventoryReceipts,setInventoryReceipts]=useState<InventoryReceiptOption[]>([]);
 const [accounts,setAccounts]=useState<Account[]>([]);
 const [active,setActive]=useState<Active|null>(null);
 const [editorOpen,setEditorOpen]=useState(initialCreate&&canManage);
 const [stage,setStage]=useState<Stage>("INFO");
 const [savedSections,setSavedSections]=useState<Partial<Record<Stage,string>>>({});
 const commandLock=useRef(false);
 const [form,setForm]=useState<Form>(empty());
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [offset,setOffset]=useState(0);
 const [exporting,setExporting]=useState(false);
 const [query,setQuery]=useState(""),[appliedQuery,setAppliedQuery]=useState("");
 const [registerFilters,setRegisterFilters]=useState({branchRef:"",from:"",to:"",paymentStatus:""});
 const [filterDraft,setFilterDraft]=useState(registerFilters);
 const updateRegisterFilter=(k:keyof typeof registerFilters,v:string)=>setFilterDraft(old=>({...old,[k]:v}));
 const listGeneration=useRef(0);
 const [nextOffset,setNextOffset]=useState<number|null>(null);
 const [pending,setPending]=useState<{key:string;url:string;method:string;body:unknown}|null>(null);
 const [protectedEligible,setProtectedEligible]=useState(false);
 const canCancelPosted=canCancel&&protectedEligible;
 useEffect(()=>{
  if(!canCancel||!editorOpen){setProtectedEligible(false);return;}
  let live=true;
  void (async()=>{
   try{
    const r=await fetch("/api/finance/invoices/cancel-eligibility",{cache:"no-store"});
    if(!r.ok)throw Error("Eligibility unavailable");
    const result=await r.json() as {canCancel?:boolean};
    if(live)setProtectedEligible(result.canCancel===true);
   }catch{if(live)setProtectedEligible(false);}
  })();
  return()=>{live=false;};
 },[canCancel,editorOpen]);
 const [cancelOpen,setCancelOpen]=useState(false);
 const [cancelYear,setCancelYear]=useState("");
 const [cancelDate,setCancelDate]=useState("");
 const [cancelReason,setCancelReason]=useState("");
 const [cancelPassword,setCancelPassword]=useState("");
 const [cancelPending,setCancelPending]=useState<{
  invoiceRef:string;key:string;body:Record<string,unknown>}|null>(null);
 const load=useCallback(async()=>{
  if(dedicatedEditor)return;
  setError("");
  setListLoading(true);
  const generation=++listGeneration.current;setError("");
  try{
   const req=await fetch("/api/finance/invoices/drafts?"+new URLSearchParams({offset:String(offset),status:filter,q:appliedQuery,...registerFilters}),{cache:"no-store"});
   if(!req.ok)throw Error(await errorFor(req));
   const value=await req.json() as {invoices?:Invoice[];nextOffset?:number|null};
   if(!Array.isArray(value.invoices))throw Error("Original invoices could not be verified.");
   if(generation===listGeneration.current){setRows(value.invoices);setNextOffset(value.nextOffset??null);}
  }catch(e){if(generation===listGeneration.current){setError(errorMessage(e));setRows([]);setNextOffset(null);}}
  finally{if(generation===listGeneration.current)setListLoading(false);}
 },[offset,filter,appliedQuery,registerFilters,dedicatedEditor]);
 useEffect(()=>{if(!allowanceTab&&!editorOpen)void load();return()=>{listGeneration.current++;};},[load,allowanceTab,editorOpen]);
 useEffect(()=>{
  let live=true;
  void (async()=>{
   try{
    const [op,ac]=await Promise.all([fetch("/api/finance/invoices/options",{cache:"no-store"}),
      fetch("/api/finance/invoices/posting-accounts",{cache:"no-store"})]);
    if(!op.ok||!ac.ok)throw Error(await errorFor(!op.ok?op:ac));
    const o=await op.json() as {years?:Year[];branches?:Branch[];allBranches?:boolean;correctedInvoices?:CorrectedInvoice[];inventoryReceipts?:InventoryReceiptOption[]};
    const a=await ac.json() as {accounts?:Account[]};
    if(!Array.isArray(o.years)||!Array.isArray(o.branches)||!Array.isArray(a.accounts))
     throw Error("Current account/branch choices are unavailable.");
    if(live){setYears(o.years);setBranches(o.branches);setAccounts(a.accounts);
     setAllowFoundation(o.allBranches===true);
     setCorrectedInvoices(o.correctedInvoices??[]);setInventoryReceipts(Array.isArray(o.inventoryReceipts)?o.inventoryReceipts:[]);}
   }catch(e){if(live)setError(errorMessage(e));}
  })();return()=>{live=false;};
 },[]);
 useEffect(()=>{
  if(dedicatedEditor||editorOpen||allowanceTab)return;
  let live=true;
  void(async()=>{
   try{
    const r=await fetch("/api/finance/invoices/dashboard",{cache:"no-store"});
    if(!r.ok)throw Error(await errorFor(r));
    const data=await r.json() as Dashboard;
    if(!data?.cards||!Array.isArray(data.monthly))throw Error("Invoice totals are unavailable.");
    if(live)setDashboard(data);
   }catch(e){if(live)setNotice(errorMessage(e));}
  })();return()=>{live=false;};
 },[refreshVersion,dedicatedEditor,editorOpen,allowanceTab]);
 async function openInvoice(ref:string){
  setBusy(true);setError("");setNotice("");
  try{
   const res=await fetch("/api/finance/invoices/drafts/"+encodeURIComponent(ref),{cache:"no-store"});
   if(!res.ok)throw Error(await errorFor(res));
   const detail=await res.json() as Detail;
   if(!detail||detail.invoiceRef!==ref||typeof detail.invoiceNumber!=="string")throw Error("Invoice details unavailable.");
   setActive({ref:detail.invoiceRef,number:detail.invoiceNumber,version:detail.version,status:detail.status});
   const i=detail.draft?.info??{},j=detail.draft?.items??{},p=detail.draft?.payment??{};
   const v=empty();const restored:Form={...v,
    financialYearRef:String(i.financialYearRef??""),branchRef:String(i.branchRef??""),
    branchVersion:typeof i.branchVersion==="number"?i.branchVersion:null,
    invoiceDate:String(i.invoiceDate??""),dueDate:String(i.dueDate??""),
    category:String(i.category??""),purpose:String(i.purpose??""),
    counterpartyName:String(i.counterpartyName??""),
    counterpartyAddress:String(i.counterpartyAddress??""),
    replacesInvoiceRef:String(i.replacesInvoiceRef??""),
    inventoryReceiptRef:String(i.inventoryReceiptRef??""),inventoryReceiptLabel:[i.inventoryReceiptNumber,i.inventorySupplierName].filter(v=>typeof v==="string").join(" · "),
    rows:Array.isArray(j.rows)?j.rows.map((r:Record<string,unknown>)=>({
     description:String(r.description??""),quantity:Number(r.quantity??1),unit:String(r.unit??""),category:String(r.category??""),
     unitRate:typeof r.unitRateMinor==="string"?(BigInt(r.unitRateMinor)/100n).toString()+
      "."+(BigInt(r.unitRateMinor)%100n).toString().padStart(2,"0"):"0.00"})):v.rows,
    tax:typeof j.taxMinor==="string"?format(j.taxMinor).replace(/^₹/,"").replaceAll(",",""):v.tax,
    charges:typeof j.chargesMinor==="string"?format(j.chargesMinor).replace(/^₹/,"").replaceAll(",",""):v.charges,
    receivableAccountRef:String(p.receivableAccountRef??""),
    incomeAccountRef:String(p.incomeAccountRef??""),
    taxAccountRef:String(p.taxAccountRef??""),
    terms:String(p.terms??v.terms),notes:String(p.notes??""),expectedPaymentMethod:String(p.expectedPaymentMethod??"")
   };setForm(restored);setSavedSections(Object.fromEntries((["INFO","ITEMS","PAYMENT"] as const).filter(s=>Boolean(detail.draft?.[s.toLowerCase() as "info"|"items"|"payment"])).map(s=>[s,JSON.stringify(payload(s,restored))])));
   setPending(null);setStage("INFO");setEditorOpen(true);return true;
  }catch(e){setError(errorMessage(e));return false;}
  finally{setBusy(false);}
 }
 useEffect(()=>{if(initialRef)void openInvoice(initialRef);},[initialRef]);
 const preview=voucherPreview(form.rows.map(x=>({quantity:String(x.quantity),unitRate:x.unitRate})),form.tax,form.charges);
 function payload(section:Stage=stage,formValue:Form=form):unknown{
  const form=formValue;
  if(section==="INFO")return {
   financialYearRef:form.financialYearRef,branchRef:form.branchRef||null,
   branchVersion:form.branchRef?form.branchVersion:null,invoiceDate:form.invoiceDate,
   dueDate:form.dueDate,category:form.category,purpose:form.purpose,
   counterpartyName:form.counterpartyName,counterpartyAddress:form.counterpartyAddress||null,
   replacesInvoiceRef:form.replacesInvoiceRef||null,inventoryReceiptRef:form.inventoryReceiptRef||null};
  if(section==="ITEMS")return {rows:form.rows,tax:form.tax,charges:form.charges};
  return {receivableAccountRef:form.receivableAccountRef,
   incomeAccountRef:form.incomeAccountRef,taxAccountRef:form.taxAccountRef||null,
   terms:form.terms,notes:form.notes||null,...(form.expectedPaymentMethod?{expectedPaymentMethod:form.expectedPaymentMethod}:{})};
 }
 async function command(url:string,method:"POST"|"PATCH",body:Record<string,unknown>,
   action:"SAVE"|"WORKFLOW"){
  if(busy||pending||commandLock.current)return;
  commandLock.current=true;const key=crypto.randomUUID();
  const data={...body,requestKey:key};
  setPending({key,url,method,body:data});setBusy(true);setError("");setNotice("");
  try{
   const res=await fetch(url,{method,headers:{"Content-Type":"application/json"},body:JSON.stringify(data)});
   if(!res.ok){if(res.status===400||res.status===403)setPending(null);throw Error(await errorFor(res));}
   const result=await res.json() as {confirmed?:boolean;status?:string;
    invoiceRef?:string;invoiceNumber?:string;version?:number};
   if(!result.confirmed)throw Error("The original invoice command remains unconfirmed.");
   if(action==="SAVE"&&(!result.invoiceRef||!result.invoiceNumber||!result.version))throw Error("Save confirmed but invoice identity is unavailable. Check the original request.");
   setPending(null);setNotice("Original invoice status: "+result.status+". Approval, posting and payment are separate.");
   if(action==="SAVE"&&result.invoiceRef&&result.invoiceNumber&&result.version){
    setActive({ref:result.invoiceRef,number:result.invoiceNumber,version:result.version,status:result.status??"DRAFT"});setSavedSections(old=>({...old,[String(body.stage)]:JSON.stringify(body.data)}));}
   else if(active)setActive({...active,status:result.status??active.status});
   void load();
  }catch(e){setError(errorMessage(e));}
  finally{commandLock.current=false;setBusy(false);}
 }
 async function checkPending(){
  if(!pending||busy)return;
  setBusy(true);setError("");
  try{
   const base=pending.url.includes("/drafts")?"draft-commands":"workflow-commands";
   const res=await fetch("/api/finance/invoices/"+base+"/"+pending.key,{cache:"no-store"});
   if(!res.ok)throw Error(await errorFor(res));
   const result=await res.json() as {confirmed?:boolean;status?:string;invoiceRef?:string};
   if(result.confirmed){const ref=result.invoiceRef??active?.ref;if(!ref)throw Error("Original request confirmed but invoice identity is unavailable. Check again.");if(await openInvoice(ref)){setNotice("Original operation confirmed: "+result.status);void load();}}
   else setError("The previous operation remains unconfirmed. Retry only its original request.");
  }catch(e){setError(errorMessage(e));}
  finally{setBusy(false);}
 }
 const sectionSaved=(s:Stage)=>savedSections[s]===JSON.stringify(payload(s));
 const allSectionsSaved=(["INFO","ITEMS","PAYMENT"] as const).every(sectionSaved);
 function saveStage(section:Stage){
  if(section==="REVIEW")return;
  const ref=active?.ref;
  void command(ref?"/api/finance/invoices/drafts/"+ref+"/stages":
   "/api/finance/invoices/drafts",ref?"PATCH":"POST",{
   stage:section,data:payload(section),...(ref?{expectedVersion:active?.version}:{})
  },"SAVE");
 }
 async function cancelPosted(command:{invoiceRef:string;key:string;body:Record<string,unknown>}){
  if(busy)return;
  setBusy(true);setError("");setNotice("");setCancelPending(command);
  try{
   const r=await fetch("/api/finance/invoices/"+command.invoiceRef+"/cancel-posted",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({...command.body,requestKey:command.key})});
   if(!r.ok)throw Error(await errorFor(r));
   const data=await r.json() as {confirmed?:boolean;status?:string};
   if(!data.confirmed||data.status!=="REVERSED")
    throw Error("The original invoice cancellation could not be confirmed.");
   setCancelPending(null);setCancelOpen(false);setCancelPassword("");
   setActive(old=>old&&old.ref===command.invoiceRef?{...old,status:"REVERSED"}:old);
   setNotice("Posted but unissued invoice corrected by one immutable linked reversal.");
   void load();
  }catch(e){setError(errorMessage(e));}
  finally{setBusy(false);}
 }
 async function checkCancellation(){
  if(!cancelPending||busy)return;
  setBusy(true);setError("");
  try{
   const r=await fetch("/api/finance/invoices/cancel-commands/"+cancelPending.key,
    {cache:"no-store"});
   if(!r.ok)throw Error(await errorFor(r));
   const status=await r.json() as {confirmed?:boolean;status?:string};
   if(status.confirmed&&status.status==="REVERSED"){
    setCancelPending(null);setCancelOpen(false);setCancelPassword("");
    setActive(old=>old&&old.ref===cancelPending.invoiceRef?{...old,status:"REVERSED"}:old);
    setNotice("Original invoice offset was confirmed.");void load();
   }else setNotice("No completed original cancellation found. Retry its same request only.");
  }catch(e){setError(errorMessage(e));}
  finally{setBusy(false);}
 }
 function workflow(name:"submit"|"reconcile"|"post"|"issue"){
  if(!active||name==="submit"&&!allSectionsSaved)return;
  void command("/api/finance/invoices/"+active.ref+"/"+name,"POST",
   name==="submit"?{expectedVersion:active.version}:
   {},"WORKFLOW");
 }
 async function exportRegister(){if(exporting||listLoading)return;setExporting(true);setNotice("");try{const data=await collectRegisterRows<Invoice>(async offset=>{const r=await fetch("/api/finance/invoices/drafts?"+new URLSearchParams({offset:String(offset),status:filter,q:appliedQuery,...registerFilters}),{cache:"no-store"});if(!r.ok)throw Error(await errorFor(r));const p=await r.json();return {rows:p.invoices,nextOffset:p.nextOffset};});downloadRegisterCsv("CareGanga-invoices.csv",["Invoice","Date","Due date","Counterparty","Category","Total (minor units)","Verified receipts (minor units)","Status","Receipt status"],data,v=>[v.invoiceNumber,v.invoiceDate,v.dueDate,v.counterpartyName,v.category,v.totalMinor,v.receivedMinor,v.status,v.paymentStatus]);setNotice("Filtered invoice register exported.");}catch(e){setNotice(errorMessage(e));}finally{setExporting(false);}}
 return <>{!dedicatedEditor&&<div className="cg-fin-toolbar-actions" role="group" aria-label="Invoices and allowances">
  <button type="button" className={!allowanceTab?"primary":undefined} aria-pressed={!allowanceTab} onClick={()=>setAllowanceTab(false)}>Invoices &amp; Receipts</button>
  {(canViewAllowance||canManageAllowance)&&<button type="button" className={allowanceTab?"primary":undefined} aria-pressed={allowanceTab} disabled={busy||editorOpen||Boolean(pending)||Boolean(cancelPending)} onClick={()=>{setAllowanceVisited(true);setAllowanceTab(true);}}>Employee Allowance Requests</button>}
 </div>}
 {!dedicatedEditor&&(canViewAllowance||canManageAllowance)&&allowanceVisited&&<div hidden={!allowanceTab}>{canManageAllowance&&<FinanceClaimManagementWorkspace allowanceMode/>}{canViewAllowance&&<FinanceExpenseClaimWorkspace allowanceMode canView={canViewAllowance} canCreate={canRequestAllowance} canUploadBill={canUploadAllowanceBill}/>}</div>}
 <div hidden={allowanceTab}><section className="cg-fin-manual cg-invoice-reference">
  <div className="cg-fin-toolbar"><div><h1>{dedicatedEditor?(initialCreate?"Create Invoice":"Invoice Details"):"Invoices, Receipts & Staff Allowances"}</h1>
   <p>Original Foundation financial invoices. Approved, posted, issued and paid are different states.</p>
  </div><div className="cg-fin-toolbar-actions">{!dedicatedEditor&&<button type="button" disabled={busy||listLoading} onClick={()=>{setRefreshVersion(n=>n+1);void load();}}>Refresh</button>}{canManage&&!editorOpen&&!dedicatedEditor&&<button className="primary" type="button" disabled={busy||Boolean(pending)||Boolean(cancelPending)} onClick={()=>{if(dedicatedRoutes)router.push("/admin/finance/invoices/new");else{setActive(null);setForm(empty());setSavedSections({});setStage("INFO");setEditorOpen(true);}}}>+ Create Invoice</button>}{(editorOpen||dedicatedEditor)&&<button type="button" disabled={busy||Boolean(pending)||Boolean(cancelPending)} onClick={()=>{if(dedicatedEditor)router.push("/admin/finance/invoices");else{setEditorOpen(false);setActive(null);}}}>Back to Invoices</button>}</div></div>
  {notice&&<p role="status" className="cg-fin-notice">{notice}</p>}
  {error&&<p role="alert" className="cg-fin-notice">{error}</p>}
  {pending&&<div className="cg-fin-card"><p>The previous invoice operation is unconfirmed.
   Check the original request before submitting another financial action.</p>
   <button type="button" disabled={busy} onClick={()=>void checkPending()}>Check existing request</button>
  </div>}
  {initialRef&&!editorOpen&&!error&&<p role="status">Loading invoice details…</p>}
  {initialRef&&!editorOpen&&error&&<button type="button" disabled={busy} onClick={()=>void openInvoice(initialRef)}>Retry</button>}
  {!dedicatedEditor&&!editorOpen&&dashboard&&<div className="cg-fin-voucher-dashboard cg-invoice-dashboard">
   <div className="cg-fin-voucher-tiles">
    {[
      {title:"Total invoices",value:String(dashboard.cards.total)},
      {title:"Total invoice face value",value:format(dashboard.cards.faceValueMinor)},
      {title:"Pending verification",value:String(dashboard.cards.pending)},
      {title:"Posted / issued",value:dashboard.cards.postedOrIssued===undefined?"Unavailable":String(dashboard.cards.postedOrIssued)},
      {title:"Rejected invoices",value:String(dashboard.cards.rejected)},
      {title:"Created in last 24 hours",value:dashboard.cards.createdLast24h===undefined?"Unavailable":String(dashboard.cards.createdLast24h)}
    ].map((x,i)=><div className="cg-fin-voucher-tile" key={x.title}><span aria-hidden="true" className="cg-fin-reference-metric-symbol" data-color={i}>{["▤","₹","◷","✓","⊗","↗"][i]}</span>
     <div><p className="cg-fin-tile-label">{x.title}</p><strong>{x.value}</strong></div>
    </div>)}
   </div>
   <details className="cg-fin-voucher-chart cg-invoice-trend"><summary>Additional invoice totals & monthly trend</summary><div className="cg-fin-voucher-tiles">{[["Drafts",dashboard.cards.drafts],["Approved / posted",dashboard.cards.approved],["Issued",dashboard.cards.issued],["Returned",dashboard.cards.returned],["Fully paid (verified)",dashboard.cards.paidVerified],["Partially paid",dashboard.cards.partiallyPaid],["Issued value",format(dashboard.cards.issuedMinor)],["Verified bank collection",format(dashboard.cards.receivedVerifiedMinor)]].map(([label,value])=><div className="cg-fin-voucher-tile" key={label}><div><p>{label}</p><strong>{value}</strong></div></div>)}</div>
    <article>
      <div className="cg-fin-month-bars" role="img" aria-label="Actual monthly invoice count">
       {dashboard.monthly.map(m=><div key={m.month} className="cg-fin-month">
        <span style={{height:Math.max(4,100*m.count/
          Math.max(1,...dashboard.monthly.map(v=>v.count)))+"%"}}
         title={m.month+": "+m.count+" invoices"}/>
        <small>{m.month.slice(5)}</small>
       </div>)}
      </div>
    </article>
   </details>
   <p className="cg-fin-help">{dashboard.explanation}</p>
  </div>}
  {canManage&&editorOpen&&<section className="cg-fin-card cg-fin-invoice-editor">
   <div className="cg-fin-toolbar"><h3>{active?active.number:"Create invoice"}</h3>
    <button type="button" disabled={busy||Boolean(pending)} onClick={()=>{
     if(initialRef){router.push("/admin/finance/invoices/new");return;}setActive(null);setForm(empty());setSavedSections({});setStage("INFO");setNotice("");setError("");}}>
     New invoice</button></div>
   <div className="cg-invoice-reference-steps">
    {(["INFO","ITEMS","PAYMENT","REVIEW"] as Stage[]).map((s,i)=><button key={s}
     type="button" aria-current={s===stage?"step":undefined} data-done={s!=="REVIEW"&&sectionSaved(s)} onClick={()=>{setStage(s);document.getElementById("cg-invoice-section-"+s)?.scrollIntoView({block:"start",behavior:"smooth"});}}>
     <b>{i+1}</b> {s==="INFO"?"Invoice Information":s==="ITEMS"?"Items & Amount":s==="PAYMENT"?"Payment & Tax":"Review & Submit"}</button>)}
   </div>
   <div className="cg-fin-invoice-layout"><fieldset className="cg-fin-form cg-fin-invoice-form" data-stage={stage} disabled={busy||Boolean(pending)||Boolean(cancelPending)||!!active&&!["DRAFT","RETURNED"].includes(active.status)}>
    <section id="cg-invoice-section-INFO" className="cg-invoice-section"><h3><b>1</b> Invoice Information</h3><div className="cg-invoice-section-fields">
     <label className="cg-fin-field">Financial year<select value={form.financialYearRef}
      onChange={e=>setForm(v=>({...v,financialYearRef:e.target.value}))}>
      <option value="">Select current year</option>
      {years.filter(y=>y.status==="OPEN").map(y=><option key={y.yearRef} value={y.yearRef}>{y.name}</option>)}
     </select></label>
     <label className="cg-fin-field">Branch<select value={form.branchRef}
      onChange={e=>{const branch=branches.find(b=>b.branchRef===e.target.value);
       setForm(v=>({...v,branchRef:branch?.branchRef??"",branchVersion:branch?.version??null,
        replacesInvoiceRef:"",inventoryReceiptRef:"",inventoryReceiptLabel:""}));}}>
      {allowFoundation?<option value="">Foundation (no branch)</option>:
       <option value="">Select assigned branch</option>}
      {branches.map(b=><option key={b.branchRef} value={b.branchRef}>{b.name}</option>)}
     </select></label>
     {(Boolean(form.replacesInvoiceRef)||correctedInvoices.some(v=>v.branchRef===(form.branchRef||null)))&&
      <label className="cg-fin-field">Replaces credited invoice (optional)
       <select value={form.replacesInvoiceRef} onChange={e=>
        setForm(v=>({...v,replacesInvoiceRef:e.target.value}))}>
        <option value="">New invoice — not a correction</option>
        {form.replacesInvoiceRef&&!correctedInvoices.some(v=>v.invoiceRef===form.replacesInvoiceRef)&&
         <option value={form.replacesInvoiceRef}>Previously linked corrected invoice</option>}
        {correctedInvoices.filter(v=>v.branchRef===(form.branchRef||null))
         .map(v=><option key={v.invoiceRef} value={v.invoiceRef}>
          {v.invoiceNumber} · {v.counterpartyName}</option>)}
       </select></label>}
     { (form.inventoryReceiptRef||inventoryReceipts.some(v=>v.branchRef===(form.branchRef||null)))&&<label className="cg-fin-field">Confirmed inventory receipt (optional)
       <select value={form.inventoryReceiptRef} onChange={e=>{const v=inventoryReceipts.find(x=>x.receiptRef===e.target.value);setForm(f=>({...f,inventoryReceiptRef:e.target.value,inventoryReceiptLabel:v?v.receiptNumber+" · "+v.supplierName:""}));}}>
        <option value="">No stock receipt link</option>{form.inventoryReceiptRef&&!inventoryReceipts.some(x=>x.receiptRef===form.inventoryReceiptRef)&&<option value={form.inventoryReceiptRef}>{form.inventoryReceiptLabel||"Previously linked receipt"}</option>}
        {inventoryReceipts.filter(v=>v.branchRef===(form.branchRef||null)).map(v=><option key={v.receiptRef} value={v.receiptRef}>{v.receiptNumber} · {v.supplierName} · {v.date}</option>)}
       </select><small>Source reference only. This does not create a supplier payable or change stock.</small></label>}
     {([["invoiceDate","Invoice date"],["dueDate","Due date"]] as const)
      .map(([field,label])=><label className="cg-fin-field" key={field}>{label}
       <input type="date" value={form[field]}
        onChange={e=>setForm(v=>({...v,[field]:e.target.value}))}/></label>)}
     {([["category","Invoice category"],["purpose","Purpose"],["counterpartyName","Customer / organization"],["counterpartyAddress","Address (optional)"]] as const)
      .map(([field,label])=><label className="cg-fin-field" key={field}>{label}
       {field==="purpose"?<textarea rows={3} maxLength={500} value={form[field]} onChange={e=>setForm(v=>({...v,[field]:e.target.value}))}/>:<input maxLength={field==="counterpartyAddress"?250:field==="category"?80:150} value={form[field]} onChange={e=>setForm(v=>({...v,[field]:e.target.value}))}/>}</label>)}
    </div>{(!active||["DRAFT","RETURNED"].includes(active.status))&&<button className="primary cg-invoice-section-save" type="button" onClick={()=>saveStage("INFO")}>{sectionSaved("INFO")?"Saved · Update information":"Save invoice information"}</button>}</section>
    <section id="cg-invoice-section-ITEMS" className="cg-invoice-section"><h3><b>2</b> Invoice Items &amp; Amount</h3>
     <AdminDataTable label="Invoice items"><thead><tr><th>#</th><th>Description</th><th>Category</th><th>Unit</th><th>Quantity</th><th>Unit price (₹)</th><th>Amount (₹)</th><th>Action</th></tr></thead><tbody>{form.rows.map((line,i)=><tr key={i}><td>{i+1}</td><td>
      <label className="cg-fin-field">Item description
       <input maxLength={180} value={line.description} onChange={e=>setForm(v=>({
        ...v,rows:v.rows.map((r,j)=>j===i?{...r,description:e.target.value}:r)}))}/></label>
      </td><td><input aria-label={"Item "+(i+1)+" category"} maxLength={80} value={line.category??""} onChange={e=>setForm(v=>({...v,rows:v.rows.map((r,j)=>j===i?{...r,category:e.target.value}:r)}))}/></td><td><input aria-label={"Item "+(i+1)+" unit"} maxLength={40} value={line.unit??""} onChange={e=>setForm(v=>({...v,rows:v.rows.map((r,j)=>j===i?{...r,unit:e.target.value}:r)}))}/></td><td><label className="cg-fin-field">Quantity
       <input type="number" min={1} max={1000000} value={line.quantity}
        onChange={e=>setForm(v=>({...v,rows:v.rows.map((r,j)=>j===i?
         {...r,quantity:Number(e.target.value)}:r)}))}/></label>
      </td><td><label className="cg-fin-field">Final unit rate after discount (₹)
       <input inputMode="decimal" value={line.unitRate} onChange={e=>setForm(v=>({
        ...v,rows:v.rows.map((r,j)=>j===i?{...r,unitRate:e.target.value}:r)}))}/></label>
      </td><td>{(()=>{const amount=voucherPreview([{quantity:String(line.quantity),unitRate:line.unitRate}],"0","0").total;return amount===null?"—":format(String(amount));})()}</td><td><button type="button" disabled={form.rows.length===1}
       onClick={()=>setForm(v=>({...v,rows:v.rows.filter((_,j)=>i!==j)}))}>Remove item</button>
     </td></tr>)}</tbody></AdminDataTable>
     <button type="button" disabled={form.rows.length>=40} onClick={()=>
      setForm(v=>({...v,rows:[...v.rows,{description:"",quantity:1,unitRate:"0.00"}]}))}>
      Add item</button>
     {(["tax","charges"] as const).map(k=><label className="cg-fin-field" key={k}>
      {k==="tax"?"Tax in rupees":"Other charges in rupees"}
      <input inputMode="decimal" value={form[k]}
       onChange={e=>setForm(v=>({...v,[k]:e.target.value}))}/></label>)}
    {(!active||["DRAFT","RETURNED"].includes(active.status))&&<button className="primary cg-invoice-section-save" type="button" disabled={!active||!sectionSaved("INFO")} onClick={()=>saveStage("ITEMS")}>{sectionSaved("ITEMS")?"Saved · Update items":"Save items & amount"}</button>}</section>
    <section id="cg-invoice-section-PAYMENT" className="cg-invoice-section"><h3><b>3</b> Payment &amp; Tax Details</h3><div className="cg-invoice-section-fields">
     {(["receivableAccountRef","incomeAccountRef","taxAccountRef"] as const).map(key=>{
      const category=key==="receivableAccountRef"?"ASSET":
       key==="incomeAccountRef"?"INCOME":"LIABILITY";
      return <label className="cg-fin-field" key={key}>
       {key==="receivableAccountRef"?"Receivable account":
        key==="incomeAccountRef"?"Income account":"Tax liability account (only if tax)"}
       <select value={form[key]} onChange={e=>setForm(v=>({...v,[key]:e.target.value}))}>
        <option value="">{key==="taxAccountRef"?"No separate tax liability":"Select active account"}</option>
        {accounts.filter(a=>a.category===category).map(a=>
         <option key={a.accountRef} value={a.accountRef}>{a.code} · {a.name}</option>)}
       </select></label>;
     })}
     <label className="cg-fin-field">Expected payment method<select value={form.expectedPaymentMethod} onChange={e=>setForm(v=>({...v,expectedPaymentMethod:e.target.value}))}><option value="">Not specified</option>{[["BANK_TRANSFER","Bank transfer"],["UPI","UPI"],["CASH","Cash"],["CHEQUE","Cheque"],["OTHER","Other"]].map(([v,l])=><option key={v} value={v}>{l}</option>)}</select><small>Preference only, not proof of payment.</small></label>
     <label className="cg-fin-field">Payment terms
      <textarea value={form.terms} maxLength={300}
       onChange={e=>setForm(v=>({...v,terms:e.target.value}))}/></label>
     <label className="cg-fin-field">Notes
      <textarea value={form.notes} maxLength={500}
       onChange={e=>setForm(v=>({...v,notes:e.target.value}))}/></label>
    </div>{(!active||["DRAFT","RETURNED"].includes(active.status))&&<button className="primary cg-invoice-section-save" type="button" disabled={!active||!sectionSaved("INFO")||!sectionSaved("ITEMS")} onClick={()=>saveStage("PAYMENT")}>{sectionSaved("PAYMENT")?"Saved · Update payment":"Save payment details"}</button>}</section>
    <section id="cg-invoice-section-REVIEW" className="cg-invoice-section"><h3><b>4</b> Review &amp; Approval Workflow</h3><div className="cg-invoice-workflow"><span>Draft</span><span>Independent review</span><span>Finance posting</span><span>Issue PDF</span></div>
     <h4>Review original invoice draft before submission</h4>
     <p><strong>Customer / organization:</strong> {form.counterpartyName||"Not entered"}</p>{form.inventoryReceiptRef&&<p><strong>Inventory receipt:</strong> {form.inventoryReceiptLabel||"Previously linked receipt"}</p>}
     <p><strong>Category / purpose:</strong> {form.category||"Not entered"} · {form.purpose||"Not entered"}</p>
     <p><strong>Invoice date / due:</strong> {form.invoiceDate||"Not entered"} · {form.dueDate||"Not entered"}</p>
     <p><strong>Item lines:</strong> {form.rows.length}. Enter the final agreed unit rate (including any discount). Tax and totals are recalculated and frozen by Finance.</p>
     <p><strong>Payment terms:</strong> {form.terms||"Not entered"}</p><p><strong>Expected payment:</strong> {form.expectedPaymentMethod.replaceAll("_"," ")||"Not specified"}</p><ul>{form.rows.map((r,i)=><li key={i}>{r.description||"Unspecified item"} · {r.quantity} {r.unit??""}{r.category?" · "+r.category:""}</li>)}</ul>
     <p className="cg-fin-help">Save the Information, Items and Payment stages first.
      Submission creates an immutable review case; approval, journal posting, PDF issuance and received payment remain separate.</p>
    </section>
   </fieldset><aside className="cg-fin-invoice-side"><section className="cg-fin-rail-card"><h3>Invoice Summary</h3><dl>{[["Invoice number",active?.number??"Assigned on save"],["Status",active?.status??"Unsaved"],["Customer",form.counterpartyName||"Not entered"],["Invoice date",form.invoiceDate||"Not entered"],["Due date",form.dueDate||"Not entered"]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section><section className="cg-fin-rail-card"><h3>Items & Amount</h3><dl>{[["Subtotal",preview.gross],["Tax",preview.taxMinor],["Other charges",preview.chargesMinor],["Total",preview.total]].map(([label,value])=><div key={String(label)}><dt>{String(label)}</dt><dd>{value===null?"Not calculated":format(String(value))}</dd></div>)}</dl><p className="cg-fin-help">Preview only. Finance validates and freezes the original amounts.</p></section><section className="cg-fin-rail-card"><h3>Payment Terms</h3><p>{form.terms||"Not entered"}</p>{form.notes&&<p>{form.notes}</p>}</section></aside></div>
   <div className="cg-fin-toolbar-actions">
    {active?.status==="DRAFT"&&<><button className="primary" disabled={busy||Boolean(pending)||!allSectionsSaved} type="button" onClick={()=>workflow("submit")}>Submit for Approval</button>{!allSectionsSaved&&<small>Save all three sections before submitting.</small>}</>}
    {active?.status==="SUBMITTED"&&<button type="button" disabled={busy||Boolean(pending)}
      onClick={()=>workflow("reconcile")}>Check original protected reviewer decision</button>}
    {active?.status==="APPROVED"&&canPost&&<button className="primary" type="button"
      disabled={busy||Boolean(pending)} onClick={()=>workflow("post")}>Post balanced invoice accrual</button>}
    {active?.status==="POSTED"&&canIssue&&<button className="primary" type="button"
      disabled={busy||Boolean(pending)||Boolean(cancelPending)} onClick={()=>workflow("issue")}>Issue protected PDF</button>}
    {active?.status==="POSTED"&&canCancelPosted&&<button type="button"
      disabled={busy||Boolean(pending)||Boolean(cancelPending)}
      onClick={()=>{setCancelOpen(true);setCancelYear("");setCancelDate("");
       setCancelReason("");setCancelPassword("");}}>
     Reverse unissued posted invoice</button>}
   </div>
   {active?.status==="REVERSED"&&<p role="status" className="cg-fin-notice">
     This posted invoice was reversed before issue. The original journal remains in the audit ledger.
    </p>}
    {active&&["ISSUED","CREDITED"].includes(active.status)&&<InvoiceDocumentLink refId={active.ref}/>}
   {active&&["ISSUED","CREDITED"].includes(active.status)&&<FinanceInvoiceReceiptTools invoiceRef={active.ref} canPost={canPost&&active.status==="ISSUED"} canIssue={canIssue&&active.status==="ISSUED"}/>}
   {active&&["ISSUED","CREDITED"].includes(active.status)&&<FinanceInvoiceAdjustmentTools invoiceRef={active.ref} canManage={canManage} canReview={canCancelPosted} onCredited={()=>{setActive(v=>v?{...v,status:"CREDITED"}:v);void load();}}/>}
  </section>}
  {cancelOpen&&active?.status==="POSTED"&&canCancelPosted&&<div className="drawer-backdrop" role="presentation">
   <section role="dialog" aria-modal="true" aria-labelledby="cg-invoice-cancel-title"
    className="role-drawer cg-fin-drawer">
    <div className="cg-fin-drawer-header"><div><p>Finance / Protected Invoice Correction</p>
     <h2 id="cg-invoice-cancel-title">Reverse posted, unissued invoice</h2></div>
     <button type="button" disabled={busy||Boolean(cancelPending)}
      onClick={()=>setCancelOpen(false)}>Close</button></div>
    <p className="cg-fin-description">Only an independently approved posted invoice with no PDF
     issue or bank collection can be corrected here. This leaves the original journal immutable;
     issued credit notes and refunds require a different authorized workflow.</p>
    <label className="cg-fin-field">Correction financial year
     <select value={cancelYear} onChange={e=>setCancelYear(e.target.value)}>
      <option value="">Choose open financial year</option>
      {years.filter(y=>y.status==="OPEN").map(y=><option key={y.yearRef}
       value={y.yearRef}>{y.name}</option>)}
     </select></label>
    <label className="cg-fin-field">Correction posting date
     <input type="date" value={cancelDate} onChange={e=>setCancelDate(e.target.value)}/></label>
    <label className="cg-fin-field">Business reason (12–300 characters)
     <textarea minLength={12} maxLength={300} rows={3} value={cancelReason}
      onChange={e=>setCancelReason(e.target.value)}/></label>
    <label className="cg-fin-field">Current independent reviewer password
     <input type="password" autoComplete="current-password" value={cancelPassword}
      onChange={e=>setCancelPassword(e.target.value)}/></label>
    <button type="button" className="primary" disabled={busy||Boolean(cancelPending)||
      !cancelYear||!cancelDate||cancelReason.trim().length<12||cancelPassword.length<8}
     onClick={()=>void cancelPosted({invoiceRef:active.ref,key:crypto.randomUUID(),
      body:{financialYearRef:cancelYear,postingDate:cancelDate,
       reason:cancelReason,currentPassword:cancelPassword}})}>
     Post protected exact invoice reversal</button>
    {cancelPending&&<div className="cg-fin-pending" role="status">
     <p>Correction result uncertain. Check the original request before retrying.</p>
     <button type="button" disabled={busy} onClick={()=>void checkCancellation()}>
      Check original cancellation</button>
     <button type="button" disabled={busy}
      onClick={()=>void cancelPosted(cancelPending)}>Retry same request</button>
    </div>}
   </section>
  </div>}
  {!dedicatedEditor&&(!editorOpen||!canManage)&&<div className="cg-fin-toolbar-actions" role="group" aria-label="Invoice status tabs">
   {[
    ["ALL","All"],["DRAFT","Drafts"],["SUBMITTED","Pending Verification"],
    ["APPROVED","Approved"],["POSTED","Posted"],
    ["ISSUED","Issued"],["CREDITED","Credited"],["REVERSED","Reversed before issue"],
    ["REJECTED","Rejected"],["RETURNED","Returned"]
   ].map(([key,label])=><button type="button" key={key}
     aria-current={filter===key?"page":undefined}
     onClick={()=>{setFilter(key);setOffset(0);}}>{label}</button>)}
  </div>}
  {!dedicatedEditor&&(!editorOpen||!canManage)&&<details open className="cg-fin-reference-filter-card"><summary>Search &amp; Filter Controls</summary><form className="cg-fin-filters" onSubmit={e=>{e.preventDefault();setOffset(0);setAppliedQuery(query.trim());setRegisterFilters({...filterDraft});}}><label className="cg-fin-field">Branch<select value={filterDraft.branchRef} onChange={e=>updateRegisterFilter("branchRef",e.target.value)}><option value="">All permitted branches</option>{branches.map(b=><option key={b.branchRef} value={b.branchRef}>{b.name}</option>)}</select></label>{(["from","to"] as const).map(k=><label className="cg-fin-field" key={k}>{k==="from"?"Invoice date from":"Invoice date to"}<input type="date" value={filterDraft[k]} onChange={e=>updateRegisterFilter(k,e.target.value)}/></label>)}<label className="cg-fin-field">Verified receipt status<select value={filterDraft.paymentStatus} onChange={e=>updateRegisterFilter("paymentStatus",e.target.value)}><option value="">All</option><option value="UNPAID">Unpaid</option><option value="PARTIAL">Partially paid</option><option value="PAID">Paid</option></select></label><label className="cg-fin-field">Search invoices<input type="search" maxLength={80} value={query} onChange={e=>setQuery(e.target.value)}/></label><div className="cg-fin-toolbar-actions"><button type="submit" className="primary">Search</button><button type="button" onClick={()=>{setOffset(0);setQuery("");setAppliedQuery("");setFilter("ALL");setRegisterFilters({branchRef:"",from:"",to:"",paymentStatus:""});setFilterDraft({branchRef:"",from:"",to:"",paymentStatus:""});}}>Reset</button></div></form></details>}
  {!dedicatedEditor&&(!editorOpen||!canManage)&&<div className="cg-fin-table-wrap"><div className="cg-fin-toolbar"><h3>Invoice Register</h3><button type="button" disabled={listLoading||exporting} onClick={()=>void exportRegister()}>{exporting?"Exporting…":"Export"}</button></div>{listLoading&&<p role="status" className="cg-module-loading">Loading invoice register…</p>}
   <AdminDataTable label="Invoice register" empty={!rows.length&&!error&&!listLoading} emptyMessage="No invoices match the selected filters."><thead><tr><th>Invoice</th><th>Date</th><th>Due date</th><th>Counterparty</th><th>Category</th>
    <th>Total</th><th>Verified receipts</th><th>Invoice status</th><th>Payment status</th><th>Action</th></tr></thead><tbody>
    {rows.map(v=><tr key={v.invoiceRef}><td>{v.invoiceNumber}</td><td>{v.invoiceDate??"Draft"}</td><td>{v.dueDate??"—"}</td>
     <td>{v.counterpartyName??"Not yet submitted"}</td><td>{v.category??"—"}</td>
     <td>{format(v.totalMinor)}</td><td>{format(v.receivedMinor??null)}</td><td><AdminStatus tone={v.status==="REJECTED"?"danger":v.status==="ISSUED"||v.status==="POSTED"?"success":v.status==="DRAFT"||v.status==="RETURNED"?"warning":"info"}>{v.status.replaceAll("_"," ")}</AdminStatus></td><td>{v.paymentStatus==="NOT_APPLICABLE"?"—":v.paymentStatus?.replaceAll("_"," ")??"Unavailable"}</td>
     <td><button type="button" disabled={busy||Boolean(pending)||Boolean(cancelPending)} onClick={()=>{if(dedicatedRoutes)router.push("/admin/finance/invoices/"+encodeURIComponent(v.invoiceRef));else void openInvoice(v.invoiceRef);}}>View</button></td></tr>)}
   </tbody></AdminDataTable>
   <AdminTablePagination offset={offset} count={rows.length} pageSize={40} nextOffset={nextOffset} busy={busy||listLoading} onPage={setOffset}/>
  </div>}
  {editorOpen&&!canManage&&active&&<article className="cg-fin-card"><h3>{active.number}</h3><p>{active.status}</p><p>{form.counterpartyName} · {form.invoiceDate}</p><p>{form.purpose}</p>{["ISSUED","CREDITED"].includes(active.status)&&<InvoiceDocumentLink refId={active.ref}/>}</article>}
 </section></div></>;
}
function InvoiceDocumentLink({refId}:{refId:string}){
 const [documentRef,setDocumentRef]=useState("");
 const [status,setStatus]=useState("");
 useEffect(()=>{
  let active=true;
  void(async()=>{
   const r=await fetch("/api/finance-invoice-documents/invoices/"+refId+"/status",{cache:"no-store"});
   if(r.ok){const v=await r.json() as {documentRef?:string;status?:string};
    if(active){setDocumentRef(v.documentRef??"");setStatus(v.status??"");}}
  })();return()=>{active=false;};
 },[refId]);
 return <div>{status==="ISSUED"&&documentRef?
  <a href={"/api/finance-invoice-documents/files/"+documentRef+"/download"}>Download protected invoice PDF</a>:
  <p>Private invoice document status cannot be confirmed. Check document issuance.</p>}</div>;
}
