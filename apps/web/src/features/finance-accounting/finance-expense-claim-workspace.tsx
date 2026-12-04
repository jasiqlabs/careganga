"use client";
import {AdminDataTable,AdminTablePagination,AdminStatus} from "../../shared/admin-data-table";
import {FormEvent,useCallback,useEffect,useRef,useState} from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {FinanceClaimBillTools} from "./finance-claim-bill-tools";

type AllowanceOverview={requestedMinor:string;pendingMinor:string;paidMinor:string;rejectedMinor:string;total:number};
type Claim={claimRef:string;claimNumber:string;category:string;purpose:string;expenseDate:string;
 amountMinor:string;status:string;version:number;createdAt:string;paymentState?:string};
function claimStatus(c:Claim){
 if(c.paymentState==="PAID_VERIFIED"&&c.status==="APPROVED")return "Paid — verified";
 if(c.paymentState==="PAYMENT_REQUESTED"&&c.status==="APPROVED")return "Payment requested — verification pending";
 if(c.paymentState==="PAYMENT_VERIFIED_UNPOSTED"&&c.status==="APPROVED")return "Payment verified — posting pending";
 if(c.paymentState==="PAYABLE"&&c.status==="APPROVED")return "Payable — payment not verified";
 return c.status==="DRAFT"?"Draft — verified bill required":c.status==="SUBMITTED"?"Awaiting protected review":
 c.status==="APPROVED"?"Approved — posting/payment separate":c.status==="RETURNED"?"Returned for correction":
 c.status==="REJECTED"?"Rejected":"Check original status";
}
const filters=["ALL","DRAFT","SUBMITTED","APPROVED","PAYABLE","PAYMENT_REQUESTED","PAYMENT_VERIFIED_UNPOSTED","PAID_VERIFIED","RETURNED","REJECTED"];
const filterLabel=(v:string)=>({ALL:"All",DRAFT:"Draft",SUBMITTED:"Pending review",APPROVED:"Approved",PAYABLE:"Payable",PAYMENT_REQUESTED:"Payment requested",PAYMENT_VERIFIED_UNPOSTED:"Verified, posting pending",PAID_VERIFIED:"Paid verified",RETURNED:"Returned",REJECTED:"Rejected"} as Record<string,string>)[v]??v;

type Draft={category:string;purpose:string;expenseDate:string;amount:string;breakdown?:string};
const splitPurpose=(purpose:string)=>{const marker=" | Breakdown: ",at=purpose.indexOf(marker);return at<0?{purpose,breakdown:""}:{purpose:purpose.slice(0,at),breakdown:purpose.slice(at+marker.length)};};
const empty=():Draft=>({category:"",purpose:"",expenseDate:"",amount:""});
function money(minor:string){
 try{const v=BigInt(minor);return "₹"+(v/100n).toLocaleString("en-IN")+
  "."+(v%100n).toString().padStart(2,"0");}
 catch{return "Amount unavailable";}
}
type SafeProblem={message?:string;field?:string;code?:string};
async function problem(res:Response):Promise<SafeProblem>{
 const data:unknown=await res.json().catch(()=>null);
 if(data&&typeof data==="object"&&!Array.isArray(data)){
  const x=data as Record<string,unknown>;
  if(typeof x.message==="string"&&x.message.length<=300)
   return {message:x.message,field:typeof x.field==="string"?x.field:undefined};
 }
 return {message:res.status===401?"Your session expired. Sign in again.":
   res.status===403?"Your role cannot access these claims. Ask the Administrator for access.":
   res.status===409?"This claim has already changed. Refresh before retrying.":
   "The result is not confirmed. Check your saved claims before sending again."};
}
export function FinanceExpenseClaimWorkspace({canCreate,canView,allowanceMode=false,canUploadBill=true,initialCreate=false,initialRef,dedicatedRoutes=false,refreshToken=0}:{
 canCreate:boolean;canView:boolean;allowanceMode?:boolean;canUploadBill?:boolean;initialCreate?:boolean;initialRef?:string;dedicatedRoutes?:boolean;refreshToken?:number}){
 const router=useRouter();
 const dedicatedEditor=initialCreate||Boolean(initialRef);
 const [claims,setClaims]=useState<Claim[]>([]);
 const [overview,setOverview]=useState<AllowanceOverview|null>(null),[appliedSearch,setAppliedSearch]=useState("");
 const readGeneration=useRef(0),writeInFlight=useRef(false);
 const [eligible,setEligible]=useState(false),[search,setSearch]=useState(""),[filter,setFilter]=useState("ALL");
 const [drawer,setDrawer]=useState(initialCreate);
 const allowCreate=canCreate&&(!allowanceMode||eligible);
 const [offset,setOffset]=useState(0);
 const [nextOffset,setNextOffset]=useState<number|null>(null);
 const [form,setForm]=useState<Draft>(empty());
 const [correction,setCorrection]=useState<{ref:string;version:number;number:string}|null>(null);
 const [pendingKey,setPendingKey]=useState<string|null>(null);
 const [uncertain,setUncertain]=useState(false);
 const [fieldError,setFieldError]=useState<{name:string;message:string}|null>(null);
 const [openClaim,setOpenClaim]=useState<string|null>(null);
 const [loading,setLoading]=useState(false);
 const [saving,setSaving]=useState(false);
 const [notice,setNotice]=useState("");
 const [feedback,setFeedback]=useState("");
 const refresh=useCallback(async()=>{
  const generation=++readGeneration.current;setOverview(null);
  if(initialCreate)return;
  if(!canView){setClaims([]);setEligible(false);setNextOffset(null);setLoading(false);return;}
  setLoading(true);setNotice("");
  try{
   if(initialRef){const r=await fetch("/api/finance/claims/"+encodeURIComponent(initialRef),{cache:"no-store"});if(!r.ok)throw Error((await problem(r)).message);const claim=await r.json() as Claim;if(!claim||claim.claimRef!==initialRef)throw Error("Claim details unavailable.");if(generation===readGeneration.current){setClaims([claim]);setEligible(true);setNextOffset(null);setOpenClaim(claim.claimRef);}return;}
   const res=await fetch("/api/finance/claims/mine?offset="+offset+"&source="+(allowanceMode?"HR_ALLOWANCE":"GENERAL")+"&status="+encodeURIComponent(filter)+"&q="+encodeURIComponent(appliedSearch),{cache:"no-store"});
   if(!res.ok)throw Error((await problem(res)).message);
   const raw:unknown=await res.json();
   if(!raw||typeof raw!=="object"||!("claims" in raw)||
     !Array.isArray(raw.claims)||!("nextOffset" in raw)||
     !(raw.nextOffset===null||typeof raw.nextOffset==="number"))
    throw Error("Claim records could not be verified. Refresh the page.");
   if(generation!==readGeneration.current)return;setClaims(raw.claims as Claim[]);if(allowanceMode&&"overview" in raw&&raw.overview&&typeof raw.overview==="object")setOverview(raw.overview as AllowanceOverview);setNextOffset(raw.nextOffset);setEligible(true);
  }catch(e){if(generation!==readGeneration.current)return;setClaims([]);setNextOffset(null);setEligible(false);setNotice(
   e instanceof Error?e.message:"Could not load your claims. Refresh and retry.");}
  finally{if(generation===readGeneration.current)setLoading(false);}
 },[offset,canView,allowanceMode,filter,appliedSearch,initialCreate,initialRef,refreshToken]);
 useEffect(()=>{void refresh();return()=>{readGeneration.current++;};},[refresh]);
 function change(field:keyof Draft,value:string){
  if(saving||uncertain)return;
  setForm(f=>({...f,[field]:value}));
  setPendingKey(null);setFieldError(null);setFeedback("");
 }
 async function save(e:FormEvent<HTMLFormElement>){
  e.preventDefault();if(!allowCreate||saving||writeInFlight.current)return;writeInFlight.current=true;
  const key=pendingKey??crypto.randomUUID();setPendingKey(key);
  setSaving(true);setFeedback("");setFieldError(null);
  try{
   const res=await fetch(correction?"/api/finance/claims/"+correction.ref+"/correct":"/api/finance/claims/drafts",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({category:form.category,purpose:form.purpose,expenseDate:form.expenseDate,amount:form.amount,...(allowanceMode?{breakdown:form.breakdown??""}:{}),requestKey:key,...(correction?{expectedVersion:correction.version}:allowanceMode?{sourceKind:"HR_ALLOWANCE"}:{})})});
   if(!res.ok){
    const p=await problem(res);
    if(p.field)setFieldError({name:p.field,message:p.message??"Check this value."});
    if(res.status<500&&!uncertain){setPendingKey(null);setFeedback(p.message??"The claim could not be saved.");return;}
    throw Error(p.message??"The claim could not be saved.");
   }
   const result:unknown=await res.json();
   if(!result||typeof result!=="object"||!("confirmed" in result)||
      result.confirmed!==true||!("status" in result)||result.status!=="DRAFT")
    throw Error("The claim save could not be verified. Check its status before retrying.");
   if(initialCreate&&"claimRef" in result&&typeof result.claimRef==="string"&&canView){setUncertain(false);setPendingKey(null);router.replace("/admin/finance/claims/"+encodeURIComponent(result.claimRef));return;}
   setForm(empty());setUncertain(false);setPendingKey(null);setCorrection(null);setOffset(0);setDrawer(false);setFilter("ALL");setSearch("");setAppliedSearch("");
   if("claimRef" in result&&typeof result.claimRef==="string"&&canUploadBill){setOpenClaim(result.claimRef);setDrawer(false);setFilter("DRAFT");setSearch("");setAppliedSearch("");}
   setFeedback(correction?"Returned claim corrected as a new original revision. Upload a fresh scanned bill before resubmitting.":"Expense claim draft saved. A verified bill and separate review are required before any payment or posting.");
   void refresh();
  }catch(e){
   try{
    const status=await fetch("/api/finance/claims/"+(correction?"workflow-commands":"draft-commands")+"/"+key,{cache:"no-store"});
    if(status.ok){
     const result:unknown=await status.json();
     if(result&&typeof result==="object"&&"confirmed" in result&&result.confirmed===true&&"status" in result&&typeof result.status==="string"){
      if(initialCreate&&"claimRef" in result&&typeof result.claimRef==="string"&&canView){setUncertain(false);setPendingKey(null);router.replace("/admin/finance/claims/"+encodeURIComponent(result.claimRef));return;}
      setForm(empty());setUncertain(false);setPendingKey(null);setCorrection(null);setOffset(0);setDrawer(false);
      setFeedback("Original request confirmed. Refresh for its current approval and payment status.");
      void refresh();return;
     }
    }
   }catch{/* An unknown outcome must remain unknown. */}
   setUncertain(true);
   setFeedback(e instanceof Error?e.message:
    "Could not confirm the save. Check your original request before trying again.");
  }finally{writeInFlight.current=false;setSaving(false);}
 }
 const visible=claims;
 return <section className="cg-fin-manual cg-claim-reference" aria-label={allowanceMode?"Employee allowances":"Foundation expense claims"}>
  <div className="cg-fin-toolbar"><div><h1>{initialCreate?"Create Expense Claim":initialRef?"Expense Claim Details":allowanceMode?"My Allowance Requests":"Expense Claims"}</h1>
   <p>{allowanceMode?"Request an allowance against your current approved employment and branch.":"Your actual Foundation reimbursements."} Saving a draft does not create an approved expense, payable or payment.</p>
   </div><div className="cg-fin-toolbar-actions">{!initialCreate&&<button type="button" disabled={loading} onClick={()=>void refresh()}>Refresh</button>}{dedicatedEditor&&<button type="button" disabled={saving||uncertain} onClick={()=>router.push("/admin/finance/claims")}>Back to Expenses</button>}{allowCreate&&!dedicatedEditor&&<button type="button" className="primary" disabled={saving||uncertain} onClick={()=>{if(dedicatedRoutes&&!drawer)router.push("/admin/finance/claims/new");else setDrawer(v=>!v);}}>{drawer?"Back to claims":allowanceMode?"Request Allowance":"+ Submit Expense Claim"}</button>}</div></div>
  {feedback&&<p role="status" className="cg-fin-notice">{feedback}</p>}
  {notice&&<p role="alert" className="cg-fin-notice">{notice}</p>}
  {allowanceMode&&overview&&<div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,145px),1fr))",gap:10,marginBottom:12}}>{[{label:"Total requested",amount:overview.requestedMinor},{label:"Pending review",amount:overview.pendingMinor},{label:"Payment received (verified)",amount:overview.paidMinor},{label:"Rejected",amount:overview.rejectedMinor}].map(x=><article key={x.label} style={{padding:14,border:"1px solid var(--cg-border)",borderRadius:10,background:"#fff"}}><small>{x.label}</small><h3 style={{margin:"6px 0"}}>{money(x.amount)}</h3></article>)}</div>}
  {initialCreate&&!drawer&&<div className="cg-fin-card"><h3>Claim saved</h3><p>{feedback}</p><Link href="/admin/finance/claims">Return to expense management</Link></div>}
  {allowCreate&&drawer&&<div className="cg-fin-card cg-claim-editor">
   <h3>{correction?"Correct "+correction.number+" (new revision)":allowanceMode?"Request Allowance":"New expense claim draft"}</h3>
   <div className="cg-fin-invoice-layout"><form className="cg-fin-form cg-claim-editor-form" onSubmit={e=>void save(e)}>
    <label className="cg-fin-field">Expense category *
     <input required minLength={2} maxLength={80} disabled={saving||uncertain} value={form.category}
      onChange={e=>change("category",e.target.value)} placeholder="e.g. Travel"/>
     {fieldError?.name==="category"&&<span role="alert">{fieldError.message}</span>}</label>
    <label className="cg-fin-field">Expense date *
     <input type="date" required disabled={saving||uncertain} value={form.expenseDate}
      onChange={e=>change("expenseDate",e.target.value)}/>
     {fieldError?.name==="expenseDate"&&<span role="alert">{fieldError.message}</span>}</label>
    <label className="cg-fin-field">Amount in rupees *
     <input required type="text" inputMode="decimal" disabled={saving||uncertain} value={form.amount}
      onChange={e=>change("amount",e.target.value)}
      placeholder="0.00" pattern="(0|[1-9][0-9]*)(\.[0-9]{1,2})?"/>
     {fieldError?.name==="amount"&&<span role="alert">{fieldError.message}</span>}</label>
    <label className="cg-fin-field">Purpose *
     <textarea required minLength={3} maxLength={allowanceMode?180:500} rows={3}
      disabled={saving||uncertain} value={form.purpose} onChange={e=>change("purpose",e.target.value)}/>
     {fieldError?.name==="purpose"&&<span role="alert">{fieldError.message}</span>}</label>
    {uncertain&&<p role="alert">The original result is unknown. Retry this exact request before editing or starting another claim.</p>}
    {allowanceMode&&<label className="cg-fin-field">Description / breakdown<textarea maxLength={300} rows={3} disabled={saving||uncertain} value={form.breakdown??""} onChange={e=>change("breakdown",e.target.value)}/>{fieldError?.name==="breakdown"&&<span role="alert">{fieldError.message}</span>}</label>}
    <p className="cg-fin-help">Save your claim first, then attach its real privately scanned bill below. A separate protected reviewer must approve it before posting or payment.</p>
    <button className="primary" type="submit" disabled={saving}>
     {saving?"Checking the draft…":uncertain?"Retry original request":correction?"Save corrected claim draft":"Save claim draft"}</button>
   </form><aside className="cg-fin-invoice-side"><section className="cg-fin-rail-card"><h3>Expense Summary</h3><dl><div><dt>Claim type</dt><dd>{form.category||"Not entered"}</dd></div><div><dt>Date</dt><dd>{form.expenseDate||"Not entered"}</dd></div><div><dt>Requested amount</dt><dd>{form.amount?"₹"+form.amount:"Not entered"}</dd></div></dl></section><section className="cg-fin-rail-card"><h3>Approval Workflow</h3><p>Save draft → Upload verified bill → Submit for protected review → Finance posting → Verified payout.</p></section></aside></div>
  </div>}
  {canView&&!initialCreate&&<div className="cg-fin-table-wrap" hidden={drawer}>
   <h3>{allowanceMode?"My allowance requests":"My expense claims"}</h3>
   {!initialRef&&(!allowanceMode||eligible)&&<div className="cg-fin-filters">{allowanceMode&&<p>Totals cover all allowance records for your current employment; drafts are excluded from requested amounts.</p>}<label className="cg-fin-field">Search claims<input value={search} maxLength={80} onChange={e=>setSearch(e.target.value)} placeholder="Claim, category or purpose"/></label><button type="button" disabled={saving||uncertain} onClick={()=>{setOffset(0);setAppliedSearch(search);}}>Search</button><label className="cg-fin-field">Status<select value={filter} disabled={saving||uncertain} onChange={e=>{setOffset(0);setFilter(e.target.value);}}>{filters.map(v=><option key={v} value={v}>{filterLabel(v)}</option>)}</select></label></div>}
   {loading&&<p className="cg-module-loading" role="status">Loading current claim records…</p>}
   {!loading&&<AdminDataTable label="My expense claims" empty={!visible.length&&!notice} emptyMessage="No matching claims."><thead><tr>
    <th>Claim No.</th><th>Expense date</th><th>Category</th><th>Purpose</th>
    <th>Amount</th><th>Status</th>{allowCreate&&<th>Action</th>}</tr></thead><tbody>
    {visible.map(c=><tr key={c.claimRef}><td>{dedicatedRoutes&&!initialRef?<Link href={"/admin/finance/claims/"+encodeURIComponent(c.claimRef)} prefetch={false}>{c.claimNumber}</Link>:<strong>{c.claimNumber}</strong>}</td>
     <td>{c.expenseDate}</td><td>{c.category}</td><td>{c.purpose}</td>
     <td className="cg-fin-money">{money(c.amountMinor)}</td>
     <td><AdminStatus tone={c.status==="REJECTED"?"danger":c.status==="APPROVED"?"success":c.status==="DRAFT"||c.status==="RETURNED"?"warning":"info"}>{claimStatus(c)}</AdminStatus></td>
     {allowCreate&&<td>{c.status==="RETURNED"&&
       <button type="button" disabled={saving||uncertain} onClick={()=>{
        setDrawer(true);setCorrection({ref:c.claimRef,version:c.version,number:c.claimNumber});
        setForm({...(allowanceMode?splitPurpose(c.purpose):{purpose:c.purpose}),category:c.category,expenseDate:c.expenseDate,
         amount:(BigInt(c.amountMinor)/100n).toString()+"."+(BigInt(c.amountMinor)%100n).toString().padStart(2,"0")});
        setPendingKey(null);setFeedback("");setFieldError(null);
       }}>Correct returned claim</button>}
      {c.status==="DRAFT"&&canUploadBill&&
      <button type="button" aria-expanded={openClaim===c.claimRef}
       onClick={()=>setOpenClaim(v=>v===c.claimRef?null:c.claimRef)}>
       {openClaim===c.claimRef?"Hide bill upload":"Upload verified bill"}</button>}
     </td>}</tr>)}
   </tbody></AdminDataTable>}
   {allowCreate&&canUploadBill&&visible.filter(c=>c.status==="DRAFT"&&c.claimRef===openClaim)
    .map(c=><FinanceClaimBillTools key={c.claimRef} claimRef={c.claimRef}
      version={c.version} onSubmitted={()=>{setOpenClaim(null);void refresh();}}/>)}
   {!initialRef&&<AdminTablePagination offset={offset} count={visible.length} pageSize={30} nextOffset={nextOffset} busy={loading} onPage={setOffset}/>}
  </div>}
 </section>;
}
