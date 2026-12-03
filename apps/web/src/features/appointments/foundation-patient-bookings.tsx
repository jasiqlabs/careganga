"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {AlertCircle,AlertTriangle,CalendarDays,CheckCircle2,Clock,History,Printer,RotateCcw,Search,ShieldCheck,UserCheck,Users} from "lucide-react";
import {HealthSelect} from "../health-network/health-select";
import {FoundationPatientDuplicateReviews} from "./foundation-patient-duplicate-reviews";
type Row={bookingRef:string;bookingId:string;virtualPatientId:string;
 patientName:string;patientProfileStatus:string;patientConsentGranted:boolean|null;
 doctorName:string;centerName:string;bookingStatus:string;bookingVersion:number;
 startAt:string;timeZone:string;createdAt:string;collectionStatus:string;consultationFeeMinor:string};
type Center={centerRef:string;centerName:string;stateRef:string;
 districtRef:string;centerType:string};
type StateChoice={stateRef:string;stateName:string};
type DistrictChoice={districtRef:string;districtName:string;stateRef:string};
type Stats={totalPatients:number;activePatients:number;totalBookings:number;
 todayBookings:number;completed:number;pending:number};
type Result={metrics:Stats;items:Row[];next:string|null;centerChoices:Center[];
 states:StateChoice[];districts:DistrictChoice[];centerTypes:string[];
 geographyComplete:boolean;centerChoicesComplete:boolean};
type Query={status:string;centerRef:string;after:string;day:string;fromDay:string;untilDay:string;
 stateRef:string;districtRef:string;centerType:string;search:string;centerSearch:string};
type EventPart={status:string|null;startAt:string|null;endAt:string|null;
 consultationFeeMinor:string|null;centerName:string|null;reason:string|null}|null;
type HistoricEvent={action:string;revision:number;when:string;by:string;
 before:EventPart;after:EventPart};
type OriginalHistory={bookingId:string|null;items:HistoricEvent[];next:number|null};
const statusName=(s:string)=>({
 CONFIRMED:"Confirmed",ARRIVED:"Checked in",WAITING:"Waiting",
 IN_CONSULTATION:"In consultation",COMPLETED:"Completed",
 NO_SHOW:"Not attended",CANCELLED:"Cancelled",
 DUE_AT_CENTER:"Payment due at center",NOT_COLLECTIBLE:"No payment due"
} as Record<string,string>)[s]??"Status unavailable";
const money=(s:string)=>new Intl.NumberFormat("en-IN",{
 style:"currency",currency:"INR"}).format(Number(s)/100);
const centerKind=(v:string)=>v.replaceAll("_"," ").toLowerCase()
 .replace(/\b\w/g,c=>c.toUpperCase());
const centerTime=(iso:string,zone:string)=>{
 try{
  const when=new Date(iso);
  if(!Number.isFinite(when.getTime()))return "Appointment time unavailable";
  return new Intl.DateTimeFormat("en-IN",{
   timeZone:zone,dateStyle:"medium",timeStyle:"short"
  }).format(when)+" ("+zone+")";
 }catch{return "Original center local time unavailable";}
};
export function FoundationPatientBookings({canOverride=false}:{canOverride?:boolean}){
 const [query,setQuery]=useState<Query>({status:"",centerRef:"",after:"",day:"",fromDay:"",untilDay:"",
 stateRef:"",districtRef:"",centerType:"",search:"",centerSearch:""});
 const [searchDraft,setSearchDraft]=useState("");
 const [centerDraft,setCenterDraft]=useState("");
 const [result,setResult]=useState<Result|null>(null);
 const [selected,setSelected]=useState("");
 const [history,setHistory]=useState<OriginalHistory|null>(null);
 const [historyBusy,setHistoryBusy]=useState(false);
 const [historyError,setHistoryError]=useState("");
 const [printBusy,setPrintBusy]=useState(false);
 const [printMessage,setPrintMessage]=useState("");
 const selectedForPrint=useRef("");
 const [overridePassword,setOverridePassword]=useState("");
 const [overrideAcknowledged,setOverrideAcknowledged]=useState(false);
 const [overrideBusy,setOverrideBusy]=useState(false);
 const [overrideUncertain,setOverrideUncertain]=useState(false);
 const [overrideMessage,setOverrideMessage]=useState("");
 const overrideKey=useRef("");
 const [message,setMessage]=useState(""),[loading,setLoading]=useState(true);
 const load=useCallback(async(q:Query)=>{
  const params=new URLSearchParams();
  if(q.status)params.set("status",q.status);
  if(q.centerRef)params.set("centerRef",q.centerRef);
  if(q.day)params.set("day",q.day);
  if(q.fromDay)params.set("fromDay",q.fromDay);
  if(q.untilDay)params.set("untilDay",q.untilDay);
  if(q.stateRef)params.set("stateRef",q.stateRef);
  if(q.districtRef)params.set("districtRef",q.districtRef);
  if(q.centerType)params.set("centerType",q.centerType);
  if(q.search)params.set("search",q.search);
  if(q.centerSearch)params.set("centerSearch",q.centerSearch);
  if(q.after)params.set("after",q.after);
  params.set("limit","20");
  const r=await fetch("/api/appointments/admin/patients?"+params.toString(),{
   cache:"no-store",credentials:"same-origin"});
  const data:unknown=await r.json().catch(()=>null);
  if(!r.ok)throw Error(data&&typeof data==="object"&&"message" in data&&
   typeof data.message==="string"?data.message:"Protected patient list unavailable.");
  if(!data||typeof data!=="object"||!("items" in data)||
   !Array.isArray(data.items))throw Error("Protected patient list cannot be verified.");
  return data as Result;
 },[]);
 useEffect(()=>{
  let active=true;
  setLoading(true);setMessage("");
  void load(query).then(data=>{
   if(!active)return;
   setResult(data);setSelected(current=>
    data.items.some(i=>i.bookingRef===current)?current:(data.items[0]?.bookingRef??""));
  }).catch(e=>{if(active){setResult(null);setMessage(e instanceof Error?
   e.message:"Protected patient list unavailable.");}})
  .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[query,load]);
 useEffect(()=>{
  overrideKey.current="";
  setOverridePassword("");setOverrideAcknowledged(false);
  setOverrideMessage("");setOverrideUncertain(false);
 },[selected]);
 useEffect(()=>{
  if(!selected){setHistory(null);return;}
  let active=true;
  setHistoryBusy(true);setHistory(null);setHistoryError("");
  void fetch("/api/appointments/admin/patients/"+encodeURIComponent(selected)+
   "/history",{cache:"no-store",credentials:"same-origin"})
   .then(async r=>{
    const raw:unknown=await r.json().catch(()=>null);
    if(!r.ok)throw Error(raw&&typeof raw==="object"&&"message" in raw&&
     typeof raw.message==="string"?raw.message:"Booking history unavailable.");
    return raw as OriginalHistory;
   }).then(data=>{if(active)setHistory(data);})
   .catch(e=>{if(active)setHistoryError(e instanceof Error?e.message:
    "Booking history unavailable.");})
   .finally(()=>{if(active)setHistoryBusy(false);});
  return()=>{active=false;};
 },[selected]);
 async function moreHistory(){
  if(!selected||historyBusy||!history?.next)return;
  setHistoryBusy(true);setHistoryError("");
  try{
   const r=await fetch("/api/appointments/admin/patients/"+
    encodeURIComponent(selected)+"/history?before="+history.next,{
     cache:"no-store",credentials:"same-origin"});
   const raw:unknown=await r.json().catch(()=>null);
   if(!r.ok)throw Error(raw&&typeof raw==="object"&&"message" in raw&&
    typeof raw.message==="string"?raw.message:"Further history unavailable.");
   const next=raw as OriginalHistory;
   setHistory(old=>old?.bookingId===next.bookingId?
    {...old,items:[...old.items,...next.items],next:next.next}:old);
  }catch(e){setHistoryError(e instanceof Error?e.message:"Further history is unavailable.");}
  finally{setHistoryBusy(false);}
 }
 selectedForPrint.current=selected;
 const selectedBooking=result?.items.find(x=>x.bookingRef===selected);
 // Never show an old patient's async audit history in another patient's card.
 const currentHistory=selectedBooking&&history?.bookingId===selectedBooking.bookingId?
  history:null;
 const blocked=overrideBusy||overrideUncertain||printBusy;
 const update=(change:Partial<Query>)=>{if(!blocked)setQuery(q=>({...q,...change,after:""}));};
 const metrics=result?.metrics;
 const districts=result?.districts.filter(d=>!query.stateRef||d.stateRef===query.stateRef)??[];
 const centerChoices=result?.centerChoices.filter(c=>
  (!query.stateRef||c.stateRef===query.stateRef)&&
  (!query.districtRef||c.districtRef===query.districtRef)&&
  (!query.centerType||c.centerType===query.centerType))??[];
 async function printSelectedBooking(){
  const booking=result?.items.find(x=>x.bookingRef===selected);
  const events=history;
  if(printBusy||historyBusy||!booking||!events||
   events.bookingId!==booking.bookingId||events.next||overrideBusy||overrideUncertain){
   setPrintMessage("Load the complete original selected booking history before printing.");
   return;
  }
  const ref=booking.bookingRef;
  setPrintBusy(true);setPrintMessage("");
  try{
   const response=await fetch("/api/appointments/admin/patients/"+
    encodeURIComponent(ref)+"/print-authorization",{
     method:"POST",credentials:"same-origin",cache:"no-store",
     headers:{"Content-Type":"application/json"},
     body:JSON.stringify({expectedVersion:booking.bookingVersion,
      purpose:"BOOKING_HISTORY"})});
   const data:unknown=await response.json().catch(()=>null);
   if(!response.ok||!data||typeof data!=="object"||
    !("authorized" in data)||data.authorized!==true||
    !("bookingId" in data)||data.bookingId!==booking.bookingId||
    !("bookingVersion" in data)||data.bookingVersion!==booking.bookingVersion)
    throw Error(data&&typeof data==="object"&&"message" in data&&
     typeof data.message==="string"?data.message:
     "This report could not be authorized. Refresh the selected booking.");
   if(selectedForPrint.current!==ref)
    throw Error("The selected booking changed. Review its history before printing.");
   const root=document.body;
   root.classList.add("cg15-h15-report-print");
   const restore=()=>root.classList.remove("cg15-h15-report-print");
   window.addEventListener("afterprint",restore,{once:true});
   try{window.print();}
   finally{restore();window.removeEventListener("afterprint",restore);}
   setPrintMessage("Print was requested only for the selected audited appointment and its complete original history. A physical or saved copy cannot be revoked.");
  }catch(e){setPrintMessage(e instanceof Error?e.message:
   "Report printing is unavailable. Review the original booking.");}
  finally{setPrintBusy(false);}
 }
 async function refreshOverrideSource(){
  setLoading(true);setOverrideMessage("");
  try{
   const latest=await load(query);
   setResult(latest);
   setSelected(old=>latest.items.some(x=>x.bookingRef===old)?
    old:latest.items[0]?.bookingRef??"");
   setOverrideUncertain(false);
   setOverridePassword("");setOverrideAcknowledged(false);
   setMessage("Current original appointment list checked. Review the selected booking again.");
  }catch(e){
   setOverrideMessage(e instanceof Error?e.message:
    "Current original appointment could not be checked.");
   setOverrideUncertain(true);
  }finally{setLoading(false);}
 }
 async function applyFoundationOverride(){
  const item=selectedBooking;
  if(!canOverride||!item||item.bookingStatus!=="CONFIRMED"||
   new Date(item.startAt).getTime()<=Date.now()||
   !Number.isSafeInteger(item.bookingVersion)||item.bookingVersion<1||
   overrideBusy||overrideUncertain||!overrideAcknowledged||
   overridePassword.length<8)return;
  const requestKey=overrideKey.current||crypto.randomUUID();
  overrideKey.current=requestKey;
  setOverrideBusy(true);setOverrideMessage("");
  try{
   const response=await fetch(
    "/api/appointments/admin/bookings/"+encodeURIComponent(item.bookingRef)+
     "/cancel-override",{
     method:"POST",credentials:"same-origin",cache:"no-store",
     headers:{"Content-Type":"application/json"},
     body:JSON.stringify({requestKey,expectedVersion:item.bookingVersion,
      reason:"FOUNDATION_OVERRIDE",currentPassword:overridePassword})
    });
   const data:unknown=await response.json().catch(()=>null);
   if(!response.ok){
    const msg=data&&typeof data==="object"&&"message" in data&&
     typeof data.message==="string"?data.message:
      "The original cancellation state could not be verified.";
    if([400,401,403,404,409,429].includes(response.status)){
     overrideKey.current="";
     setOverrideUncertain(false);
    }else setOverrideUncertain(true);
    setOverrideMessage(msg);
    return;
   }
   if(!data||typeof data!=="object"||!("bookingStatus" in data)||
    data.bookingStatus!=="CANCELLED"){
    setOverrideUncertain(true);
    setOverrideMessage("The original cancellation result is uncertain. Refresh before retrying.");
    return;
   }
   overrideKey.current="";
   setOverrideUncertain(false);
   setOverrideMessage("Protected Foundation cancellation committed. The original appointment audit was updated; notification delivery is separate.");
   const updated=await load(query);
   setResult(updated);
   setSelected(current=>updated.items.some(x=>x.bookingRef===current)?
    current:updated.items[0]?.bookingRef??"");
  }catch{
   setOverrideUncertain(true);
   setOverrideMessage("The original cancellation may have committed. Refresh the appointment before another action.");
  }finally{
   setOverridePassword("");setOverrideAcknowledged(false);setOverrideBusy(false);
  }
 }
 const statusPillClass=(s:string)=>{
  if(s==="COMPLETED")return "cg15-status-pill cg15-status-pill--completed";
  if(s==="CONFIRMED")return "cg15-status-pill cg15-status-pill--confirmed";
  if(s==="CANCELLED"||s==="NO_SHOW")return "cg15-status-pill cg15-status-pill--cancelled";
  return "cg15-status-pill cg15-status-pill--progress";
 };
 const kpiItems=[
  {label:"Total Patients",n:metrics?.totalPatients,tone:"blue",Icon:Users},
  {label:"Active Patients",n:metrics?.activePatients,tone:"green",Icon:UserCheck},
  {label:"Total Bookings",n:metrics?.totalBookings,tone:"amber",Icon:CalendarDays},
  {label:"Today's Bookings",n:metrics?.todayBookings,tone:"purple",Icon:Clock},
  {label:"Completed",n:metrics?.completed,tone:"slate",Icon:CheckCircle2},
  {label:"Pending",n:metrics?.pending,tone:"coral",Icon:AlertCircle}
 ] as const;

 return <section className="role-workspace cg-health-workspace" aria-label="Patient and booking management">
  <style>{`@media print{
   body *{visibility:hidden!important;}
   body.cg15-h15-report-print .cg15-print-scope,
   body.cg15-h15-report-print .cg15-print-scope *{visibility:visible!important;}
   body.cg15-h15-report-print .cg15-print-scope{position:absolute!important;inset:0 auto auto 0!important;
    box-sizing:border-box;width:100%!important;max-width:100%!important;
    min-height:0!important;padding:18px!important;border:none!important;
    background:#fff!important;color:#111!important;}
   body.cg15-h15-report-print .cg15-print-scope button{display:none!important;}
   body.cg15-h15-report-print .cg15-print-scope [aria-label="Protected Foundation appointment cancellation override"]{
    display:none!important;visibility:hidden!important;
   }
   .cg15-print-scope p{break-inside:avoid;}
   .cg15-print-scope article{break-inside:avoid;}
  }`}</style>
  <header className="topbar" style={{marginBottom:"12px"}}><div>
   <p className="cg-health-eyebrow">Healthcare / Patient records</p>
   <h1>Patient &amp; Booking Management</h1>
   <p>Manage actual patient consultations across healthcare centers · Medical reports are kept private.</p>
  </div></header>
  {!!message&&<p role="alert" className="notice error">{message}</p>}
  <div className="cg15-kpi-grid" aria-label="Six Foundation patient and booking indicators">
   {kpiItems.map(({label,n,tone,Icon})=><article className={`cg15-kpi-card cg15-kpi-card--${tone}`} key={label}>
    <div className={`cg15-kpi-icon cg15-kpi-icon--${tone}`} aria-hidden="true">
     <Icon size={24} strokeWidth={2}/>
    </div>
    <div className="cg15-kpi-meta">
     <span className="cg15-kpi-label">{label}</span>
     <strong className="cg15-kpi-val">{n===undefined?"—":n.toLocaleString("en-IN")}</strong>
    </div>
   </article>)}
  </div>

  <div className="cg15-main-grid">
   <div>
    <fieldset className="cg14-settlement-card" aria-label="Source-backed booking filters" disabled={blocked} style={{minWidth:0}}>
     <div className="cg14-settlement-head" style={{marginBottom:"10px"}}>
      <div className="cg14-settlement-title">
       <div className="cg14-settlement-title-icon" aria-hidden="true"><Search size={17}/></div>
       <h3>Search Bookings</h3>
      </div>
      <span className="muted" style={{fontSize:"0.78rem"}}>Foundation-wide totals above; filters apply to consultation records.</span>
     </div>
     {!result?.geographyComplete&&result&&
      <p role="status" className="notice">The original location categories exceed the safe single-response limit.
       Narrow by a specific center name to find an existing booking.</p>}
     {!result?.centerChoicesComplete&&result&&
      <p role="status" className="notice">More than 100 healthcare centers match.
       Select a state, district or facility type, or search by center name.</p>}
     <form onSubmit={e=>{e.preventDefault();
      const value=searchDraft.trim();
      if(value&&value.length<2){setMessage("Enter at least two characters to search.");return;}
      setMessage("");update({search:value});
     }} className="cg14-form-grid-2" style={{alignItems:"end",marginBottom:"12px"}}>
      <label className="cg14-field">Find a patient or booking
       <input type="search" value={searchDraft} maxLength={80}
        onChange={e=>setSearchDraft(e.target.value)}
        placeholder="Patient name, Virtual Patient ID, or booking ID"
        aria-label="Search own Foundation patient bookings"/>
      </label>
      <div className="toolbar">
       <button type="submit" className="cg14-btn-green"><Search size={14} aria-hidden="true"/> Search bookings</button>
      </div>
     </form>
     <div className="cg14-form-grid-3" style={{alignItems:"end"}}>
      <div className="cg14-field">State
       <HealthSelect ariaLabel="State" value={query.stateRef}
        onChange={v=>update({stateRef:v,districtRef:"",centerRef:""})}
        options={[{value:"",label:"All states"},...(result?.states.map(x=>({value:x.stateRef,label:x.stateName}))??[])]}/>
      </div>
      <div className="cg14-field">District
       <HealthSelect ariaLabel="District" value={query.districtRef}
        onChange={v=>update({districtRef:v,centerRef:""})}
        options={[{value:"",label:"All districts"},...districts.map(x=>({value:x.districtRef,label:x.districtName}))]}/>
      </div>
      <form onSubmit={e=>{e.preventDefault();
        update({centerSearch:centerDraft.trim(),centerRef:""});}}
       style={{display:"flex",gap:"8px",alignItems:"end",flexWrap:"wrap"}}>
       <label className="cg14-field" style={{flex:1,minWidth:"130px"}}>Find healthcare center
        <input type="search" value={centerDraft} maxLength={60}
         onChange={e=>setCenterDraft(e.target.value)}
         placeholder="Center name"/></label>
       <button type="submit" className="cg-hbtn-outline">Filter centers</button>
       {!!centerDraft&&<button type="button" className="cg-hbtn-outline" onClick={()=>{setCenterDraft("");
        update({centerSearch:"",centerRef:""});}}>Clear</button>}
      </form>
      <div className="cg14-field">Healthcare center
       <HealthSelect ariaLabel="Healthcare center" value={query.centerRef}
        onChange={v=>update({centerRef:v})}
        options={[{value:"",label:"All centers"},...centerChoices.map(c=>({value:c.centerRef,label:c.centerName}))]}/>
      </div>
      <div className="cg14-field">Facility type
       <HealthSelect ariaLabel="Facility type" value={query.centerType}
        onChange={v=>update({centerType:v,centerRef:""})}
        options={[{value:"",label:"All facility types"},...(result?.centerTypes.map(type=>({value:type,label:centerKind(type)}))??[])]}/>
      </div>
      <div className="cg14-field">Consultation status
       <HealthSelect ariaLabel="Consultation status" value={query.status}
        onChange={v=>update({status:v})}
        options={[{value:"",label:"All statuses"},...["CONFIRMED","ARRIVED","WAITING","IN_CONSULTATION","COMPLETED",
          "NO_SHOW","CANCELLED"].map(s=>({value:s,label:s.replaceAll("_"," ")}))]}/>
      </div>
      <label className="cg14-field">Appointment from (center local date)
       <input type="date" value={query.fromDay} max={query.untilDay||undefined}
        onChange={e=>{setMessage("");update({fromDay:e.target.value,day:""});}}/>
      </label>
      <label className="cg14-field">Appointment through (center local date)
       <input type="date" value={query.untilDay} min={query.fromDay||undefined}
        onChange={e=>{setMessage("");update({untilDay:e.target.value,day:""});}}/>
      </label>
      <div className="toolbar">
       <button type="button" className="cg-hbtn-outline" onClick={()=>{setSearchDraft("");setCenterDraft("");setMessage("");setQuery({status:"",centerRef:"",after:"",day:"",fromDay:"",untilDay:"",
         stateRef:"",districtRef:"",centerType:"",search:"",centerSearch:""});}}>
        <RotateCcw size={14} aria-hidden="true"/> Reset filters</button>
      </div>
     </div>
    </fieldset>

    {loading&&<p role="status" className="cg-module-loading" style={{marginTop:"14px"}}>Checking current protected source records…</p>}

    {!loading&&result&&<div className="cg15-records-split">
     <section className="cg14-settlement-card" aria-label="Protected consultations">
      <div className="cg14-subbox-head">
       <h3 style={{margin:0,fontSize:"1rem",fontWeight:700}}>Consultation records</h3>
       <span className="cg-hbadge cg-hbadge--verified">{result.items.length}</span>
      </div>
      {result.items.length===0&&<p className="muted">No consultations match these filters.</p>}
      <div className="cg15-record-list">
       {result.items.map(item=><button key={item.bookingRef} type="button" className="cg15-record-card"
        aria-pressed={selected===item.bookingRef} disabled={blocked}
        onClick={()=>setSelected(item.bookingRef)}>
        <div className="cg15-record-head">
         <strong style={{fontSize:"0.86rem",color:"#0F172A"}}>{item.bookingId}</strong>
         <span className={statusPillClass(item.bookingStatus)}>{statusName(item.bookingStatus)}</span>
        </div>
        <div style={{fontSize:"0.83rem",color:"#334155"}}>{item.patientName} · {item.centerName}</div>
        <div className="muted" style={{fontSize:"0.76rem"}}>{centerTime(item.startAt,item.timeZone)}</div>
       </button>)}
      </div>
      {result.next&&<div className="toolbar" style={{marginTop:"10px"}}>
       <button type="button" className="cg-hbtn-outline" disabled={blocked} onClick={()=>
        setQuery(q=>({...q,after:result.next!}))}>Next results</button>
      </div>}
     </section>

     <section className="cg15-print-scope cg14-settlement-card" aria-label="Selected patient and appointment details">
      <div className="cg14-subbox-head" style={{marginBottom:"10px"}}>
       <h3 style={{margin:0,fontSize:"1rem",fontWeight:700}}>Patient Details</h3>
       {selectedBooking&&<span className={statusPillClass(selectedBooking.bookingStatus)}>{statusName(selectedBooking.bookingStatus)}</span>}
      </div>
      {!selectedBooking?<p className="muted">Select an actual consultation to view its limited details.</p>:
       <div style={{display:"flex",flexDirection:"column",gap:"10px",fontSize:"0.84rem"}}>
        <div style={{display:"flex",flexWrap:"wrap",gap:"6px"}}>
         <span className={selectedBooking.patientProfileStatus==="VERIFIED"?"cg-hbadge cg-hbadge--verified":"cg-hbadge cg-hbadge--pending"}>
          <ShieldCheck size={12} aria-hidden="true"/>{" "}
          {selectedBooking.patientProfileStatus==="VERIFIED"?
           "Identity verified":selectedBooking.patientProfileStatus==="PROVISIONAL"?
           "Provisional — identity pending":"Status unavailable"}
         </span>
         <span className={selectedBooking.patientConsentGranted===true?"cg-hbadge cg-hbadge--verified":"cg-hbadge cg-hbadge--suspended"}>
          {selectedBooking.patientConsentGranted===true?
           "Currently granted":selectedBooking.patientConsentGranted===false?
           "Withdrawn":"Not recorded"}
         </span>
        </div>
        <div className="cg14-breakdown-list">
         <div className="cg14-breakdown-row">
          <span className="muted">Patient</span>
          <strong>{selectedBooking.patientName}</strong>
         </div>
         <div className="cg14-breakdown-row">
          <span className="muted">Virtual Patient ID</span>
          <code style={{background:"#F1F5F9",padding:"2px 6px",borderRadius:"6px",fontSize:"0.78rem"}}>{selectedBooking.virtualPatientId}</code>
         </div>
         <div className="cg14-breakdown-row">
          <span className="muted">Booking ID</span>
          <strong>{selectedBooking.bookingId}</strong>
         </div>
         <div className="cg14-breakdown-row">
          <span className="muted">Doctor</span>
          <strong>{selectedBooking.doctorName}</strong>
         </div>
         <div className="cg14-breakdown-row">
          <span className="muted">Center</span>
          <strong style={{textAlign:"right"}}>{selectedBooking.centerName}</strong>
         </div>
         <div className="cg14-breakdown-row">
          <span className="muted">Appointment</span>
          <strong style={{textAlign:"right"}}>{centerTime(selectedBooking.startAt,selectedBooking.timeZone)}</strong>
         </div>
         <div className="cg14-breakdown-row">
          <span className="muted">Consultation</span>
          <span style={{textAlign:"right"}}><strong style={{color:"#047857"}}>{money(selectedBooking.consultationFeeMinor)}</strong> · {statusName(selectedBooking.collectionStatus)}</span>
         </div>
        </div>
        <div className="muted" style={{fontSize:"0.75rem"}}>This is a CareGanga patient record, not a government-issued Health ID.</div>
        {canOverride&&selectedBooking.bookingStatus==="CONFIRMED"&&
         new Date(selectedBooking.startAt).getTime()>Date.now()&&
         <section className="cg14-subbox" style={{marginTop:"8px"}}
          aria-label="Protected Foundation appointment cancellation override">
          <h4 style={{marginTop:0}}>Exceptional cancellation review</h4>
          <p className="muted" style={{fontSize:"0.78rem"}}>Only a protected Foundation administrator may cancel a confirmed
           appointment after the normal cancellation cutoff or while its center
           is suspended, provided the consultation has not started.</p>
          <label className="cg14-field">Confirm your current Foundation password
           <input type="password" autoComplete="current-password"
            value={overridePassword} onChange={e=>setOverridePassword(e.target.value)}
            maxLength={1024} disabled={overrideBusy||overrideUncertain}/>
          </label>
          <label style={{display:"flex",alignItems:"flex-start",gap:"8px",cursor:"pointer",margin:"8px 0"}}>
           <input type="checkbox" style={{width:"auto",marginTop:"3px"}} checked={overrideAcknowledged}
            onChange={e=>setOverrideAcknowledged(e.target.checked)}
            disabled={overrideBusy||overrideUncertain}/>
           <span style={{fontSize:"0.8rem"}}>I reviewed this exact appointment, its patient, doctor, date and
            current status, and authorize an exceptional cancellation.</span>
          </label>
          <button type="button" className="cg14-btn-green" disabled={overrideBusy||overrideUncertain||
           !overrideAcknowledged||overridePassword.length<8||loading}
           onClick={()=>void applyFoundationOverride()}>
           {overrideBusy?"Checking original cancellation…":"Confirm exceptional cancellation"}
          </button>
         </section>}
        {!!overrideMessage&&<p role="status" className="notice">{overrideMessage}</p>}
        {overrideUncertain&&<button type="button" className="cg-hbtn-outline" disabled={loading||overrideBusy}
         onClick={()=>void refreshOverrideSource()}>
         Refresh original booking before another cancellation
        </button>}
        <div className="muted" style={{fontSize:"0.76rem",marginTop:"4px"}}>Original CareGanga appointment record — not a receipt, prescription,
         government Health ID or evidence of financial assistance.</div>
        <div className="toolbar" style={{marginTop:"6px"}}>
         <button type="button" className="cg14-btn-green" disabled={blocked||historyBusy||
          !currentHistory||!!currentHistory.next}
          onClick={()=>void printSelectedBooking()}>
          <Printer size={14} aria-hidden="true"/>
          {printBusy?"Checking protected report…":"Print selected booking report"}</button>
        </div>
        {!!printMessage&&<p role="status" className="notice">{printMessage}</p>}
       </div>}
     </section>
    </div>}
   </div>

   <div className="cg15-right-col">
    <section className="cg14-settlement-card" aria-label="Selected booking history">
     <div className="cg14-settlement-head" style={{marginBottom:"8px"}}>
      <div className="cg14-settlement-title">
       <div className="cg14-settlement-title-icon" aria-hidden="true"><History size={17}/></div>
       <h3>Booking History</h3>
      </div>
     </div>
     {!selectedBooking?<p className="muted">Select a consultation record to view its timeline.</p>:<>
      {historyBusy&&!currentHistory&&<p role="status" className="muted">Checking original booking events…</p>}
      {!!historyError&&<p role="alert" className="notice error">{historyError}</p>}
      {currentHistory?.items.length===0&&<p className="muted">No recorded changes are available for this booking.</p>}
      {!!currentHistory?.items.length&&<div className="cg15-timeline">
       {currentHistory.items.map(e=>{
        const milestone=["COMPLETED","CONFIRMED"].includes(e.after?.status??"")||e.action.includes("CONFIRM")||e.action.includes("COMPLETE");
        return <article key={e.revision} className="cg15-timeline-item">
         <span className={`cg15-timeline-dot${milestone?" cg15-timeline-dot--milestone":""}`} aria-hidden="true"/>
         <p style={{margin:0}}><strong>{e.action.replaceAll("_"," ")}</strong> —{" "}
          <span className="muted">{new Date(e.when).toLocaleString("en-IN")}</span></p>
         <p style={{margin:"2px 0 0"}} className="muted">Recorded by {e.by}</p>
         {e.before?.status&&<p style={{margin:"2px 0 0"}}>Previously: {statusName(e.before.status)}
          {e.before.startAt?" · "+new Date(e.before.startAt).toLocaleString("en-IN"):""}</p>}
         {e.after?.status&&<p style={{margin:"2px 0 0"}}>Updated: {statusName(e.after.status)}
          {e.after.startAt?" · "+new Date(e.after.startAt).toLocaleString("en-IN"):""}</p>}
         {e.before?.centerName&&<p style={{margin:"2px 0 0"}}>Previous center: {e.before.centerName}</p>}
         {e.after?.centerName&&<p style={{margin:"2px 0 0"}}>Current center: {e.after.centerName}</p>}
         {e.after?.reason&&<p style={{margin:"2px 0 0"}}>Reason: {e.after.reason.replaceAll("_"," ").toLowerCase()}</p>}
         {e.after?.consultationFeeMinor&&
          <p style={{margin:"2px 0 0",color:"#047857",fontWeight:600}}>Fee: {money(e.after.consultationFeeMinor)}</p>}
        </article>;
       })}
      </div>}
      {currentHistory?.next&&<p className="muted" style={{marginTop:"10px"}}>Older booking events remain. Load all original
       history pages before printing the complete protected report.</p>}
      {currentHistory?.next&&<div className="toolbar" style={{marginTop:"8px"}}>
       <button type="button" className="cg-hbtn-outline" disabled={historyBusy}
        onClick={()=>void moreHistory()}>Older booking events</button>
      </div>}
      <p className="muted" style={{fontSize:"0.76rem",marginTop:"12px",marginBottom:0}}>
       This event history contains only this protected booking&apos;s operational changes. Medical Profile, Documents, Prescriptions and Care Plan remain hidden until authorized.
      </p>
     </>}
    </section>

    <details className="cg15-dup-warning" aria-label="Restricted patient duplicate reviews">
     <summary><AlertTriangle size={16} aria-hidden="true"/> Review possible duplicate patient identities</summary>
     <div style={{marginTop:"10px"}}>
      <FoundationPatientDuplicateReviews/>
     </div>
    </details>
   </div>
  </div>
 </section>;
}
