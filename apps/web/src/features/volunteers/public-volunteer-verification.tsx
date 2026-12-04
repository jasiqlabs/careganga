"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import {CheckCircle2,Search,ShieldAlert,ShieldCheck} from "lucide-react";
/** Original public Verify Volunteer tab; no volunteer PII or raw IDs. */
export function PublicVolunteerVerification(){
 const [code,setCode]=useState(""),[state,setState]=useState<"IDLE"|"VERIFYING"|"ACTIVE"|"NOT_VALID"|"UNAVAILABLE">("IDLE");
 const active=useRef(0);
 useEffect(()=>{
  const hidden=()=>{if(document.visibilityState!=="visible"){active.current++;setCode("");setState("IDLE");}};
  document.addEventListener("visibilitychange",hidden);
  return()=>{active.current++;document.removeEventListener("visibilitychange",hidden);};
 },[]);
 const submit=async(event:FormEvent)=>{
  event.preventDefault();if(state==="VERIFYING")return;
  const v=code.trim().toUpperCase(),id=++active.current;
  if(!/^CGV-[A-F0-9]{24}$/.test(v)){setState("NOT_VALID");return;}
  setState("VERIFYING");
  try{
   const r=await fetch("/api/public/volunteers/verify",{method:"POST",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({code:v}),signal:AbortSignal.timeout(10000)});
   if(!r.ok)throw Error("Cannot check current status.");
   const payload:unknown=await r.json();
   if(id===active.current)setState(payload&&typeof payload==="object"&&(payload as {valid?:boolean;status?:string}).valid===true&&(payload as {status:string}).status==="ACTIVE"?"ACTIVE":"NOT_VALID");
  }catch{if(id===active.current)setState("UNAVAILABLE");}
 };
 return <section className="cg04-search-card cg-vol-verify-card" aria-label="Verify original volunteer card">
  <div className="cg-vol-verify-head">
   <span className="cg-vol-section-icon" aria-hidden="true"><ShieldCheck size={18}/></span>
   <div><h2>Verify Volunteer</h2><p>Enter the verification code printed on an officially issued Foundation volunteer card or certificate. This checks the current recorded eligibility, not the applicant’s private identity.</p></div>
  </div>
  <form onSubmit={submit} className="cg-vol-verify-form">
   <label htmlFor="cg04-volunteer-verify-code">Official volunteer verification code</label>
   <div className="cg04-search-row cg-vol-verify-row">
    <span className="cg-vol-input-wrap"><span className="cg-vol-input-icon" aria-hidden="true"><Search size={15}/></span><input id="cg04-volunteer-verify-code" type="text" inputMode="text" autoCapitalize="characters" autoComplete="off" spellCheck={false} maxLength={28}
     placeholder="CGV-…" value={code} onChange={e=>{active.current++;setCode(e.target.value.toUpperCase());setState("IDLE");}} required/></span>
    <button type="submit" className="cg04-primary cg-vol-verify-btn" disabled={state==="VERIFYING"}>{state==="VERIFYING"?"Checking…":"Verify current status"}</button>
   </div>
  </form>
  {state==="ACTIVE"&&<p className="cg-vol-verify-status is-active" role="status"><CheckCircle2 size={16} aria-hidden="true"/> Current official volunteer verification: <strong>Active</strong>.</p>}
  {state==="NOT_VALID"&&<p className="cg-vol-verify-status is-invalid" role="status"><ShieldAlert size={16} aria-hidden="true"/> The code does not verify a currently active official volunteer. Check the issued document or contact the Foundation.</p>}
  {state==="UNAVAILABLE"&&<p className="cg-vol-verify-status is-error" role="alert"><ShieldAlert size={16} aria-hidden="true"/> Volunteer verification is temporarily unavailable. Please retry; no verification was recorded.</p>}
 </section>;
}
