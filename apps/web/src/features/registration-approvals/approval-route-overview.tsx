"use client";
import {useEffect,useState} from "react";
import {approvalSteps,readApprovalRoute,type ApprovalRoute} from "./approval-route-summary";

export function ApprovalRouteOverview(){
 const [route,setRoute]=useState<ApprovalRoute|null>(null);
 const [state,setState]=useState<"LOADING"|"READY"|"UNAVAILABLE">("LOADING");
 useEffect(()=>{
  const controller=new AbortController();
  void (async()=>{
   try{
    const response=await fetch("/api/approvals/process",{credentials:"same-origin",cache:"no-store",signal:controller.signal});
    if(!response.ok)throw Error("Unavailable");
    const active=readApprovalRoute(await response.json());
    if(!active)throw Error("Unverified process");
    if(!controller.signal.aborted){setRoute(active);setState("READY");}
   }catch{if(!controller.signal.aborted){setRoute(null);setState("UNAVAILABLE");}}
  })();
  return ()=>controller.abort();
 },[]);
 return <div aria-label="Current protected role-change approval route">
  {state==="LOADING"?<p role="status">Checking configured approval route…</p>:!route?<p role="status">Current approval route unavailable. Open Registration &amp; Approval to verify it.</p>:<>
   <p style={{fontSize:12,color:"var(--cg-muted,#64748b)"}}>Active role-change process · Version {route.version}</p>
   <ol style={{display:"flex",flexWrap:"wrap",gap:10,padding:0,listStyle:"none",margin:"10px 0"}}>
    {approvalSteps(route).map((step,i)=><li key={step.label} style={{border:"1px solid var(--cg-border,#e1e5ea)",borderRadius:8,padding:10,flex:"1 1 120px",minWidth:0}}>
     <strong style={{display:"block",fontSize:13}}>{i+1}. {step.label}</strong><span style={{fontSize:12,overflowWrap:"anywhere"}}>{step.reviewer}</span>
    </li>)}
   </ol><p style={{fontSize:12,color:"var(--cg-muted,#64748b)"}}>{route.requiresCurrentPassword?"Current password required for protected decisions. ":""}Earlier applications retain their pinned reviewer route.</p>
  </>}
 </div>;
}
