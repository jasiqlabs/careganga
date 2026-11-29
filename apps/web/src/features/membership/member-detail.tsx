"use client";
import {useEffect,useState} from "react";
import type {CG04MemberDetail} from "@careganga/api-contracts";
import {MemberDocumentManager} from "./member-document-manager";
import {priceText} from "./tier-display";
const human=(s:string)=>s.toLowerCase().replaceAll("_"," ").replace(/\b[a-z]/g,c=>c.toUpperCase());
export function MemberDetail({memberRef,canIssueDocs}:{memberRef:string;canIssueDocs:boolean}){
 const [data,setData]=useState<CG04MemberDetail|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[epoch,setEpoch]=useState(0);
 const [tab,setTab]=useState<"OVERVIEW"|"PERSONAL"|"MEMBERSHIP"|"DOCUMENTS">("OVERVIEW");
 useEffect(()=>{
  let controller:AbortController|null=null;let generation=0;
  async function refresh(){
   const current=++generation;controller?.abort();const requestController=new AbortController();controller=requestController;setData(null);setError("");setLoading(true);
   const timeout=setTimeout(()=>requestController.abort(),12000);
   try{const res=await fetch("/api/membership/members/"+encodeURIComponent(memberRef),{cache:"no-store",signal:requestController.signal});if(res.status===401){window.location.assign("/admin/login");return;}if(!res.ok)throw Error(res.status===403||res.status===404?"Member record unavailable for your current access.":"Member record could not be confirmed.");const value=await res.json() as CG04MemberDetail;if(value.ref!==memberRef||typeof value.memberNumber!=="string")throw Error("Member record could not be confirmed.");if(current===generation&&document.visibilityState==="visible")setData(value);
   }catch(e){if(current===generation&&document.visibilityState==="visible")setError(e instanceof Error&&e.name!=="AbortError"?e.message:"Member record could not be confirmed. Try again.");}
   finally{clearTimeout(timeout);if(current===generation)setLoading(false);}
  }
  const visible=()=>{if(document.visibilityState==="hidden"){generation++;controller?.abort();setData(null);setLoading(true);}else void refresh();};
  if(document.visibilityState==="visible")void refresh();document.addEventListener("visibilitychange",visible);
  return()=>{generation++;controller?.abort();document.removeEventListener("visibilitychange",visible);};
 },[memberRef,epoch]);
 const fields=(values:[string,string][])=> <dl className="cg04-member-detail-fields">{values.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl>;
 return <section className="cg04-admin cg04-members-page cg04-member-detail-page"><header className="cg04-header"><div><a href="/admin/members">← Back to Members</a><h1>Membership Details</h1></div><a className="cg04-members-link" href="/admin/members">Close</a></header>
 {loading&&<p role="status" className="cg04-panel">Checking permitted member record…</p>}
 {error&&<p role="alert" className="cg04-panel cg04-error">{error} <button onClick={()=>setEpoch(x=>x+1)}>Try again</button></p>}
 {data&&<><div className="cg04-member-detail-hero"><section className="cg04-panel cg04-member-identity"><span className="cg04-members-avatar" aria-hidden="true">{data.name.trim().split(/\s+/).slice(0,2).map(p=>p[0]?.toUpperCase()).join("")}</span><div><h2>{data.name}</h2><p>Member ID: <strong>{data.memberNumber}</strong></p><p>Application ID: {data.applicationNumber}</p><p>{data.mobile} · {data.email??"Email not provided"}</p><p>{[data.city,data.district,data.state].filter(Boolean).join(", ")}</p></div></section><section className="cg04-panel cg04-member-status-panel"><h3>Current Status</h3><span className={"cg04-roster-state cg04-state-"+data.status.toLowerCase()}>{human(data.status)}</span><p>Member since {data.joinedOn}</p><p>Valid until {data.expiresOn??"Lifetime"}</p></section></div>
 <nav className="cg04-panel cg04-review-tabs" aria-label="Member detail sections">{([["OVERVIEW","Overview"],["PERSONAL","Personal Info"],["MEMBERSHIP","Membership Details"],...(canIssueDocs?[["DOCUMENTS","ID Card & Certificate"] as const]:[])] as const).map(([key,label])=><button key={key} type="button" aria-pressed={tab===key} onClick={()=>setTab(key)}>{label}</button>)}</nav>
 <div className="cg04-member-detail-grid">
 {(tab==="OVERVIEW"||tab==="PERSONAL")&&<section className="cg04-panel"><h2>Personal Information</h2><p className="cg04-muted">Original registered contact information</p>{fields([["Full Name",data.name],["Mobile Number",data.mobile],["Email Address",data.email??"Not provided"],["City",data.city],["District",data.district],["State",data.state??"Not provided"],["Branch",data.branch??"Foundation"]])}</section>}
 {(tab==="OVERVIEW"||tab==="MEMBERSHIP")&&<section className="cg04-panel"><h2>Membership Information</h2>{fields([["Membership Type",data.plan],["Category",human(data.category)],["Member ID",data.memberNumber],["Current Application",data.currentApplicationNumber],["Accepted Membership Fee",priceText(data.feeMinor)],["Valid From",data.validFrom],["Valid Till",data.expiresOn??"Lifetime"],["Member Status",human(data.status)]])}</section>}
 <section className="cg04-panel"><h2>Quick Actions</h2><div className="cg04-buttons"><button onClick={()=>setEpoch(x=>x+1)}>Refresh</button><button onClick={()=>window.print()}>Print</button>{canIssueDocs&&<button onClick={()=>setTab("DOCUMENTS")}>Official documents</button>}</div></section></div>
 {tab==="DOCUMENTS"&&canIssueDocs&&<MemberDocumentManager key={data.ref} memberRef={data.ref} memberNumber={data.memberNumber}/>}
 </>}
 </section>;
}
