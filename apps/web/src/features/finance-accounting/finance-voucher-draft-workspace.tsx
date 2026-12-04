"use client";
import {FormEvent,useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import {useRouter} from "next/navigation";
import {FinanceVoucherSubmissionTools,type VoucherWorkflowRow} from "./finance-voucher-submission-tools";
import {FinanceVoucherPaymentTools} from "./finance-voucher-payment-tools";
import {FinanceVoucherDashboard} from "./finance-voucher-dashboard";
import {voucherPreview} from "../../../../../packages/api-contracts/src/finance-preview";

type Year={yearRef:string;name:string;startOn:string;endOn:string;status:string};
type Branch={branchRef:string;name:string;code:string;version:number};
type Voucher=VoucherWorkflowRow&{type:string;postingDate:string;
 payeeName:string;purpose:string;totalMinor:string;version:number;projectLabel?:string|null;expenseCategory?:string|null};
type Item={description:string;quantity:string;unitRate:string;unit:string};
type ClaimOption={claimRef:string;claimNumber:string;version:number;category:string;purpose:string;amountMinor:string};
type VoucherEmployee={name:string;employeeCode:string;department:string|null;designation:string};
type ProjectChoice={value:string;label:string;branchRef:string|null;code?:string};
type Detail={voucherRef:string;voucherNumber:string;version:number;status:string;
 header:{preparedByEmployee?:{name:string;employeeCode:string;department:string|null;designation:string};details?:{vendorType?:string;gstNumber?:string;vendorAddress?:string;referenceNumber?:string;invoiceNumber?:string;referenceDate?:string;remarks?:string;taxPercent?:string};financialYearRef?:string;branchRef?:string|null;type?:string;projectRef?:string|null;projectLabel?:string|null;
  postingDate?:string;payeeName?:string;purpose?:string;paymentAccountRef?:string|null;
  debitAccountRef?:string|null;creditAccountRef?:string|null;
  expenseClaimRef?:string|null;expenseClaimVersion?:number|null};
 lines:{description:string;quantity:number;unitRateMinor:string;unit?:string;lineTotalMinor:string}[];
 taxMinor:string;chargesMinor:string;grossMinor:string;totalMinor:string};
type Pending={key:string;path:string;method:"POST"|"PATCH";payload:Record<string,unknown>};
function money(minor:string){
 try{const n=BigInt(minor),abs=n<0n?-n:n;
  return (n<0n?"−":"")+"₹"+(abs/100n).toLocaleString("en-IN")+"."+
   (abs%100n).toString().padStart(2,"0");}
 catch{return "Amount unavailable";}
}
function decimal(minor:string){
 try{let n=BigInt(minor);return (n/100n).toString()+"."+
  (n%100n).toString().padStart(2,"0");}
 catch{return "0.00";}
}
async function failure(res:Response):Promise<string>{
 const body:unknown=await res.json().catch(()=>null);
 const obj=body&&typeof body==="object"&&!Array.isArray(body)?body as Record<string,unknown>:{};
 if(typeof obj.code==="string"&&obj.code.startsWith("FINANCE_")&&
   typeof obj.message==="string"&&obj.message.length<=300)return obj.message;
 return res.status===403?"Your role cannot save Finance vouchers. Ask the Administrator.":
  res.status===401?"Your session expired. Sign in again.":
  res.status===409?"The voucher or financial period changed. Refresh its current details before editing.":
  res.status===400?"Review the voucher fields, quantities and amounts before saving.":
  "The save outcome could not be confirmed. Check the original request before retrying.";
}
const item=():Item=>({description:"",quantity:"1",unitRate:"",unit:""});
const initial=()=>({type:"EXPENSE",financialYearRef:"",branchRef:"",projectRef:"",
 postingDate:"",payeeName:"",purpose:"",paymentAccountRef:"",
 debitAccountRef:"",creditAccountRef:"",expenseClaimRef:"",expenseClaimVersion:"",tax:"0",charges:"0",vendorType:"",gstNumber:"",vendorAddress:"",referenceNumber:"",invoiceNumber:"",referenceDate:"",remarks:"",taxPercent:""});
export function FinanceVoucherDraftWorkspace({years,branches,initialOptions,initialCreate=false,dedicatedRoutes=false,canManage,canLinkClaims=false,canViewEvidence=false,canUploadEvidence=false,canPost=false,canVerifyPayment=false}:{
 years:readonly Year[];branches:readonly Branch[];initialOptions?:{projects?:ProjectChoice[];expenseGroups?:{ref:string;label:string}[];employee?:VoucherEmployee|null};initialCreate?:boolean;dedicatedRoutes?:boolean;canManage:boolean;canLinkClaims?:boolean;
 canViewEvidence?:boolean;canUploadEvidence?:boolean;canPost?:boolean;canVerifyPayment?:boolean
}){
 const [data,setData]=useState<Voucher[]>([]);
 const [offset,setOffset]=useState(0);
 const [statusFilter,setStatusFilter]=useState("ALL");
 const [typeFilter,setTypeFilter]=useState("ALL");
 const [registerFilters,setRegisterFilters]=useState({branchRef:"",projectRef:"",groupRef:""});
 const [expenseGroups,setExpenseGroups]=useState<{ref:string;label:string}[]>(initialOptions?.expenseGroups??[]);
 const filterRegister=(key:keyof typeof registerFilters,value:string)=>{setOffset(0);setRegisterFilters(v=>({...v,[key]:value,...(key==="branchRef"?{projectRef:""}:{})}));};
 const [searchInput,setSearchInput]=useState("");
 const [search,setSearch]=useState("");
 const listGeneration=useRef(0);
 const [dashboardRevision,setDashboardRevision]=useState(0);
 const [nextOffset,setNextOffset]=useState<number|null>(null);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState("");
 const [success,setSuccess]=useState("");
 const [editing,setEditing]=useState(initialCreate&&canManage);
 const router=useRouter();
 const [loadingDraft,setLoadingDraft]=useState(false);
 const [target,setTarget]=useState<{ref:string;number:string;version:number}|null>(null);
 const [form,setForm]=useState(initial());
 const [items,setItems]=useState<Item[]>([item()]);
 const preview=voucherPreview(items,form.tax,form.charges,form.taxPercent);
 const [claimOptions,setClaimOptions]=useState<ClaimOption[]>([]);
 const [claimSearch,setClaimSearch]=useState("");
 const [claimError,setClaimError]=useState("");
 const [paymentAccounts,setPaymentAccounts]=useState<Array<{accountRef:string;name:string;code:string;kind:string;branchRef:string|null;branchName:string|null}>>([]);
 const [paymentSearch,setPaymentSearch]=useState("");
 const [accountSearch,setAccountSearch]=useState("");
 const [accounts,setAccounts]=useState<Array<{accountRef:string;name:string;code:string;kind:string;category:string;branchRef:string|null;branchName:string|null}>>([]);
 const [accountError,setAccountError]=useState("");
 const [employee,setEmployee]=useState<VoucherEmployee|null>(initialOptions?.employee??null),[employeeSourceReady,setEmployeeSourceReady]=useState(Boolean(initialOptions));
 const [projects,setProjects]=useState<ProjectChoice[]>(initialOptions?.projects??[]),[projectError,setProjectError]=useState("");
 useEffect(()=>{if(initialOptions)return;let live=true;setProjects([]);setEmployee(null);setEmployeeSourceReady(false);setProjectError("");void fetch("/api/finance/vouchers/options",{cache:"no-store"}).then(async r=>{if(!r.ok)throw Error("Project options unavailable.");const v=await r.json();if(!Array.isArray(v.projects))throw Error("Project options unavailable.");if(live){setProjects(v.projects);setEmployee(v.employee??null);setEmployeeSourceReady(true);setExpenseGroups(Array.isArray(v.expenseGroups)?v.expenseGroups:[]);}}).catch(e=>{if(live)setProjectError(e.message);});return()=>{live=false;};},[initialOptions]);
 const [accountMore,setAccountMore]=useState(false);
 const [paymentError,setPaymentError]=useState("");
 const [paymentMore,setPaymentMore]=useState(false);
 const [busy,setBusy]=useState(false);
 const [notice,setNotice]=useState("");
 const [pending,setPending]=useState<Pending|null>(null);
 const [notFound,setNotFound]=useState(false);
 const refresh=useCallback(async()=>{
  const generation=++listGeneration.current;
  setLoading(true);setError("");setDashboardRevision(n=>n+1);
  try{
   const params=new URLSearchParams({offset:String(offset),status:statusFilter,type:typeFilter,q:search,...registerFilters});
   const res=await fetch("/api/finance/vouchers/drafts?"+params,{cache:"no-store"});
   if(!res.ok)throw Error(await failure(res));
   const raw:unknown=await res.json();
   if(!raw||typeof raw!=="object"||!("vouchers" in raw)||!Array.isArray(raw.vouchers)||
     !("nextOffset" in raw)||!(raw.nextOffset===null||typeof raw.nextOffset==="number"))
    throw Error("Voucher records could not be verified. Refresh and try again.");
   if(generation===listGeneration.current){setData(raw.vouchers as Voucher[]);setNextOffset(raw.nextOffset);}
  }catch(e){if(generation===listGeneration.current){setData([]);setNextOffset(null);setError(e instanceof Error?e.message:
   "Cannot load voucher drafts. Check your connection and retry.");}}
  finally{if(generation===listGeneration.current)setLoading(false);}
 },[offset,statusFilter,typeFilter,search,registerFilters]);
 useEffect(()=>{if(!editing&&!initialCreate)void refresh();return()=>{listGeneration.current++;};},[refresh,editing,initialCreate]);
 useEffect(()=>{
  if(!editing)return;
  let live=true;
  void(async()=>{
   try{
    const r=await fetch("/api/finance/vouchers/posting-accounts?q="+
      encodeURIComponent(accountSearch),{cache:"no-store"});
    if(!r.ok)throw Error(await failure(r));
    const raw:unknown=await r.json();
    if(!raw||typeof raw!=="object"||!("accounts" in raw)||!Array.isArray(raw.accounts)||
      !("hasMore" in raw)||typeof raw.hasMore!=="boolean")
     throw Error("The permitted debit and credit accounts could not be verified.");
    if(live){setAccounts(raw.accounts);setAccountMore(raw.hasMore);setAccountError("");}
   }catch(e){if(live){setAccounts([]);setAccountMore(false);setAccountError(
     e instanceof Error?e.message:"Account choices are unavailable. Check again.");}}
  })();
  return()=>{live=false;};
 },[editing,accountSearch]);
 useEffect(()=>{
  if(!editing)return;
  let live=true;
  void(async()=>{
   try{
    const response=await fetch("/api/finance/vouchers/payment-accounts?q="+
      encodeURIComponent(paymentSearch),{cache:"no-store"});
    if(!response.ok)throw Error(await failure(response));
    const raw:unknown=await response.json();
    if(!raw||typeof raw!=="object"||!("accounts" in raw)||!Array.isArray(raw.accounts)||
      !("hasMore" in raw)||typeof raw.hasMore!=="boolean")
     throw Error("Cash and bank account choices could not be verified.");
    if(live){setPaymentAccounts(raw.accounts);setPaymentMore(raw.hasMore);setPaymentError("");}
   }catch(e){if(live){setPaymentAccounts([]);setPaymentMore(false);
    setPaymentError(e instanceof Error?e.message:
     "Cash and bank accounts are unavailable. Refresh the selector.");}}
  })();
  return()=>{live=false;};
 },[editing,paymentSearch]);

 useEffect(()=>{
  if(!editing||!canLinkClaims)return;
  let live=true;
  void(async()=>{
   try{
    const response=await fetch("/api/finance/claims/approved-options?q="+
      encodeURIComponent(claimSearch),{cache:"no-store"});
    if(!response.ok)throw Error(await failure(response));
    const raw:unknown=await response.json();
    if(!raw||typeof raw!=="object"||!("claims" in raw)||!Array.isArray(raw.claims))
     throw Error("Approved claim choices could not be verified.");
    if(live){setClaimOptions(raw.claims);setClaimError("");}
   }catch(e){if(live){setClaimOptions([]);setClaimError(
    e instanceof Error?e.message:"Approved claim choices are unavailable.");}}
  })();
  return()=>{live=false;};
 },[editing,canLinkClaims,claimSearch]);
 function leaveEditor(){if(busy||pending)return;if(initialCreate)router.push("/admin/finance/vouchers");else setEditing(false);}
 function start(){
  if(!canManage)return;
  setEditing(true);setTarget(null);setNotice("");setPending(null);setNotFound(false);
  setForm(initial());setItems([item()]);setSuccess("");
 }
 async function edit(draft:Voucher){
  if(!canManage||!["DRAFT","RETURNED"].includes(draft.status))return;
  setLoadingDraft(true);setNotice("");
  try{
   const res=await fetch("/api/finance/vouchers/drafts/"+draft.voucherRef,{cache:"no-store"});
   if(!res.ok)throw Error(await failure(res));
   const raw=await res.json() as Detail;
   if(!raw||!["DRAFT","RETURNED"].includes(raw.status)||
     !Array.isArray(raw.lines)||!raw.header)
     throw Error("The voucher is no longer a draft. Refresh its review status.");
   setTarget({ref:raw.voucherRef,number:raw.voucherNumber,version:raw.version});
   setForm({type:raw.header.type??"EXPENSE",financialYearRef:raw.header.financialYearRef??"",
    branchRef:raw.header.branchRef??"",projectRef:raw.header.projectRef??"",postingDate:raw.header.postingDate??"",
    payeeName:raw.header.payeeName??"",purpose:raw.header.purpose??"",
    paymentAccountRef:raw.header.paymentAccountRef??"",
    debitAccountRef:raw.header.debitAccountRef??"",
    creditAccountRef:raw.header.creditAccountRef??"",
    expenseClaimRef:raw.header.expenseClaimRef??"",
    expenseClaimVersion:String(raw.header.expenseClaimVersion??""),
    tax:decimal(raw.taxMinor),charges:decimal(raw.chargesMinor),vendorType:raw.header.details?.vendorType??"",gstNumber:raw.header.details?.gstNumber??"",vendorAddress:raw.header.details?.vendorAddress??"",referenceNumber:raw.header.details?.referenceNumber??"",invoiceNumber:raw.header.details?.invoiceNumber??"",referenceDate:raw.header.details?.referenceDate??"",remarks:raw.header.details?.remarks??"",taxPercent:raw.header.details?.taxPercent??""});
   setItems(raw.lines.map(l=>({description:l.description,quantity:String(l.quantity),
    unitRate:decimal(l.unitRateMinor),unit:l.unit??""})));
   setPending(null);setNotFound(false);setEditing(true);setSuccess("");
  }catch(e){setNotice(e instanceof Error?e.message:"The draft cannot be opened. Refresh and retry.");}
  finally{setLoadingDraft(false);}
 }
 function field(name:keyof ReturnType<typeof initial>,value:string){
  setForm(v=>({...v,[name]:value,...(name==="branchRef"||name==="type"?{projectRef:""}:{})}));setNotice("");
 }
 function updateItem(index:number,field:keyof Item,value:string){
  setItems(v=>v.map((l,i)=>i===index?{...l,[field]:value}:l));setNotice("");
 }
 function requestBody(){
  const branch=branches.find(x=>x.branchRef===form.branchRef);
  return {
   financialYearRef:form.financialYearRef,voucherType:form.type,
   postingDate:form.postingDate,payeeName:form.payeeName,purpose:form.purpose,
   paymentAccountRef:form.paymentAccountRef,
   debitAccountRef:form.debitAccountRef,
   creditAccountRef:["PAYMENT","CONTRA"].includes(form.type)?
     form.paymentAccountRef:form.creditAccountRef,
   ...(form.branchRef?{branchRef:form.branchRef,branchVersion:branch?.version}:{}),
   ...(form.type==="EXPENSE"&&form.projectRef?{projectRef:form.projectRef}:{}),
   lines:items.map(l=>({description:l.description,
     quantity:Number(l.quantity),unitRate:l.unitRate,...(l.unit.trim()?{unit:l.unit.trim()}:{})})),
   ...(form.taxPercent.trim()?{taxPercent:form.taxPercent.trim()}:{tax:form.tax}),charges:form.charges,
   ...(form.vendorType.trim()?{vendorType:form.vendorType.trim()}:{}),
   ...(form.gstNumber.trim()?{gstNumber:form.gstNumber.trim()}:{}),
   ...(form.vendorAddress.trim()?{vendorAddress:form.vendorAddress.trim()}:{}),
   ...(form.referenceNumber.trim()?{referenceNumber:form.referenceNumber.trim()}:{}),
   ...(form.invoiceNumber.trim()?{invoiceNumber:form.invoiceNumber.trim()}:{}),
   ...(form.referenceDate.trim()?{referenceDate:form.referenceDate.trim()}:{}),
   ...(form.remarks.trim()?{remarks:form.remarks.trim()}:{}),
   ...(form.expenseClaimRef?{expenseClaimRef:form.expenseClaimRef,
      expenseClaimVersion:Number(form.expenseClaimVersion)}:{}),
   ...(target?{expectedVersion:target.version}:{})
  };
 }
 async function save(original:Pending){
  setBusy(true);setNotice("");setNotFound(false);
  try{
   const res=await fetch("/api/finance/"+original.path,{
    method:original.method,headers:{"Content-Type":"application/json"},
    body:JSON.stringify({...original.payload,requestKey:original.key})});
   if(!res.ok){
    setNotice(await failure(res));
    setPending(res.status>=500?original:null);return;
   }
   const raw:unknown=await res.json().catch(()=>null);
   if(!raw||typeof raw!=="object"||!("confirmed" in raw)||raw.confirmed!==true||
     !("voucherNumber" in raw)||typeof raw.voucherNumber!=="string")
    throw Error("UNCONFIRMED");
   setPending(null);setEditing(false);
   setSuccess("Voucher "+raw.voucherNumber+" saved as Draft. It is not approved, posted or paid.");
  }catch{
   setPending(original);
   setNotice("The voucher save outcome could not be confirmed. Check the original request before trying again.");
  }finally{setBusy(false);}
 }
 function submit(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!canManage||busy||pending)return;
  if(form.expenseClaimRef&&(!canLinkClaims||!["EXPENSE","PAYMENT"].includes(form.type))){setNotice("A linked reimbursement requires an expense or payment voucher and claim management permission.");return;}
  if(form.projectRef&&!projects.some(p=>p.value===form.projectRef&&(p.branchRef??"")===form.branchRef)){setNotice("Choose a currently available project or clear it.");return;}
  const invalid=items.some(l=>!/^([1-9][0-9]{0,5})$/.test(l.quantity));
  if(invalid){setNotice("Enter each item's whole-unit quantity between 1 and 1,000,000.");return;}
  if(["PAYMENT","CONTRA"].includes(form.type)&&!form.paymentAccountRef){
   setNotice("Select an active cash or bank account for this payment voucher.");return;
  }
  const payload=requestBody();
  void save({key:crypto.randomUUID(),
   path:target?"vouchers/drafts/"+target.ref:"vouchers/drafts",
   method:target?"PATCH":"POST",payload});
 }
 async function verify(){
  if(!pending||busy)return;
  setBusy(true);setNotice("");
  try{
   const res=await fetch("/api/finance/vouchers/draft-commands/"+pending.key,{cache:"no-store"});
   if(!res.ok){setNotice(await failure(res));return;}
   const raw:unknown=await res.json();
   if(!raw||typeof raw!=="object"||!("confirmed" in raw)||
     typeof raw.confirmed!=="boolean")throw Error("UNVERIFIED");
   if(raw.confirmed){
    setPending(null);setEditing(false);
    setSuccess("The original voucher draft was saved. This is not an approval or payment.");
   }else{
    setNotFound(true);
    setNotice("No completed change was found for this request. Retry the same request only.");
   }
  }catch{
   setNotice("The original voucher save cannot be confirmed. Check again before retrying.");
  }finally{setBusy(false);}
 }
 return <section className="cg-fin-manual cg-fin-voucher-workspace">
  {initialCreate&&!editing&&<div className="cg-fin-card"><h2>Voucher draft saved</h2><p role="status">{success}</p><Link href="/admin/finance/vouchers">Back to vouchers</Link></div>}
  {!initialCreate&&<div className="cg-fin-reference-register" hidden={editing}>
  <div className="cg-fin-toolbar"><div><h1>Voucher Entry &amp; Approval</h1>
   <p>Drafts are not approved, posted or paid. Verified file and reviewer workflows follow separately.</p></div>
   <div className="cg-fin-toolbar-actions">
    <button type="button" disabled={loading} onClick={()=>void refresh()}>Refresh</button>
    {canManage&&(dedicatedRoutes?<Link className="primary cg-fin-create-link" href="/admin/finance/vouchers/new">+ Create New Voucher</Link>:<button className="primary" onClick={start} type="button">+ Create New Voucher</button>)}
   </div></div>
  <FinanceVoucherDashboard refreshKey={dashboardRevision} onRefresh={()=>void refresh()}/>
  <form className="cg-fin-filters" onSubmit={e=>{e.preventDefault();setOffset(0);setSearch(searchInput.trim());}}>
   <label className="cg-fin-field">Search vouchers<input type="search" maxLength={80} value={searchInput} onChange={e=>setSearchInput(e.target.value)} placeholder="Voucher number, payee or purpose"/></label>
   <label className="cg-fin-field">Voucher type<select value={typeFilter} onChange={e=>{setOffset(0);setTypeFilter(e.target.value);}}>{["ALL","PAYMENT","EXPENSE","CONTRA","GENERAL"].map(v=><option key={v} value={v}>{v==="ALL"?"All types":v[0]+v.slice(1).toLowerCase()}</option>)}</select></label>
   <label className="cg-fin-field">Branch<select value={registerFilters.branchRef} onChange={e=>filterRegister("branchRef",e.target.value)}><option value="">All permitted branches</option>{branches.map(b=><option key={b.branchRef} value={b.branchRef}>{b.name}</option>)}</select></label>
   <label className="cg-fin-field">Project / Program<select value={registerFilters.projectRef} onChange={e=>filterRegister("projectRef",e.target.value)}><option value="">All projects</option>{projects.filter(p=>!registerFilters.branchRef||p.branchRef===registerFilters.branchRef).map(p=><option key={p.value} value={p.value}>{p.label}</option>)}</select></label>
   <label className="cg-fin-field">Expense category<select value={registerFilters.groupRef} onChange={e=>filterRegister("groupRef",e.target.value)}><option value="">All categories</option>{expenseGroups.map(g=><option key={g.ref} value={g.ref}>{g.label}</option>)}</select></label>{projectError&&<p role="alert">{projectError}</p>}
   <div className="cg-fin-toolbar-actions"><button type="submit" className="primary">Search</button><button type="button" onClick={()=>{setOffset(0);setSearchInput("");setSearch("");setStatusFilter("ALL");setTypeFilter("ALL");setRegisterFilters({branchRef:"",projectRef:"",groupRef:""});}}>Reset</button></div>
  </form>
  <div className="cg-fin-toolbar-actions" role="group" aria-label="Voucher status filters">{[["ALL","All vouchers"],["DRAFT","Draft"],["SUBMITTED","Pending approval"],["APPROVED","Approved"],["RETURNED","Returned"],["REJECTED","Rejected"],["PAYMENT_REQUESTED","Payment requested"],["PAID_VERIFIED","Payment verified"],["POSTED","Posted"]].map(([value,label])=><button type="button" key={value} aria-pressed={statusFilter===value} className={statusFilter===value?"primary":undefined} onClick={()=>{setOffset(0);setStatusFilter(value);}}>{label}</button>)}</div>
  {success&&<p role="status" className="cg-fin-success">{success}</p>}
  {(error||(!editing&&notice))&&<div className="cg-fin-notice" role="alert">
   <p>{error||notice}</p><button type="button" onClick={()=>void refresh()}>Retry</button></div>}
  {loadingDraft&&<p role="status" className="cg-fin-empty cg-module-loading">Opening the latest voucher revision…</p>}
  {loading&&<p role="status" className="cg-fin-empty cg-module-loading">Loading real voucher drafts…</p>}
  {!loading&&!error&&<div className="cg-fin-table-wrap">
   <table className="cg-fin-table"><thead><tr>
    <th>Voucher No.</th><th>Type</th><th>Posting Date</th><th>Payee</th>
    <th>Purpose</th><th>Expense category</th><th>Project / Program</th><th>Total (₹)</th><th>Status</th>{(canManage||canVerifyPayment||canPost)&&<th>Action</th>}</tr></thead>
    <tbody>{data.map(v=><tr key={v.voucherRef}>
     <td>{dedicatedRoutes?<Link prefetch={false} href={"/admin/finance/vouchers/"+encodeURIComponent(v.voucherRef)}>{v.voucherNumber}</Link>:<strong>{v.voucherNumber}</strong>}</td><td>{v.type}</td>
     <td>{v.postingDate}</td><td>{v.payeeName}</td><td>{v.purpose}</td><td>{v.expenseCategory??"—"}</td><td>{v.projectLabel??"—"}</td>
     <td className="cg-fin-money">{money(v.totalMinor)}</td>
     <td><span className="cg-fin-status">{v.status==="DRAFT"?"Draft — not posted":
      v.status==="SUBMITTED"?"Awaiting real approval":v.status==="APPROVED"?
      "Approved — not paid":v.status==="RETURNED"?"Returned for correction":
      v.status==="REJECTED"?"Rejected":v.status==="PAYMENT_REQUESTED"?
      "Payment proof requested — not paid":v.status==="PAID_VERIFIED"?
      "Money verification confirmed — not posted":v.status==="POSTED"?
      "Posted in balanced ledger":"Review status unavailable"}</span></td>
     {(canManage||canVerifyPayment||canPost)&&<td>
      {canManage&&["DRAFT","RETURNED"].includes(v.status)&&<button type="button"
       disabled={loadingDraft||busy} onClick={()=>void edit(v)}>
       {v.status==="RETURNED"?"Correct returned voucher":"Edit draft"}</button>}
      {canManage&&["DRAFT","SUBMITTED"].includes(v.status)&&<FinanceVoucherSubmissionTools
       voucher={v} canViewEvidence={canViewEvidence}
       canUploadEvidence={canUploadEvidence} onUpdated={()=>void refresh()}/>}
      {["APPROVED","PAYMENT_REQUESTED","PAID_VERIFIED","POSTED"].includes(v.status)&&
       <FinanceVoucherPaymentTools voucher={v} canManage={canManage} canUploadProof={canUploadEvidence}
        canPost={canPost} canVerify={canVerifyPayment} onUpdated={()=>void refresh()}/>}
      {!["DRAFT","RETURNED","SUBMITTED","APPROVED","PAYMENT_REQUESTED","PAID_VERIFIED","POSTED"].includes(v.status)&&
       <span className="cg-fin-help">Read-only review outcome</span>}
     </td>}
    </tr>)}</tbody>
   </table>{!data.length&&<p className="cg-fin-empty">No vouchers match the selected filters.
    {canManage&&statusFilter==="ALL"&&typeFilter==="ALL"&&!search?" Choose Create New Voucher to start.":""}</p>}
   <div className="cg-fin-paging"><span>{data.length} vouchers displayed</span>
    <button type="button" disabled={offset===0||loading}
      onClick={()=>setOffset(v=>Math.max(0,v-40))}>Previous</button>
    <button type="button" disabled={nextOffset===null||loading}
      onClick={()=>setOffset(nextOffset??0)}>Next</button>
   </div>
  </div>}
  </div>}
  {editing&&<section aria-labelledby="cg-fin-voucher-title" className="cg-fin-reference-editor cg-voucher-full-editor">
    <div className="cg-fin-drawer-header"><div><p>Finance Management / Voucher</p>
     <h2 id="cg-fin-voucher-title">{target?"Edit "+target.number:"Create New Voucher"}</h2></div>
     <button type="button" aria-label="Back to vouchers" disabled={busy||Boolean(pending)}
      onClick={leaveEditor}>Back to vouchers</button></div>
    <p className="cg-fin-description">Voucher number is generated automatically. Enter the original finance details and verified expense items.
     Saving creates only a draft; evidence verification and approval are separate.</p>
    <form className="cg-fin-form cg-voucher-full-form" onSubmit={submit}>
     <section className="cg-fin-editor-group cg-fin-editor-strip"><h3>Voucher Information</h3><label className="cg-fin-field">Voucher number<input readOnly value={target?.number??"Assigned on save"}/></label>
     <label className="cg-fin-field">Voucher type *
      <select required value={form.type} onChange={e=>field("type",e.target.value)}>
       <option value="PAYMENT">Payment voucher</option><option value="EXPENSE">Expense voucher</option>
       <option value="CONTRA">Contra voucher</option><option value="GENERAL">General voucher</option>
      </select></label>
     <label className="cg-fin-field">Open financial year *
      <select required value={form.financialYearRef}
       onChange={e=>field("financialYearRef",e.target.value)}>
       <option value="">Choose an open year</option>
       {years.filter(y=>y.status==="OPEN").map(y=><option key={y.yearRef} value={y.yearRef}>
        {y.name} — {y.startOn} to {y.endOn}</option>)}
      </select></label>
     <label className="cg-fin-field">Posting date *
      <input type="date" required value={form.postingDate}
       onChange={e=>field("postingDate",e.target.value)}/></label>
     </section>
     <section className="cg-fin-editor-group"><h3>Employee / Creator Information</h3>{employee?<div className="cg-fin-employee-fields"><label className="cg-fin-field">Employee<input readOnly value={employee.name}/></label><label className="cg-fin-field">Employee ID<input readOnly value={employee.employeeCode}/></label><label className="cg-fin-field">Department<input readOnly value={employee.department??"Not assigned"}/></label><label className="cg-fin-field">Designation<input readOnly value={employee.designation}/></label></div>:<p className="cg-fin-help">{employeeSourceReady?"No active HR employee assignment for this account.":"Employee information unavailable."}</p>}<p className="cg-fin-help">Recorded from the signed-in account for this revision.</p></section>
     <section className="cg-fin-editor-group"><h3>Project / ITPA Code</h3>
     <label className="cg-fin-field">Scope
      <select value={form.branchRef} onChange={e=>field("branchRef",e.target.value)}>
       <option value="">Foundation-wide</option>
       {branches.map(b=><option key={b.branchRef} value={b.branchRef}>
        {b.name} — {b.code}</option>)}
      </select></label>
     {form.type==="EXPENSE"&&<label className="cg-fin-field">Project / ITPA code (optional)<select value={form.projectRef} onChange={e=>field("projectRef",e.target.value)}><option value="">No project</option>{projects.filter(p=>(p.branchRef??"")===form.branchRef).map(p=><option key={p.value} value={p.value}>{p.label}</option>)}{form.projectRef&&!projects.some(p=>p.value===form.projectRef&&(p.branchRef??"")===form.branchRef)&&<option value={form.projectRef} disabled>Previous project unavailable</option>}</select>{form.projectRef&&projects.find(p=>p.value===form.projectRef)?.code&&<small>Project code: {projects.find(p=>p.value===form.projectRef)?.code}</small>}{projectError&&<small>{projectError}</small>}</label>}
     </section>
     <section className="cg-fin-editor-group"><h3>Vendor / Payee Details</h3>
<label className="cg-fin-field">Vendor type (optional)<input maxLength={60} value={form.vendorType} onChange={e=>field("vendorType",e.target.value)}/></label>
<label className="cg-fin-field">GST No. (optional)<input maxLength={15} value={form.gstNumber} onChange={e=>field("gstNumber",e.target.value)}/></label>
<label className="cg-fin-field">Address (optional)<input maxLength={250} value={form.vendorAddress} onChange={e=>field("vendorAddress",e.target.value)}/></label>
     <label className="cg-fin-field">Payee / Counterparty name *
      <input required minLength={2} maxLength={150} value={form.payeeName}
       onChange={e=>field("payeeName",e.target.value)}/></label>
     </section>
     <section className="cg-fin-editor-group"><h3>Expense & Account Details</h3>
     <div className="cg-fin-field">
      <label htmlFor="cg-fin-account-search">Find debit and credit accounts by name or code</label>
      <input id="cg-fin-account-search" value={accountSearch} maxLength={80}
       placeholder="Search current permitted accounts"
       onChange={e=>setAccountSearch(e.target.value)}/>
      {accountError&&<p role="alert">{accountError}</p>}
      <label htmlFor="cg-fin-debit-account">Debit account *</label>
      <select id="cg-fin-debit-account" value={form.debitAccountRef} required
       onChange={e=>field("debitAccountRef",e.target.value)}>
       <option value="">Select which account receives the debit</option>
       {accounts.filter(a=>(!a.branchRef||a.branchRef===form.branchRef)&&
        (form.type==="EXPENSE"?a.category==="EXPENSE":
         form.type==="CONTRA"?["BANK","CASH"].includes(a.kind):true))
        .map(a=><option key={a.accountRef} value={a.accountRef}>
         {a.name} · {a.code}{a.branchName?" ("+a.branchName+")":""}</option>)}
      </select>
      {["PAYMENT","CONTRA"].includes(form.type)?
       <p className="cg-fin-help">Credit account is the cash/bank account you select below.</p>:
       <><label htmlFor="cg-fin-credit-account">Credit account *</label>
        <select id="cg-fin-credit-account" value={form.creditAccountRef} required
         onChange={e=>field("creditAccountRef",e.target.value)}>
         <option value="">Select the balancing credit account</option>
         {accounts.filter(a=>(!a.branchRef||a.branchRef===form.branchRef)&&
          (form.type==="EXPENSE"?a.category==="LIABILITY":true))
          .map(a=><option key={a.accountRef} value={a.accountRef}>
           {a.name} · {a.code}{a.branchName?" ("+a.branchName+")":""}</option>)}
        </select></>}
      {accountMore&&<p className="cg-fin-help">More permitted accounts exist. Refine the search.</p>}
      <p className="cg-fin-help">The total is posted only once, after actual review and applicable payment proof. Posting and payment remain distinct.</p>
     </div>
     <h4 className="cg-fin-editor-subtitle">Payment Account</h4>
     <div className="cg-fin-field">
      <label htmlFor="cg-fin-payments-search">Find cash or bank account by name / code</label>
      <input id="cg-fin-payments-search" value={paymentSearch} maxLength={80}
       placeholder="Search permitted Foundation or branch accounts"
       onChange={e=>setPaymentSearch(e.target.value)}/>
      {paymentError&&<p role="alert">{paymentError}</p>}
      <label htmlFor="cg-fin-payments-account">Cash or bank account
       {["PAYMENT","CONTRA"].includes(form.type)?" *":" (optional)"}</label>
      <select id="cg-fin-payments-account" value={form.paymentAccountRef}
       required={["PAYMENT","CONTRA"].includes(form.type)}
       onChange={e=>field("paymentAccountRef",e.target.value)}>
       <option value="">Choose a real permitted cash/bank account</option>
       {paymentAccounts.filter(a=>!a.branchRef||a.branchRef===form.branchRef)
        .map(a=><option key={a.accountRef} value={a.accountRef}>
         {a.name} · {a.kind} · {a.code}{a.branchName?" ("+a.branchName+")":""}
        </option>)}
      </select>
      {paymentMore&&<p className="cg-fin-help">More accounts exist. Refine the search to find the right one.</p>}
      <p className="cg-fin-help">Selecting an account does not transfer funds or confirm payment.</p>
     </div>
     </section>
     <section className="cg-fin-editor-group"><h3>Reference Details</h3>
<label className="cg-fin-field">Reference No. (optional)<input maxLength={80} value={form.referenceNumber} onChange={e=>field("referenceNumber",e.target.value)}/></label>
<label className="cg-fin-field">Invoice No. (optional)<input maxLength={80} value={form.invoiceNumber} onChange={e=>field("invoiceNumber",e.target.value)}/></label>
<label className="cg-fin-field">Reference date (optional)<input type="date" value={form.referenceDate} onChange={e=>field("referenceDate",e.target.value)}/></label>
     {canLinkClaims&&(["EXPENSE","PAYMENT"].includes(form.type)||!!form.expenseClaimRef)&&
      <div className="cg-fin-field">
       <label htmlFor="cg-fin-claim-search">Original approved reimbursement (optional)</label>
       <input id="cg-fin-claim-search" maxLength={80} value={claimSearch}
        placeholder="Search by claim number, category or purpose"
        onChange={e=>setClaimSearch(e.target.value)}/>
       <label htmlFor="cg-fin-original-claim">Link this voucher to an approved claim</label>
       <select id="cg-fin-original-claim" value={form.expenseClaimRef}
        onChange={e=>{
         if(e.target.value===form.expenseClaimRef)return;
         if(target&&form.expenseClaimRef){setNotice("The original claim source cannot be changed after saving.");return;}
         const option=claimOptions.find(x=>x.claimRef===e.target.value);
         setForm(v=>({...v,expenseClaimRef:option?.claimRef??"",
          expenseClaimVersion:option?String(option.version):""}));
         setNotice("");
        }}>
        <option value="">Independent voucher — no reimbursement claim</option>
        {form.expenseClaimRef&&!claimOptions.some(x=>x.claimRef===form.expenseClaimRef)&&
         <option value={form.expenseClaimRef}>Previously selected approved claim</option>}
        {claimOptions.map(x=><option key={x.claimRef} value={x.claimRef}>
         {x.claimNumber} · {x.category} · {money(x.amountMinor)}</option>)}
       </select>
       {claimError&&<p role="alert">{claimError}</p>}
       <p className="cg-fin-help">The selected claim and voucher total must match exactly.
        Once saved, the original claim source cannot be changed. Approval and actual payment remain separate.</p>
      </div>}
     <p className="cg-fin-help">Link an approved reimbursement where applicable.</p></section>
     <section className="cg-fin-editor-group"><h3>Purpose / Description</h3>
     <label className="cg-fin-field">Purpose *
      <textarea required minLength={3} maxLength={500} rows={3}
       value={form.purpose} onChange={e=>field("purpose",e.target.value)}/></label>
     </section>
     <section className="cg-fin-editor-group cg-fin-editor-items cg-fin-item-register"><div className="cg-fin-item-heading"><h3>Item Details</h3>{items.length<40&&<button className="primary" type="button" onClick={()=>setItems(v=>[...v,item()])}>+ Add item</button>}</div>
     {items.map((it,index)=><div key={index} className="cg-fin-journal-line cg-fin-item-row">
      <div className="cg-fin-journal-line-head"><strong>Item {index+1}</strong><span>{preview.lines[index]===null?"Amount pending":money(String(preview.lines[index]))}</span>
       {items.length>1&&<button type="button"
        onClick={()=>setItems(v=>v.filter((_,i)=>i!==index))}>Remove</button>}
      </div>
      <label className="cg-fin-field">Item description *
       <input required minLength={2} maxLength={180} value={it.description}
        onChange={e=>updateItem(index,"description",e.target.value)}/></label>
      <div className="cg-fin-journal-amounts">
       <label className="cg-fin-field">Quantity (whole units) *
        <input required inputMode="numeric" value={it.quantity} maxLength={7}
         onChange={e=>updateItem(index,"quantity",e.target.value)}/></label>
       <label className="cg-fin-field">Unit<input maxLength={30} value={it.unit} onChange={e=>updateItem(index,"unit",e.target.value)} placeholder="e.g. pcs"/></label>
       <label className="cg-fin-field">Unit rate (₹) *
        <input required inputMode="decimal" maxLength={16} value={it.unitRate}
         onChange={e=>updateItem(index,"unitRate",e.target.value)}/></label>
      </div>
     </div>)}
     
     </section>
     <section className="cg-fin-editor-group cg-fin-editor-summary"><h3>Amount Summary</h3>
     <div className="cg-fin-journal-amounts">
      <label className="cg-fin-field">Tax percentage (optional)<input maxLength={6} value={form.taxPercent} onChange={e=>field("taxPercent",e.target.value)}/></label>
      <label className="cg-fin-field">Tax amount (₹)
       <input value={form.taxPercent?(preview.taxMinor===null?"":decimal(String(preview.taxMinor))):form.tax} disabled={!!form.taxPercent} maxLength={16} inputMode="decimal"
        onChange={e=>field("tax",e.target.value)}/></label>
      <label className="cg-fin-field">Other charges (₹)
       <input value={form.charges} maxLength={16} inputMode="decimal"
        onChange={e=>field("charges",e.target.value)}/></label>
     </div>
     <section className="cg-fin-card" aria-label="Calculated amount summary"><dl>{[["Subtotal",preview.gross],["Tax",preview.taxMinor],["Other charges",preview.chargesMinor],["Total amount",preview.total]].map(([label,value])=><div key={String(label)}><dt>{String(label)}</dt><dd>{value===null?"Enter valid amounts":money(String(value))}</dd></div>)}</dl><p>Preview only. Finance recalculates the final amount when saving.</p></section></section>
     <section className="cg-fin-editor-group cg-fin-editor-remarks"><h3>Remarks</h3><label className="cg-fin-field">Remarks (optional)<input maxLength={500} value={form.remarks} onChange={e=>field("remarks",e.target.value)}/></label></section>
     <p className="cg-fin-help">Money will not be posted from this draft. A genuine verified reviewer decision and required evidence are needed before any later financial effect.</p>
     {notice&&<div className="cg-fin-notice" role="alert"><p>{notice}</p></div>}
     {pending&&<div className="cg-fin-pending">
      <p>The previous draft save has an unconfirmed result. Check the same request before retrying.</p>
      <button type="button" disabled={busy} onClick={()=>void verify()}>Check original save</button>
      {notFound&&<button type="button" disabled={busy}
        onClick={()=>void save(pending)}>Retry same request</button>}
     </div>}
     <div className="cg-fin-form-actions">
      <button type="button" disabled={busy||Boolean(pending)}
       onClick={leaveEditor}>Cancel</button>
      <button className="primary" type="submit" disabled={busy||Boolean(pending)}>
       {busy?"Saving…":"Save Draft — Not Posted"}</button>
     </div>
    </form>
  </section>}
 </section>;
}
