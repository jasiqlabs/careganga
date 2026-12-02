"use client";
import {useCallback,useEffect,useState} from "react";
import {Globe,RefreshCw} from "lucide-react";
import {PartnerPublicOffersWorkspace} from "./partner-public-offers-workspace";
type Case={caseRef:string;reference:string;centerRef:string;centerName:string;
 status:string;readyToPublish:boolean;isCurrentPublished:boolean;
 publicationGeneration:number|null;approvedRevisionRef:string|null};
async function api<T>(path:string,init?:RequestInit):Promise<T>{
 const res=await fetch("/api/health-network/my-centers/"+path,{
  ...init,cache:"no-store",credentials:"same-origin"});
 const data:unknown=await res.json().catch(()=>null);
 if(!res.ok)throw Error(data&&typeof data==="object"&&"message" in data&&
  typeof data.message==="string"?data.message:
  "Current approved content could not be confirmed.");
 return data as T;
}
/** This UI requires health.centers.publish, NOT approvals.review. */
export function CenterContentPublisherQueue(){
 const [records,setRecords]=useState<Case[]>([]);
 const [password,setPassword]=useState("");
 const [busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const refresh=useCallback(async()=>{
  try{
   const data=await api<{cases:Case[]}>("content/publishing");
   setRecords(data.cases);setUncertain(false);setError("");
  }catch(e){setRecords([]);setError(e instanceof Error?e.message:
   "The approved content queue is unavailable.");}
 },[]);
 useEffect(()=>{void refresh();},[refresh]);
 async function change(item:Case,kind:"publish"|"withdraw"){
  if(busy||uncertain||password.length<8||
     kind==="publish"&&!item.readyToPublish||
     kind==="withdraw"&&(!item.isCurrentPublished||
      item.publicationGeneration===null||!item.approvedRevisionRef))return;
  setBusy(true);setError("");setNotice("");
  try{
   await api(kind==="publish"?
     "content/reviews/"+encodeURIComponent(item.caseRef)+"/apply":
     encodeURIComponent(item.centerRef)+"/content/withdraw",{
    method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify(kind==="publish"?{currentPassword:password}:{
     currentPassword:password,expectedGeneration:item.publicationGeneration,
     approvedRevisionRef:item.approvedRevisionRef})
   });
   setPassword("");await refresh();
   setNotice(kind==="publish"?
    "The independently approved center presentation was published.":
    "The currently published presentation was withdrawn.");
  }catch(e){setUncertain(true);setError(e instanceof Error?e.message:
   "Publication state is uncertain. Refresh the original queue before retrying.");}
  finally{setBusy(false);}
 }
 return <div style={{display:"grid",gap:"14px"}}>
  <section className="cg14-reg-card" aria-labelledby="content-publisher-heading">
   <div className="cg14-reg-head">
    <h2 id="content-publisher-heading" style={{margin:0,color:"#fff",fontSize:".92rem",display:"flex",alignItems:"center",gap:"7px"}}><Globe size={16} aria-hidden="true"/> Approved content — Foundation publication</h2>
    <button type="button" className="cg-hpill-btn" disabled={busy} onClick={()=>void refresh()}>
     <RefreshCw size={13} aria-hidden="true"/> Refresh approved cases</button>
   </div>
   <div className="cg14-reg-body">
    <p className="muted" style={{margin:0,fontSize:".8rem"}}>Review and publication are separate permissions. This queue shows only already-reviewed case references and current publication status—not private evidence or reviewer actions.</p>
    {!!error&&<p role="alert" className="notice error">{error}</p>}
    {!!notice&&<p role="status" className="notice">{notice}</p>}
    <div className="cg14-subbox">
     <label className="cg14-field" style={{maxWidth:"380px"}}>
      <span>Current Foundation password to publish or withdraw</span>
      <input type="password" value={password} autoComplete="new-password"
       placeholder="Enter current Foundation password"
       disabled={busy} onChange={e=>setPassword(e.target.value)}/>
     </label>
    </div>
    {uncertain&&<p className="notice error" role="alert">A recent change may already be recorded.
     Refresh original publication status before retrying.</p>}
    {records.length===0&&<p style={{margin:0,fontSize:".82rem",color:"#6B7280"}}>No approved content cases are currently visible.</p>}
    <div className="role-table-wrap"><table className="role-table">
     <thead><tr><th>Center</th><th>Original approval</th><th>Current status</th>
      <th>Publication action</th></tr></thead>
     <tbody>{records.map(c=><tr key={c.caseRef}>
      <td><strong>{c.centerName}</strong></td><td>{c.reference}</td>
      <td><span className={`cg-hbadge ${c.isCurrentPublished?"cg-hbadge--verified":"cg-hbadge--pending"}`}>{c.readyToPublish?"Approved; awaiting publication":
       c.isCurrentPublished?"Current published presentation":
       "Previously reviewed; not current"}</span></td>
      <td><div className="toolbar">
       {c.readyToPublish&&<button type="button" className="cg14-btn-green"
        disabled={busy||uncertain||password.length<8}
        onClick={()=>void change(c,"publish")}>Publish approved version</button>}
       {c.isCurrentPublished&&<button type="button" className="cg-hbtn-outline"
        disabled={busy||uncertain||password.length<8}
        onClick={()=>void change(c,"withdraw")}>Withdraw current version</button>}
      </div></td>
     </tr>)}</tbody>
    </table></div>
   </div>
  </section>
  <PartnerPublicOffersWorkspace mode="foundation"/>
 </div>;
}
