"use client";
import {AdminDataTable,AdminTablePagination,AdminStatus} from "../../shared/admin-data-table";
import {useCallback,useEffect,useState,useRef} from "react";
import {useRouter} from "next/navigation";
type Claim={claimRef:string;claimNumber:string;category:string;purpose:string;
 expenseDate:string;amountMinor:string;status:string;version:number;
 approvalCaseRef:string|null;payableVoucherNumber:string|null;payoutVoucherNumber:string|null};
type ClaimDashboard={cards:{total:number;draft:number;pending:number;approved:number;
 returned:number;rejected:number;claimedMinor:string;approvedMinor:string;pendingMinor?:string;rejectedMinor?:string;payableMinor?:string};
 monthly:{month:string;count:number;amountMinor:string}[];
 categories:{category:string;count:number;amountMinor:string}[];explanation:string};
type Voucher={voucherRef:string;voucherNumber:string;type:string;
 totalMinor:string;kind:string|null};
async function failure(res:Response):Promise<string>{
 const raw:unknown=await res.json().catch(()=>null);
 if(raw&&typeof raw==="object"&&!Array.isArray(raw)&&"message" in raw&&
  typeof raw.message==="string"&&raw.message.length<=300)return raw.message;
 return res.status===403?"Your current role cannot manage reimbursements.":
  res.status===409?"The original claim or posted voucher changed. Refresh before proceeding.":
  "The result cannot be confirmed. Check the existing claim state before repeating the request.";
}
const money=(x:string)=>{try{if(!/^-?\d+$/.test(x))throw Error("Invalid amount");let n=BigInt(x);return "₹"+(n/100n).toLocaleString("en-IN")+
 "."+(n%100n).toString().padStart(2,"0");}catch{return "Amount unavailable";}};
export function FinanceClaimManagementWorkspace({allowanceMode=false,initialRef,dedicatedRoutes=false,canCreate=false,refreshToken=0}:{allowanceMode?:boolean;initialRef?:string;dedicatedRoutes?:boolean;canCreate?:boolean;refreshToken?:number}={}){
 const router=useRouter();
 const [month,setMonth]=useState(()=>allowanceMode?"":new Date(Date.now()+19800000).toISOString().slice(0,7));
 const [category,setCategory]=useState("");
 const source=allowanceMode?"HR_ALLOWANCE":"ALL";
 const generation=useRef(0),detailGeneration=useRef(0),writeInFlight=useRef(false);
 const [claims,setClaims]=useState<Claim[]>([]);
 const [dashboard,setDashboard]=useState<ClaimDashboard|null>(null);
 const [dashboardError,setDashboardError]=useState("");
 const [dashboardTick,setDashboardTick]=useState(0);
 const [offset,setOffset]=useState(0);
 const [statusFilter,setStatusFilter]=useState("ALL"),[query,setQuery]=useState(""),[appliedQuery,setAppliedQuery]=useState("");
 const [next,setNext]=useState<number|null>(null);
 const [focused,setFocused]=useState<Claim|null>(null);
 const [vouchers,setVouchers]=useState<Voucher[]>([]);
 const [selection,setSelection]=useState("");
 const [kind,setKind]=useState<"PAYABLE"|"PAYOUT">("PAYABLE");
 const [pending,setPending]=useState<{key:string;path:string;body:Record<string,unknown>}|null>(null);
 const [busy,setBusy]=useState(false);
 const [exporting,setExporting]=useState(false);
 const [loading,setLoading]=useState(false);
 const [error,setError]=useState("");
 const [feedback,setFeedback]=useState("");
 const [detailLoading,setDetailLoading]=useState(false),[detailError,setDetailError]=useState("");
 const refresh=useCallback(async()=>{
  const current=++generation.current;
  if(initialRef)return;
  setLoading(true);setError("");
  try{
   const res=await fetch("/api/finance/claims/managed?"+new URLSearchParams({offset:String(offset),status:statusFilter,q:appliedQuery,source,month,category}),{cache:"no-store"});
   if(!res.ok)throw Error(await failure(res));
   const raw:unknown=await res.json();
   if(!raw||typeof raw!=="object"||!("claims" in raw)||!Array.isArray(raw.claims))
    throw Error("The original reimbursement register could not be verified.");
   if(current!==generation.current)return;
   setClaims(raw.claims as Claim[]);
   setNext("nextOffset" in raw&&typeof raw.nextOffset==="number"?raw.nextOffset:null);
  }catch(e){if(current===generation.current){setClaims([]);setNext(null);setError(e instanceof Error?e.message:
   "The reimbursement register is unavailable.");}}
  finally{if(current===generation.current)setLoading(false);}
 },[offset,statusFilter,appliedQuery,source,month,category,initialRef,refreshToken]);
 useEffect(()=>{void refresh();return()=>{generation.current++;};},[refresh]);
 useEffect(()=>()=>{detailGeneration.current++;},[]);
 useEffect(()=>{
  if(initialRef)return;
  let active=true;setDashboard(null);setDashboardError("");
  void(async()=>{
   try{
    const response=await fetch("/api/finance/claims/dashboard?"+new URLSearchParams({source,month}),{cache:"no-store"});
    if(!response.ok)throw Error(await failure(response));
    const raw:unknown=await response.json();
    if(!raw||typeof raw!=="object"||!("cards" in raw)||
      !raw.cards||typeof raw.cards!=="object"||
      !("monthly" in raw)||!Array.isArray(raw.monthly)||
      !("categories" in raw)||!Array.isArray(raw.categories))
     throw Error("Original claim trends are not available. Refresh.");
    if(active){setDashboard(raw as ClaimDashboard);setDashboardError("");}
   }catch(e){if(active){setDashboard(null);setDashboardError(e instanceof Error?e.message:
     "Original reimbursement totals are unavailable.");}}
  })();
  return()=>{active=false;};
 },[dashboardTick,refreshToken,source,month,initialRef]);

 function closeDetail(){detailGeneration.current++;setFocused(null);setVouchers([]);setSelection("");setDetailLoading(false);setDetailError("");}
 async function open(c:Claim,fromDetailLoad=false){
  if(!fromDetailLoad&&(busy||pending||writeInFlight.current))return;
  const current=++detailGeneration.current;
  setFocused(c);setVouchers([]);setSelection("");if(!fromDetailLoad)setFeedback("");setDetailError("");setDetailLoading(false);setKind("PAYABLE");
  if(c.status!=="APPROVED")return;
  setDetailLoading(true);
  try{
   const res=await fetch("/api/finance/claims/"+c.claimRef+"/eligible-vouchers",{cache:"no-store"});
   if(!res.ok)throw Error(await failure(res));
   const raw:unknown=await res.json();
   if(!raw||typeof raw!=="object"||!("vouchers" in raw)||
      !Array.isArray(raw.vouchers))throw Error("Posted source vouchers could not be verified.");
   if(current===detailGeneration.current)setVouchers(raw.vouchers as Voucher[]);
  }catch(e){if(current===detailGeneration.current)setDetailError(e instanceof Error?e.message:
   "Cannot load approved original voucher sources.");}
  finally{if(current===detailGeneration.current)setDetailLoading(false);}
 }
 useEffect(()=>{if(!initialRef)return;let live=true;setLoading(true);setError("");void(async()=>{try{const res=await fetch("/api/finance/claims/"+encodeURIComponent(initialRef)+"/managed-detail",{cache:"no-store"});if(!res.ok)throw Error(await failure(res));const c=await res.json() as Claim;if(c.claimRef!==initialRef)throw Error("Claim detail unavailable.");if(live)await open(c,true);}catch(e){if(live)setError(e instanceof Error?e.message:"Claim detail unavailable.");}finally{if(live)setLoading(false);}})();return()=>{live=false;};},[initialRef,dashboardTick]);
 async function send(path:string,body:Record<string,unknown>){
  if(busy||writeInFlight.current)return;
  const key=pending?.key??crypto.randomUUID();
  const request={key,path,body};
  if(pending&&(pending.path!==path||JSON.stringify(pending.body)!==JSON.stringify(body))){
   setFeedback("A previous result is still uncertain. Check that original request before changing it.");
   return;
  }
  writeInFlight.current=true;setPending(request);setBusy(true);setFeedback("");
  try{
   const res=await fetch("/api/finance/"+path,{method:"POST",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({...body,requestKey:key})});
   if(!res.ok)throw Error(await failure(res));
   const raw:unknown=await res.json();
   if(!raw||typeof raw!=="object"||!("confirmed" in raw)||raw.confirmed!==true)
    throw Error("The outcome could not be confirmed. Check original request status.");
   setPending(null);closeDetail();setDashboardTick(v=>v+1);
   setFeedback("The original Finance source was updated. Posting and verified payment remain distinct.");
   await refresh();
  }catch(e){
   try{
    const check=await fetch("/api/finance/claims/workflow-commands/"+key,{cache:"no-store"});
    if(check.ok){
     const result=await check.json() as {confirmed?:boolean;status?:string};
     if(result.confirmed){
      setPending(null);closeDetail();setDashboardTick(v=>v+1);setFeedback("The original request is confirmed: "+(result.status??"Updated")+".");
      void refresh();return;
     }
    }
   }catch{/* No invented write result. */}
   setFeedback(e instanceof Error?e.message:
    "The original update could not be confirmed. Check its request status.");
  }finally{writeInFlight.current=false;setBusy(false);}
 }
 async function exportClaims(){
  if(exporting||loading||initialRef)return;
  setExporting(true);setFeedback("");
  try{
   let pageOffset=0;const records:Claim[]=[];
   while(true){
    const r=await fetch("/api/finance/claims/managed?"+new URLSearchParams({offset:String(pageOffset),status:statusFilter,q:appliedQuery,source,month,category}),{cache:"no-store"});
    if(!r.ok)throw Error(await failure(r));
    const v=await r.json() as {claims:Claim[];nextOffset:number|null};
    if(!Array.isArray(v.claims))throw Error("Expense export unavailable.");
    records.push(...v.claims);
    if(records.length>2000)throw Error("Narrow the filters to export up to 2,000 claims.");
    if(v.nextOffset===null)break;
    if(typeof v.nextOffset!=="number"||!Number.isSafeInteger(v.nextOffset)||v.nextOffset<=pageOffset)throw Error("Expense export page unavailable.");
    pageOffset=v.nextOffset;
   }
   const cell=(x:unknown)=>{const raw=String(x??"").replace(/[\r\n]/g," ").replace(/"/g,'""');return '"'+(/^\s*[=+\-@]/.test(raw)?"'"+raw:raw)+'"';};
   const lines=[["Claim ID","Expense date","Purpose","Expense type","Amount (minor units)","Status","Payable voucher","Payout voucher"],...records.map(r=>[r.claimNumber,r.expenseDate,r.purpose,r.category,r.amountMinor,r.status,r.payableVoucherNumber??"",r.payoutVoucherNumber??""])].map(row=>row.map(cell).join(",")).join("\r\n");
   const url=URL.createObjectURL(new Blob([lines],{type:"text/csv;charset=utf-8"})),a=document.createElement("a");
   a.href=url;a.download="CareGanga-expense-claims.csv";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);setFeedback("Filtered expense claims exported.");
  }catch(e){setFeedback(e instanceof Error?e.message:"Expense export could not be verified.");}
  finally{setExporting(false);}
 }
 return <section className="cg-fin-manual cg-reference-claims cg-expense-reference" aria-label="Actual reimbursement finance register">
  <div className="cg-fin-toolbar"><div><h2>{initialRef?"Expense Claim Details":allowanceMode?"Staff Allowance Requests":"Expense Management"}</h2>
   <p>Link only original approved claims to the matching posted expense payable and separately verified payout.</p>
  </div><div className="cg-fin-toolbar-actions">{initialRef?<button type="button" disabled={busy||Boolean(pending)} onClick={()=>router.push("/admin/finance/claims")}>Back to Expenses</button>:<>{!allowanceMode&&<label className="cg-fin-field">Expense month<input type="month" value={month} onChange={e=>{setMonth(e.target.value);setCategory("");setOffset(0);}}/></label>}<button type="button" disabled={loading} onClick={()=>{setDashboardTick(v=>v+1);void refresh();}}>Refresh</button>{canCreate&&!allowanceMode&&<button className="primary" type="button" onClick={()=>router.push("/admin/finance/claims/new")}>+ Create Expense Claim</button>}</>}</div></div>
  {!initialRef&&!allowanceMode&&<p className="cg-fin-help">Summary period: {month||"All months"}. The payable card counts approved claims with a posted, non-reversed payable and no verified, non-reversed payout.</p>}
  {dashboardError&&<p role="alert" className="cg-fin-notice">{dashboardError}</p>}
  {!initialRef&&dashboard&&<div className="cg-fin-voucher-dashboard" aria-label="Actual reimbursement request trends">
   <div className="cg-fin-dashboard-title"><div><h3>{allowanceMode?"Staff allowance overview":"Expenses overview"}</h3>
    <p>{dashboard.explanation}</p></div></div>
   <div className="cg-fin-voucher-tiles">
    {[
     ...(allowanceMode?[{label:"Total claims",value:String(dashboard.cards.total)},{label:"Awaiting approval",value:String(dashboard.cards.pending)},{label:"Approved requests",value:String(dashboard.cards.approved)},{label:"Returned / Rejected",value:String(dashboard.cards.returned+dashboard.cards.rejected)}]:[
      {label:"Total claimed (not posted)",value:money(dashboard.cards.claimedMinor)},
      {label:"Total approved expense",value:money(dashboard.cards.approvedMinor)},
      {label:"Linked unpaid payable",value:money(dashboard.cards.payableMinor??"")},
      {label:"Pending expense",value:money(dashboard.cards.pendingMinor??"")},
      {label:"Rejected expense",value:money(dashboard.cards.rejectedMinor??"")}
     ])
    ].map((card,i)=><article className="cg-fin-voucher-tile" key={card.label}><span className="cg-fin-reference-metric-symbol" data-color={i} aria-hidden="true">{["▤","✓","▣","◷","⊗"][i]}</span><div><p className="cg-fin-tile-label">{card.label}</p><strong>{card.value}</strong></div></article>)}
   </div>
   {!allowanceMode&&<div className="cg-fin-voucher-charts cg-claim-dashboard-charts">
    <article className="cg-fin-voucher-chart"><h4>Expense Overview {month?"("+month+")":""}</h4>
     {!dashboard.cards.total?<p className="cg-fd-empty">No expense claims in the selected period.</p>:<dl>{dashboard.categories.map(v=><div key={v.category}><dt>{v.category}</dt><dd>{money(v.amountMinor)}</dd></div>)}</dl>}<button type="button" disabled={loading||exporting} onClick={()=>void exportClaims()}>Download Expense Sheet (CSV)</button><details><summary>12-month request history</summary>{!dashboard.monthly.length?<p>No requests in the last 12 months.</p>:
      <div className="cg-fin-month-bars" role="img" aria-label="Monthly original expense claim counts">
       {dashboard.monthly.map(m=><div key={m.month} className="cg-fin-month">
        <span title={m.month+": "+m.count+" claim(s)"} style={{height:
         Math.max(4,100*m.count/Math.max(1,...dashboard.monthly.map(v=>v.count)))+"%"}}/>
        <small>{m.month.slice(5)}</small></div>)}
      </div>}</details>
    </article>
    <article className="cg-fin-voucher-chart"><h4>Requested categories — not ledger expenses</h4>
     {!dashboard.categories.length?<p>No claim categories recorded.</p>:
      <AdminDataTable label="Expense categories"><thead><tr><th>Category</th><th>Claims</th>
       <th>Requested value</th></tr></thead><tbody>
       {dashboard.categories.map(v=><tr key={v.category}><td>{v.category}</td>
        <td>{v.count}</td><td>{money(v.amountMinor)}</td></tr>)}
      </tbody></AdminDataTable>}
    </article>
    <article className="cg-fin-voucher-chart"><h4>This Month Summary</h4><dl>{[["Total claims",dashboard.cards.total],["Approved claims",dashboard.cards.approved],["Pending claims",dashboard.cards.pending],["Rejected claims",dashboard.cards.rejected],["Draft",dashboard.cards.draft],["Returned",dashboard.cards.returned],["Total amount",money(dashboard.cards.claimedMinor)]].map(([label,value])=><div key={String(label)}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><p className="cg-fin-help">Original claim review states, not payments.</p></article>
   </div>}
  </div>}
  {error&&<p role="alert" className="cg-fin-notice">{error}</p>}
  {feedback&&<p role="status" className="cg-fin-notice">{feedback}</p>}
  {loading&&<p role="status">Checking current reimbursement records…</p>}
  {!initialRef&&<div className={allowanceMode?"cg-fin-register-main":"cg-fin-register-grid"}><div className="cg-fin-register-main">
  {!allowanceMode&&dashboard&&<div className="cg-fin-toolbar-actions" role="group" aria-label="Expense approval status">{[["ALL","All Claims",dashboard.cards.total],["SUBMITTED","Pending",dashboard.cards.pending],["APPROVED","Approved",dashboard.cards.approved],["REJECTED","Rejected",dashboard.cards.rejected]].map(([key,label,count])=><button type="button" key={String(key)} aria-pressed={statusFilter===key} onClick={()=>{setStatusFilter(String(key));setOffset(0);}}>{label} ({count})</button>)}</div>}
  <form className="cg-fin-filters" onSubmit={e=>{e.preventDefault();setOffset(0);setAppliedQuery(query.trim());}}><label className="cg-fin-field">{allowanceMode?"Search staff allowance requests":"Search expense claims"}<input type="search" value={query} maxLength={80} onChange={e=>setQuery(e.target.value)}/></label><label className="cg-fin-field">Status<select value={statusFilter} onChange={e=>{setOffset(0);setStatusFilter(e.target.value);}}>{["ALL","DRAFT","SUBMITTED","APPROVED","RETURNED","REJECTED"].map(v=><option key={v} value={v}>{v==="ALL"?"All":v[0]+v.slice(1).toLowerCase()}</option>)}</select></label>{!allowanceMode&&<label className="cg-fin-field">Expense type<select value={category} onChange={e=>{setCategory(e.target.value);setOffset(0);}}><option value="">All expense types</option>{dashboard?.categories.map(c=><option key={c.category} value={c.category}>{c.category}</option>)}</select></label>}<button type="submit" className="primary">Search</button><button type="button" disabled={loading||exporting} onClick={()=>void exportClaims()}>{exporting?"Exporting…":"Export"}</button><button type="button" onClick={()=>{setOffset(0);setStatusFilter("ALL");setCategory("");setQuery("");setAppliedQuery("");}}>Reset</button></form>
  {!loading&&!error&&<div className="cg-fin-table-wrap">
   <AdminDataTable label="Expense claim register" empty={!claims.length} emptyMessage="No matching expense claims."><thead><tr><th>Claim ID</th><th>Date</th><th>Purpose</th><th>Expense Type</th>
    <th>Amount</th><th>Review</th><th>Payable</th><th>Payout</th><th>Action</th></tr></thead>
   <tbody>{claims.map(c=><tr key={c.claimRef}>
    <td><button type="button" className="cg-fin-link" disabled={busy||Boolean(pending)} onClick={()=>{if(dedicatedRoutes)router.push("/admin/finance/claims/"+encodeURIComponent(c.claimRef)+"/manage");else void open(c);}}>{c.claimNumber}</button></td><td>{c.expenseDate}</td><td>{c.purpose}</td><td>{c.category}</td>
    <td className="cg-fin-money">{money(c.amountMinor)}</td>
    <td><AdminStatus tone={c.status==="APPROVED"?"success":c.status==="REJECTED"?"danger":c.status==="DRAFT"||c.status==="RETURNED"?"warning":"info"}>{c.status==="APPROVED"?"Approved — financial posting separate":
     c.status==="SUBMITTED"?"Pending approval":c.status==="DRAFT"?"Draft — no effect":
     c.status==="REJECTED"?"Rejected":c.status==="RETURNED"?"Returned":"Check status"}</AdminStatus></td>
    <td>{c.payableVoucherNumber??"Not posted"}</td>
    <td>{c.payoutVoucherNumber??"Not verified or linked"}</td>
    <td><button type="button" disabled={busy||Boolean(pending)} onClick={()=>{if(dedicatedRoutes)router.push("/admin/finance/claims/"+encodeURIComponent(c.claimRef)+"/manage");else void open(c);}}>View</button></td>
   </tr>)}</tbody></AdminDataTable>
   <AdminTablePagination offset={offset} count={claims.length} pageSize={30} nextOffset={next} busy={loading} onPage={setOffset}/>
  </div>}
  {!allowanceMode&&canCreate&&<article className="cg-fin-voucher-chart"><h4>Create Expense Claim — Quick Upload</h4><div className="cg-fin-reference-quick-upload"><strong>Add a bill or receipt with your claim</strong><small>Create a draft first, then attach the private verified document.</small><button type="button" className="primary" onClick={()=>router.push("/admin/finance/claims/new")}>Create Claim &amp; Attach Bill</button></div></article>}
  </div>{!allowanceMode&&<aside className="cg-fin-register-side"><article className="cg-fin-voucher-chart"><h4>Expense Summary</h4>{dashboard?<><dl>{[["Total requested",money(dashboard.cards.claimedMinor)],["Approved requests",money(dashboard.cards.approvedMinor)],["Pending expense",money(dashboard.cards.pendingMinor??"")],["Linked unpaid payable",money(dashboard.cards.payableMinor??"")]].map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl><p>Claim approval is separate from the posted payable and verified payout.</p></>:<p>Summary unavailable.</p>}</article><article className="cg-fin-voucher-chart"><h4>Approval Workflow</h4><p>Draft → Review → Approved → Posted payable → Verified payout.</p></article><article className="cg-fin-voucher-chart"><h4>Quick Actions</h4><div className="cg-fin-quick-actions">{canCreate&&<button type="button" onClick={()=>router.push("/admin/finance/claims/new")}>Create claim / attach bill</button>}<button type="button" onClick={()=>{setStatusFilter("SUBMITTED");setOffset(0);}}>Pending claims</button><button type="button" disabled={loading||exporting} onClick={()=>void exportClaims()}>Download expense sheet</button></div></article></aside>}</div>
  }
  {initialRef&&error&&<button type="button" disabled={loading} onClick={()=>setDashboardTick(v=>v+1)}>Retry details</button>}
  {focused&&<div className={initialRef?"cg-fin-card":"drawer-backdrop"}><div className={initialRef?"cg-fin-manual":"role-drawer cg-fin-drawer"}
    role={initialRef?"region":"dialog"} aria-modal={initialRef?undefined:true} aria-labelledby="cg-claim-manager-heading">
   <div className="cg-fin-drawer-header"><div><p>Finance / Reimbursement</p>
    <h2 id="cg-claim-manager-heading">{focused.claimNumber}</h2></div>
    <button type="button" disabled={busy||Boolean(pending)} onClick={()=>{if(initialRef)router.push("/admin/finance/claims");else closeDetail();}}
     aria-label="Close claim finance register">{initialRef?"Back":"×"}</button></div>
   <p>{focused.category} · {money(focused.amountMinor)} · {focused.status}</p>
   <p>{focused.purpose}</p>
   {focused.status==="SUBMITTED"&&focused.approvalCaseRef&&
    <button type="button" disabled={busy||Boolean(pending)} onClick={()=>
      void send("claims/"+focused.claimRef+"/reconcile",{
       caseRef:focused.approvalCaseRef})}>
     Confirm original protected CG03 outcome</button>}
   {focused.status==="APPROVED"&&<>
    <p className="cg-fin-help">Create a genuine voucher from the approved claim in Finance Voucher Drafts.
     After independent voucher approval and journal posting, select its generated voucher number here.
     Payment requires a distinct verified bank/cash proof.</p>
    <label className="cg-fin-field">Financial effect
     <select value={kind} disabled={busy||Boolean(pending)} onChange={e=>{setKind(e.target.value as "PAYABLE"|"PAYOUT");setSelection("");}}>
      <option value="PAYABLE">Record original posted expense/payable</option>
      <option value="PAYOUT">Record separately verified payout</option>
     </select></label>
    {detailLoading&&<p role="status">Loading eligible vouchers…</p>}
    {detailError&&<div><p role="alert">{detailError}</p><button type="button" disabled={busy||Boolean(pending)} onClick={()=>void open(focused)}>Retry eligible vouchers</button></div>}
    {!detailLoading&&!detailError&&!vouchers.some(v=>v.kind===null&&v.type===(kind==="PAYABLE"?"EXPENSE":"PAYMENT"))&&<p>No eligible unlinked posted voucher for this financial effect.</p>}
    <label className="cg-fin-field">Original posted Finance voucher
     <select value={selection} disabled={busy||Boolean(pending)||detailLoading||Boolean(detailError)} onChange={e=>setSelection(e.target.value)}>
      <option value="">Select only an eligible claim-linked posted voucher</option>
      {vouchers.filter(v=>v.kind===null&&v.type===(kind==="PAYABLE"?"EXPENSE":"PAYMENT"))
       .map(v=><option value={v.voucherRef} key={v.voucherRef}>
        {v.voucherNumber} · {money(v.totalMinor)}</option>)}
     </select></label>
    <button type="button" className="primary" disabled={busy||!selection||detailLoading||Boolean(detailError)||Boolean(pending)}
     onClick={()=>void send("claims/"+focused.claimRef+"/link-voucher",{
      voucherRef:selection,linkKind:kind})}>
     Link confirmed posted {kind==="PAYABLE"?"payable":"payout"} once</button>
   </>}
   {pending&&<div><p role="alert">The previous request is unconfirmed. Retry only the same idempotent request before making another financial change.</p><button type="button" disabled={busy} onClick={()=>void send(pending.path,pending.body)}>Check / retry original request</button></div>}
  </div></div>}
 </section>;
}
