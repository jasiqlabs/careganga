"use client";
import {useEffect,useState} from "react";
import Link from "next/link";
import {ArrowLeft,CheckCircle2,Clock,FileText,RotateCcw} from "lucide-react";
import {HealthSelect} from "./health-select";
type Application={
 applicationRef:string;reference:string;type:string;name:string;
 contactName:string;phone:string;email:string|null;
 registrationNumber:string|null;address:string;district:string;state:string;
 pinCode:string;status:string;revision:number;receivedAt:string;
 reviewNote:string|null;linkedProviderRef:string|null;linkedDoctorRef:string|null;
};
type Page={applications:Application[];nextOffset:number|null};
type Option={id:string;label:string};
async function call<T>(path:string,method:"GET"|"POST"="GET",body?:unknown):Promise<T>{
 const res=await fetch("/api/health-network/"+path,{method,cache:"no-store",
  headers:body?{"Content-Type":"application/json"}:undefined,
  body:body===undefined?undefined:JSON.stringify(body)});
 const result:unknown=await res.json().catch(()=>null);
 if(!res.ok){
  const msg=result&&typeof result==="object"&&"message" in result&&
   typeof result.message==="string"?result.message:"Action not confirmed. Refresh before retrying.";
  throw new Error(msg);
 }
 return result as T;
}
const stateName=(status:string)=>status.replaceAll("_"," ").toLowerCase()
 .replace(/\b[a-z]/g,c=>c.toUpperCase());
export function PartnerApplicationInbox({canManage}:{canManage:boolean}){
 const [list,setList]=useState<Application[]>([]);
 const [offset,setOffset]=useState<number|null>(0);
 const [filter,setFilter]=useState("ALL");
 const [selected,setSelected]=useState<Application|null>(null);
 const [comment,setComment]=useState(""),[link,setLink]=useState("");
 const [options,setOptions]=useState<Option[]>([]);
 const [loading,setLoading]=useState(false),[busy,setBusy]=useState(false);
 const [message,setMessage]=useState(""),[error,setError]=useState("");
 async function refresh(status="ALL",position=0){
  if(loading)return;
  setLoading(true);setError("");
  try{
   const r=await call<Page>("partner-applications?status="+status+"&offset="+position);
   if(!r||!Array.isArray(r.applications)||
      !r.applications.every(a=>a&&typeof a.applicationRef==="string"&&
        typeof a.name==="string"&&typeof a.status==="string"&&
        Number.isInteger(a.revision))||
      !(r.nextOffset===null||Number.isInteger(r.nextOffset)))
     throw Error("The partner application list could not be verified. Refresh the page.");
   setList(prev=>position===0?r.applications:[...prev,...r.applications]);
   setOffset(r.nextOffset);
   if(position===0){setSelected(null);setLink("");setOptions([]);}
  }catch(e){setError(e instanceof Error?e.message:"Unable to read applications.");}
  finally{setLoading(false);}
 }
 useEffect(()=>{void refresh("ALL",0);},[]);
 async function choose(app:Application){
  setSelected(app);setComment("");setLink("");setOptions([]);setMessage("");setError("");
  if(!canManage||app.status==="LINKED"||app.status==="DECLINED")return;
  try{
   if(app.type==="DOCTOR"){
    const r=await call<{doctors:{doctorRef:string;name:string;status:string}[]}>("doctors?q="+encodeURIComponent(app.name));
    if(!r||!Array.isArray(r.doctors))throw Error("Matching doctors are unavailable.");
    setOptions(r.doctors.filter(v=>v.name.toLowerCase()===app.name.toLowerCase())
      .map(v=>({id:v.doctorRef,label:v.name+" · "+stateName(v.status)})));
   }else{
    const r=await call<{providers:{providerRef:string;name:string;code:string;
      type:string;status:string}[]}>("providers?offset=0&q="+encodeURIComponent(app.name));
    if(!r||!Array.isArray(r.providers))throw Error("Matching providers are unavailable.");
    setOptions(r.providers.filter(v=>v.name.toLowerCase()===app.name.toLowerCase()&&
     (app.type==="SURGERY_CENTER"?["HOSPITAL","CLINIC"].includes(v.type):
      v.type===app.type))
      .map(v=>({id:v.providerRef,label:v.name+" · "+v.code+
        " · "+stateName(v.status)})));
   }
  }catch(e){setOptions([]);setError(e instanceof Error?e.message:
    "Matching healthcare records could not be loaded. Refresh and try again.");}
 }
 async function decision(status:"IN_REVIEW"|"RETURNED"|"DECLINED"){
  if(!selected||busy||!canManage||comment.trim().length<5)return;
  setBusy(true);setError("");setMessage("");
  try{
   await call("partner-applications/"+encodeURIComponent(selected.applicationRef)+
    "/review","POST",{status,reviewNote:comment.trim(),
      expectedVersion:selected.revision});
   setMessage("Review outcome saved. This does not verify or publish a partner.");
   await refresh(filter,0);
  }catch(e){setError(e instanceof Error?e.message:"Refresh original application status.");}
  finally{setBusy(false);}
 }
 async function linkOriginal(){
  if(!selected||!link||busy||!canManage)return;
  setBusy(true);setError("");setMessage("");
  try{
   await call("partner-applications/"+encodeURIComponent(selected.applicationRef)+
    "/link-original","POST",{expectedVersion:selected.revision,
     ...(selected.type==="DOCTOR"?{doctorRef:link}:{providerRef:link})});
   setMessage("Linked to original CG14 record. Verification and publication still required.");
   await refresh(filter,0);
  }catch(e){setError(e instanceof Error?e.message:"Refresh original application before retrying.");}
  finally{setBusy(false);}
 }
 return <div className="role-workspace" style={{display:"grid",gap:18}}>
  <header className="topbar"><div><h1>Partner applications</h1>
   <p>Review pending healthcare partner requests before creating or linking
    an original CG14 provider/doctor record. No automatic verification.</p></div>
   <div className="cg-htopbar-actions">
    <Link className="cg-hback-btn" href="/admin/health-network" aria-label="Back to Healthcare Providers" title="Back to Healthcare Providers"><ArrowLeft size={18} aria-hidden="true"/></Link>
   </div>
  </header>
  {message&&<p role="status" className="notice">{message}</p>}
  {error&&<p role="alert" className="notice error">{error}</p>}
  <div className="cg-hstats-grid" aria-label="Loaded partner applications summary" aria-busy={loading}>
   <div className="cg-hstat-card cg-hstat-card--green">
    <div className="cg-hstat-icon cg-hstat-icon--green"><FileText size={19} aria-hidden="true"/></div>
    <div className="cg-hstat-meta">
     <span className="cg-hstat-label">Loaded Applications</span>
     <strong className="cg-hstat-value">{loading?"—":list.length}</strong>
    </div>
   </div>
   <div className="cg-hstat-card cg-hstat-card--amber">
    <div className="cg-hstat-icon cg-hstat-icon--amber"><Clock size={19} aria-hidden="true"/></div>
    <div className="cg-hstat-meta">
     <span className="cg-hstat-label">Pending / In Review</span>
     <strong className="cg-hstat-value">{loading?"—":list.filter(a=>["PENDING","IN_REVIEW"].includes(a.status)).length}</strong>
    </div>
   </div>
   <div className="cg-hstat-card cg-hstat-card--blue">
    <div className="cg-hstat-icon cg-hstat-icon--blue"><CheckCircle2 size={19} aria-hidden="true"/></div>
    <div className="cg-hstat-meta">
     <span className="cg-hstat-label">Linked Partners</span>
     <strong className="cg-hstat-value">{loading?"—":list.filter(a=>a.status==="LINKED").length}</strong>
    </div>
   </div>
   <div className="cg-hstat-card cg-hstat-card--purple">
    <div className="cg-hstat-icon cg-hstat-icon--purple"><RotateCcw size={19} aria-hidden="true"/></div>
    <div className="cg-hstat-meta">
     <span className="cg-hstat-label">Returned / Declined</span>
     <strong className="cg-hstat-value">{loading?"—":list.filter(a=>["RETURNED","DECLINED"].includes(a.status)).length}</strong>
    </div>
   </div>
  </div>
  <div className="cg-hbento-2">
   <section className="cg-hcard">
    <div className="cg-hcard-header"><h2>Status Breakdown (Loaded)</h2></div>
    <div className="cg-hcard-body cg-hsummary-rows">
     <div className="cg-hsummary-row"><span>Pending</span><span className="cg-hbadge cg-hbadge--pending">{list.filter(a=>a.status==="PENDING").length}</span></div>
     <div className="cg-hsummary-row"><span>Under Review</span><span className="cg-hbadge cg-hbadge--submitted">{list.filter(a=>a.status==="IN_REVIEW").length}</span></div>
     <div className="cg-hsummary-row"><span>Linked</span><span className="cg-hbadge cg-hbadge--verified">{list.filter(a=>a.status==="LINKED").length}</span></div>
     <div className="cg-hsummary-row"><span>Returned / Declined</span><span className="cg-hbadge cg-hbadge--suspended">{list.filter(a=>["RETURNED","DECLINED"].includes(a.status)).length}</span></div>
    </div>
   </section>
   <section className="cg-hcard">
    <div className="cg-hcard-header"><h2>Quick Actions</h2></div>
    <div className="cg-hcard-body cg-hquick-grid">
     <button type="button" className="cg-hquick-tile" disabled={loading||busy} onClick={()=>{setFilter("ALL");void refresh("ALL",0);}}>All Applications</button>
     <button type="button" className="cg-hquick-tile" disabled={loading||busy} onClick={()=>{setFilter("PENDING");void refresh("PENDING",0);}}>Filter Pending</button>
     <button type="button" className="cg-hquick-tile" disabled={loading||busy} onClick={()=>{setFilter("IN_REVIEW");void refresh("IN_REVIEW",0);}}>Filter Under Review</button>
     <button type="button" className="cg-hquick-tile" disabled={loading||busy} onClick={()=>{setFilter("LINKED");void refresh("LINKED",0);}}>Filter Linked</button>
     <button type="button" className="cg-hquick-tile" disabled={loading||busy} onClick={()=>void refresh(filter,0)}>Refresh Queue</button>
     <Link className="cg-hquick-tile" href="/admin/health-network">Healthcare Providers</Link>
    </div>
   </section>
  </div>
  <div className="cg-hcard">
   <div className="cg-hcard-header">
    <h2>Partner Applications ({list.length})</h2>
    <div className="cg-hcard-actions">
     <HealthSelect compact ariaLabel="Application status" value={filter} disabled={loading}
      onChange={v=>{setFilter(v);void refresh(v,0);}}
      options={["ALL","PENDING","IN_REVIEW","RETURNED","DECLINED","LINKED"].map(v=>({
        value:v,label:stateName(v)
      }))}/>
     <button type="button" className="cg-hpill-btn" disabled={loading||busy} onClick={()=>void refresh(filter,0)}>Refresh</button>
    </div>
   </div>
   {loading&&<div className="cg-hcard-body"><p role="status">Loading verified application records…</p></div>}
   {!loading&&!list.length&&<div className="cg-hcard-body"><p className="cg-module-empty" role="status">No applications match these filters.</p></div>}
   {!loading&&list.length>0&&<div className="table-wrap"><table><thead><tr>
    <th>Reference</th><th>Organization / Applicant</th><th>Type</th><th>Received</th><th>Status</th><th>Action</th>
   </tr></thead><tbody>
    {list.map(a=><tr key={a.applicationRef}>
     <td><strong>{a.reference}</strong></td><td>{a.name}</td><td>{stateName(a.type)}</td>
     <td>{new Date(a.receivedAt).toLocaleDateString("en-IN")}</td>
     <td><span className={a.status==="LINKED"?"cg-hbadge cg-hbadge--verified":a.status==="DECLINED"?"cg-hbadge cg-hbadge--suspended":a.status==="IN_REVIEW"?"cg-hbadge cg-hbadge--submitted":"cg-hbadge cg-hbadge--pending"}>{stateName(a.status)}</span></td>
     <td><button type="button" disabled={busy} onClick={()=>void choose(a)}>View application</button></td>
    </tr>)}
   </tbody></table></div>}
   {offset!==null&&<div className="cg-hcard-body"><button type="button" disabled={loading||busy}
     onClick={()=>void refresh(filter,offset)}>Load more</button></div>}
  </div>
  {selected&&<section className="form-section" style={{display:"grid",gap:12}}>
   <h2>Application {selected.reference}</h2>
   <p>Status: <strong>{stateName(selected.status)}</strong>.
    This application is not partner verification.</p>
   <p>Contact: {selected.contactName} · {selected.phone}
    {selected.email?" · "+selected.email:""}</p>
   <p>Registration: {selected.registrationNumber??"Evidence requested on review"}</p>
   <p>Location: {selected.address}, {selected.district}, {selected.state},
    PIN {selected.pinCode}</p>
   {selected.reviewNote&&<p>Review note: {selected.reviewNote}</p>}
   {canManage&&!["LINKED","DECLINED"].includes(selected.status)&&<>
    <label>Internal review note (required, minimum 5 characters)
     <textarea maxLength={500} rows={2} value={comment} disabled={busy}
      onChange={e=>setComment(e.target.value)}/></label>
    <div className="toolbar">
     <button type="button" disabled={busy||comment.trim().length<5}
      onClick={()=>void decision("IN_REVIEW")}>Mark under review</button>
     <button type="button" disabled={busy||comment.trim().length<5}
      onClick={()=>void decision("RETURNED")}>Request corrections</button>
     <button type="button" disabled={busy||comment.trim().length<5}
      onClick={()=>void decision("DECLINED")}>Decline application</button>
    </div>
    <p>Register the matching original provider or doctor from the existing
     Healthcare Providers screen first. That source requires real geography,
     private documents and independent verification.</p>
    <label>Link to matching original pending/verified source
     <select value={link} disabled={busy}
      onChange={e=>setLink(e.target.value)}>
      <option value="">Choose existing matching original record</option>
      {options.map(o=><option key={o.id} value={o.id}>{o.label}</option>)}
     </select></label>
    <button type="button" disabled={!link||busy} onClick={()=>void linkOriginal()}>
     Link original record (does not approve)</button>
   </>}
   <button type="button" onClick={()=>{setSelected(null);setOptions([]);}}>
    Close application details</button>
  </section>}
 </div>;
}
