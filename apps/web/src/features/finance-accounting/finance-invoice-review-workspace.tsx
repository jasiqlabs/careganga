"use client";
import {AdminDataTable,AdminTablePagination,AdminStatus} from "../../shared/admin-data-table";
import {useEffect,useRef,useState} from "react";
type Case={caseRef:string;caseNumber:string;invoiceNumber:string;status:string;revision:number};
type Detail={caseRef:string;caseNumber:string;status:string;revision:number;
 source:{invoiceNumber:string;draft:{info?:Record<string,unknown>;items?:Record<string,unknown>;
 payment?:Record<string,unknown>}}};
const message=async(r:Response)=>{
 const d:unknown=await r.json().catch(()=>null);
 return d&&typeof d==="object"&&"message" in d&&typeof d.message==="string"?
  d.message:"Protected invoice decision is not confirmed. Refresh its original case.";
};
export function FinanceInvoiceReviewWorkspace({canConfigure}:{canConfigure:boolean}){
 const [list,setList]=useState<Case[]>([]);
 const lock=useRef(false),generation=useRef(0);
 const [loading,setLoading]=useState(true);
 const [offset,setOffset]=useState(0),[nextOffset,setNextOffset]=useState<number|null>(null);
 const [current,setCurrent]=useState<Detail|null>(null);
 const [configured,setConfigured]=useState<boolean|null>(null);
 const [password,setPassword]=useState("");
 const [setupPassword,setSetupPassword]=useState("");
 const [remarks,setRemarks]=useState("");
 const [action,setAction]=useState<"APPROVE"|"RETURN"|"REJECT">("APPROVE");
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const [busy,setBusy]=useState(false);
 async function load(){
  const n=++generation.current;setLoading(true);setError("");
  try{
   const [p,r]=await Promise.all([
    fetch("/api/finance-invoice-review/process",{cache:"no-store"}),
    fetch("/api/finance-invoice-review/cases?offset="+offset,{cache:"no-store"})]);
   if(!p.ok||!r.ok)throw Error(await message(!p.ok?p:r));
   const a=await p.json() as {configured?:boolean};
   const b=await r.json() as {cases?:Case[];nextOffset?:number|null};
   if(typeof a.configured!=="boolean"||!Array.isArray(b.cases))
    throw Error("Cannot verify the original review process.");
   if(n===generation.current){setConfigured(a.configured);setList(b.cases);setNextOffset(b.nextOffset??null);}
  }catch(e){if(n===generation.current)setError(e instanceof Error?e.message:"Protected review is unavailable.");}finally{if(n===generation.current)setLoading(false);}
 }
 useEffect(()=>{void load();return()=>{generation.current++;};},[offset]);
 async function detail(id:string){
  setBusy(true);setError("");
  try{
   const res=await fetch("/api/finance-invoice-review/cases/"+id,{cache:"no-store"});
   if(!res.ok)throw Error(await message(res));
   const d=await res.json() as Detail;
   if(!d.source?.invoiceNumber)throw Error("Cannot verify original invoice source.");
   setCurrent(d);setRemarks("");setPassword("");
  }catch(e){setError(e instanceof Error?e.message:"Reviewer case could not be read.");}
  finally{setBusy(false);}
 }
 async function configure(){
  if(busy||!canConfigure)return;
  setBusy(true);setError("");
  try{
   const res=await fetch("/api/finance-invoice-review/process",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({currentPassword:setupPassword})});
   if(!res.ok)throw Error(await message(res));
   setSetupPassword("");setConfigured(true);
   setNotice("Protected original invoice reviewer process is configured.");void load();
  }catch(e){setError(e instanceof Error?e.message:"Review configuration is unavailable.");}
  finally{setBusy(false);}
 }
 async function decide(){
  if(!current||busy||lock.current)return;
  lock.current=true;setBusy(true);setError("");setNotice("");
  try{
   const res=await fetch("/api/finance-invoice-review/cases/"+current.caseRef+"/decisions",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({action,remarks,currentPassword:password,
     expectedRevision:current.revision,requestKey:crypto.randomUUID()})});
   if(!res.ok)throw Error(await message(res));
   const result=await res.json() as {confirmed?:boolean;status?:string};
   if(!result.confirmed)throw Error("Reviewer outcome is uncertain. Refresh original case.");
   setNotice("Protected review: "+result.status+". Finance posting and payment remain separate.");
   setCurrent(null);setPassword("");void load();
  }catch(e){setError(e instanceof Error?e.message:"Original decision cannot be confirmed.");
   setPassword("");}
  finally{lock.current=false;setBusy(false);}
 }
 return <section className="cg-fin-manual">
  <div className="cg-fin-toolbar"><div><h1>Invoice Approval Queue</h1>
   <p>Different authorized reviewer, frozen source, explicit password confirmation.</p></div>
   <button type="button" onClick={()=>void load()}>Refresh</button></div>
  {error&&<p role="alert" className="cg-fin-notice">{error}</p>}
  {notice&&<p role="status" className="cg-fin-notice">{notice}</p>}
  {configured===false&&<section className="cg-fin-card">
   <h3>Invoice reviewer process not configured</h3>
   {canConfigure&&<><input type="password" placeholder="Current administrator password"
    autoComplete="current-password" aria-label="Current administrator password"
    value={setupPassword} onChange={e=>setSetupPassword(e.target.value)}/>
    <button type="button" onClick={()=>void configure()}
     disabled={busy||setupPassword.length<8}>Configure protected invoice review</button></>}
  </section>}
  <div className="cg-fin-table-wrap"><AdminDataTable label="Invoice review queue" empty={!loading&&!error&&!list.length} emptyMessage="No invoice review cases.">
   <thead><tr><th>Review Case</th><th>Invoice</th><th>Status</th><th>Action</th></tr></thead>
   <tbody>{list.map(v=><tr key={v.caseRef}><td>{v.caseNumber}</td>
    <td>{v.invoiceNumber}</td><td><AdminStatus tone={v.status==="APPROVED"?"success":v.status==="REJECTED"?"danger":"info"}>{v.status.replaceAll("_"," ")}</AdminStatus></td>
    <td><button type="button" disabled={busy} onClick={()=>void detail(v.caseRef)}>Review invoice</button></td>
   </tr>)}</tbody></AdminDataTable>{loading&&<p role="status">Loading review queue…</p>}
   <AdminTablePagination offset={offset} count={list.length} pageSize={40} nextOffset={nextOffset} busy={busy||loading} onPage={setOffset}/>
  </div>
  {current&&<div className="drawer-backdrop"><div role="dialog" aria-modal="true"
    aria-labelledby="cg-invoice-review-heading" className="role-drawer cg-fin-drawer cg-approval-drawer">
    <div className="cg-fin-drawer-header"><h3 id="cg-invoice-review-heading">
     {current.source.invoiceNumber}</h3>
     <button type="button" disabled={busy} onClick={()=>setCurrent(null)} aria-label="Close">×</button></div>
    <p>Original case: {current.caseNumber} · {current.status}</p>
    <p>Counterparty: {String(current.source.draft.info?.counterpartyName??"Unavailable")}</p>
    {typeof current.source.draft.info?.inventoryReceiptNumber==="string"&&<p>Inventory receipt: {String(current.source.draft.info.inventoryReceiptNumber)} · {String(current.source.draft.info.inventorySupplierName??"Supplier")}</p>}
    <p>Purpose: {String(current.source.draft.info?.purpose??"Unavailable")}</p>
    <p>Invoice total (minor INR units): {String(current.source.draft.items?.totalMinor??"Unavailable")}</p>
    <p>Expected payment: {String(current.source.draft.payment?.expectedPaymentMethod??"Not specified").replaceAll("_"," ")}</p><p>Payment terms: {String(current.source.draft.payment?.terms??"Not entered")}</p>
    {Array.isArray(current.source.draft.items?.rows)&&<AdminDataTable label="Frozen invoice items"><thead><tr><th>Item</th><th>Category</th><th>Unit</th><th>Quantity</th><th>Total (minor INR)</th></tr></thead><tbody>{current.source.draft.items.rows.map((r:Record<string,unknown>,i:number)=><tr key={i}><td>{String(r.description??"")}</td><td>{String(r.category??"—")}</td><td>{String(r.unit??"—")}</td><td>{String(r.quantity??"—")}</td><td>{String(r.lineTotalMinor??"—")}</td></tr>)}</tbody></AdminDataTable>}
    <p>Item lines are frozen to the original reviewer case. This is not a bank payment.</p>
    {["SUBMITTED","IN_REVIEW"].includes(current.status)&&<>
     <section className="cg-review-decision"><h3>Choose your decision</h3><div className="cg-review-options" role="group" aria-label="Invoice decision">{(["APPROVE","RETURN","REJECT"] as const).map(v=><button key={v} type="button" disabled={busy} aria-pressed={action===v} data-decision={v} onClick={()=>setAction(v)}>{v==="APPROVE"?"Approve":v==="RETURN"?"Return for correction":"Reject"}</button>)}</div></section>
     <label className="cg-fin-field">Remarks
      <textarea value={remarks} maxLength={500} rows={3}
       onChange={e=>setRemarks(e.target.value)}/></label>
     <label className="cg-fin-field">Current password
      <input type="password" autoComplete="current-password" value={password}
       onChange={e=>setPassword(e.target.value)}/></label>
     <button className="primary" type="button" disabled={busy||password.length<8}
      onClick={()=>void decide()}>{action==="APPROVE"?"Confirm Approval":action==="RETURN"?"Return for Correction":"Confirm Rejection"}</button>
    </>}
   </div></div>}
 </section>;
}
