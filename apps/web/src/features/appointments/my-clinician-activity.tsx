"use client";
import {useEffect,useState} from "react";
type Assignment={doctorRef:string;doctorName:string;centerRef:string;
 centerName:string;timeZone:string};
type Summary={centerRef:string;doctorRef:string;day:string;
 confirmed:number;waiting:number;inConsultation:number;
 completed:number;cancelled:number;noShow:number;
 containsPatientDetails:false;paymentNotIncluded:true};
const safeToday=(zone:string)=>{
 try{
  const parts=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{
   year:"numeric",month:"2-digit",day:"2-digit",timeZone:zone
  }).formatToParts(new Date()).map(x=>[x.type,x.value]));
  return parts.year+"-"+parts.month+"-"+parts.day;
 }catch{return new Date().toISOString().slice(0,10);}
};
async function get<T>(part:string,signal?:AbortSignal):Promise<T>{
 const response=await fetch("/api/appointments/queue/"+part,{
  cache:"no-store",credentials:"same-origin",signal});
 if(!response.ok)throw Error(response.status===403?
  "Your current clinical role or center assignment cannot be verified.":
  "The original assigned consultations are currently unavailable.");
 return response.json() as Promise<T>;
}
/** Doctor-only CG14 professional link + CG15 appointment/visit counts,
 * independent of center front-desk queue and of Foundation settlement.
 */
export function MyClinicianActivity(){
 const [assignments,setAssignments]=useState<Assignment[]>([]);
 const [selected,setSelected]=useState("");
 const [day,setDay]=useState("");
 const [data,setData]=useState<Summary|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [assignmentError,setAssignmentError]=useState("");
 const [summaryError,setSummaryError]=useState("");
 const [reload,setReload]=useState(0);
 useEffect(()=>{
  let active=true;
  const controller=new AbortController();
  void get<{assignments:Assignment[]}>("my-clinician/assignments",controller.signal).then(x=>{
   if(!active)return;
   if(!Array.isArray(x.assignments)||x.assignments.length>50||x.assignments.some(a=>!a||![a.doctorRef,a.centerRef].every(v=>typeof v==="string"&&/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v))||![a.doctorName,a.centerName,a.timeZone].every(v=>typeof v==="string"&&v.trim()))||new Set(x.assignments.map(a=>a.doctorRef+"|"+a.centerRef)).size!==x.assignments.length)
    throw Error("Doctor assignments cannot be verified.");
   setAssignments(x.assignments);
   const first=x.assignments[0];
   if(first){setSelected(first.doctorRef+"|"+first.centerRef);
    setDay(safeToday(first.timeZone));}
  }).catch(()=>{if(active)setAssignmentError("Your own doctor assignments are unavailable.");})
   .finally(()=>{if(active)setLoading(false)});
  return()=>{active=false;controller.abort();};
 },[]);
 const current=assignments.find(x=>x.doctorRef+"|"+x.centerRef===selected);
 const centerRef=current?.centerRef,doctorRef=current?.doctorRef;
 const dateValid=/^20[2-9]\d-\d{2}-\d{2}$/.test(day)&&Number.isFinite(Date.parse(day+"T00:00:00Z"))&&new Date(day+"T00:00:00Z").toISOString().slice(0,10)===day;
 useEffect(()=>{
  let active=true;const controller=new AbortController();setData(null);setSummaryError("");
  if(!centerRef||!doctorRef||!dateValid){setBusy(false);return;}
  setBusy(true);
  void get<Summary>("my-clinician/centers/"+centerRef+"/doctors/"+doctorRef+"/summary?date="+encodeURIComponent(day),controller.signal).then(x=>{
   if(!active)return;
   if(!x||x.centerRef!==centerRef||x.doctorRef!==doctorRef||x.day!==day||x.containsPatientDetails!==false||x.paymentNotIncluded!==true||
    ![x.confirmed,x.waiting,x.inConsultation,x.completed,x.cancelled,x.noShow].every(n=>Number.isSafeInteger(n)&&n>=0))
    throw Error("Unverified consultation response");
   setData(x);
  }).catch(()=>{if(active)setSummaryError("Current professional activity is unavailable or cannot be verified. Try again.");})
   .finally(()=>{if(active)setBusy(false);});
  return()=>{active=false;controller.abort();};
 },[centerRef,doctorRef,day,dateValid,reload]);
 const currentData=data&&data.centerRef===centerRef&&data.doctorRef===doctorRef&&data.day===day?data:null;
 return <section className="cg-health-workspace">
  <header className="topbar"><div>
   <h1>My Consultations</h1>
   <p>Appointments and visits assigned to your verified doctor identity.
    Other doctors' patients and Foundation financial records are not shown.</p>
  </div></header>
  {loading&&<p role="status">Checking your current professional assignments…</p>}
  {!!assignmentError&&<p role="alert">{assignmentError}</p>}
  {!!summaryError&&<p role="alert">{summaryError}</p>}
  {!loading&&!assignmentError&&!assignments.length&&
   <p>No active approved healthcare center is linked to your current
    doctor account. Ask the Foundation to verify your affiliation.</p>}
  {!!assignments.length&&<div className="toolbar">
   <label htmlFor="my-clinician-center">Doctor and healthcare center</label>
   <select id="my-clinician-center" value={selected}
    onChange={e=>{const x=assignments.find(item=>
     item.doctorRef+"|"+item.centerRef===e.target.value);
     if(!x)return;setSelected(e.target.value);setDay(safeToday(x.timeZone));}}>
    {assignments.map(x=><option key={x.doctorRef+"|"+x.centerRef}
     value={x.doctorRef+"|"+x.centerRef}>
     {x.doctorName} — {x.centerName}</option>)}
   </select>
   <label htmlFor="my-clinician-day">Consultation day</label>
   <input id="my-clinician-day" type="date" value={day}
    onChange={e=>setDay(e.target.value)}/>
   <button type="button" disabled={busy||!dateValid||!current}
    onClick={()=>setReload(n=>n+1)}>Refresh</button>
   {!dateValid&&<p role="alert">Choose a valid consultation date.</p>}
  </div>}
  {busy&&<p role="status">Checking the selected day's original appointment records…</p>}
  {!busy&&currentData&&<dl className="cg-health-summary">
   <dt>Confirmed consultations</dt><dd>{currentData.confirmed}</dd>
   <dt>Waiting</dt><dd>{currentData.waiting}</dd>
   <dt>With doctor</dt><dd>{currentData.inConsultation}</dd>
   <dt>Completed visits</dt><dd>{currentData.completed}</dd>
   <dt>Cancelled</dt><dd>{currentData.cancelled}</dd>
   <dt>No-shows</dt><dd>{currentData.noShow}</dd>
  </dl>}
 </section>;
}
