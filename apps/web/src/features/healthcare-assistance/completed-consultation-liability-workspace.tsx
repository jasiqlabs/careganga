"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Building2,CheckCircle2,Clock,Eye,FileCheck2,IndianRupee,Landmark,RefreshCw,ShieldCheck,X} from "lucide-react";
import {HealthSelect} from "../health-network/health-select";
import {FoundationJournalPostingPanel} from "./foundation-journal-posting-panel";
import {PendingPartnerServiceClaims} from "./pending-partner-service-claims";
type Center={centerRef:string;name:string};
type Appointment={appointmentRef:string;bookingLabel:string;centerName:string;
 doctorName:string;completedAt:string;approvedSupportMinor:string;
 state:"READY_TO_RECOGNIZE"|"APPROVED_LIABILITY"};
type Options={appointments:Appointment[];complete:boolean};
type Status={state:string;liabilityRef?:string;amountMinor?:string;currency?:string;
 postingState?:string;foundationJournalPosted:boolean;providerSettled:boolean;
 providerSettlementState?:string;
 originalServiceCompletedAt?:string;correctedByOriginalReversal?:boolean;
 effectiveFoundationPayableMinor?:string};
type Props={canManage:boolean;canPost:boolean};
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const money=(v:string|undefined|null)=>{
 if(typeof v!=="string"||!/^-?\d{1,14}$/.test(v))return "—";
 return new Intl.NumberFormat("en-IN",{
  style:"currency",currency:"INR",maximumFractionDigits:2
 }).format(Number(v)/100);
};
const safeDate=(v:string|undefined|null)=>{
 if(!v)return "—";
 const d=new Date(v);
 return Number.isFinite(d.getTime())?d.toLocaleDateString("en-IN"):"—";
};
const root="/api/healthcare-assistance/foundation-liabilities/";
async function request<T>(path:string,body?:object):Promise<T>{
 const response=await fetch(root+path,{
  method:body?"POST":"GET",credentials:"same-origin",cache:"no-store",
  ...(body?{headers:{"Content-Type":"application/json"},
   body:JSON.stringify(body)}:{})});
 const raw:unknown=await response.json().catch(()=>null);
 if(!response.ok)throw Object.assign(new Error(
  raw&&typeof raw==="object"&&"message" in raw&&
  typeof raw.message==="string"?raw.message:
  "The original Foundation obligation could not be verified."),{
   status:response.status});
 if(!raw||typeof raw!=="object"||Array.isArray(raw))
  throw Error("The source-owned Foundation response cannot be verified.");
 return raw as T;
}
/** CG17 US005: source-confirmed completed appointments only. The existing
 * CG14/CG15/CG17 sources and protected staff BFF own authorization.
 * Cash collections, CG09 posted journals and provider payments are separate.
 */
export function CompletedConsultationLiabilityWorkspace({canManage,canPost}:Props){
 const [centers,setCenters]=useState<Center[]>([]);
 const [center,setCenter]=useState("");
 const [appointments,setAppointments]=useState<Appointment[]>([]);
 const [selected,setSelected]=useState<Appointment|null>(null);
 const [status,setStatus]=useState<Status|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [complete,setComplete]=useState(true),[uncertain,setUncertain]=useState(false);
 const originalKey=useRef<string|null>(null),serial=useRef(0);
 const load=useCallback(async(current:string)=>{
  if(!ID.test(current))return {appointments:[],complete:true} as Options;
  const reply=await request<Options>("centers/"+current+"/completed-options");
  if(!Array.isArray(reply.appointments)||reply.appointments.length>50)
   throw Error("Original completed consultation options are unavailable.");
  return reply;
 },[]);
 const refreshStatus=useCallback(async(c:string,booking:string)=>{
  if(!ID.test(c)||!ID.test(booking))throw Error("Choose a valid original consultation.");
  const value=await request<Status>("centers/"+c+"/appointments/"+booking);
  if(typeof value.state!=="string"||
    typeof value.foundationJournalPosted!=="boolean"||
    typeof value.providerSettled!=="boolean")
   throw Error("Original Foundation obligation state is incomplete.");
  return value;
 },[]);
 useEffect(()=>{
  let active=true;
  void request<{centers:Center[];complete:boolean}>("centers/eligible")
   .then(x=>{
    if(!active)return;
    if(!Array.isArray(x.centers)||x.centers.length>50)
     throw Error("Verified Foundation center list could not be confirmed.");
    setCenters(x.centers.filter(c=>ID.test(c.centerRef)&&c.name.length>0));
    if(x.centers.length===1)setCenter(x.centers[0].centerRef);
   }).catch(e=>{
    if(active)setError(e instanceof Error?e.message:"Current eligible centers unavailable.");
   }).finally(()=>{if(active)setLoading(false)});
  return()=>{active=false};
 },[]);
 useEffect(()=>{
  const rev=++serial.current;
  setAppointments([]);setSelected(null);setStatus(null);setUncertain(false);
  originalKey.current=null;setError("");setNotice("");
  if(!center)return;
  setLoading(true);
  void load(center).then(v=>{
   if(rev!==serial.current)return;
   setAppointments(v.appointments);
   setComplete(v.complete);
  }).catch(e=>{
   if(rev===serial.current)setError(e instanceof Error?e.message:
    "No verified completed appointments available.");
  }).finally(()=>{if(rev===serial.current)setLoading(false)});
 },[center,load]);
 const choose=async(a:Appointment)=>{
  if(busy||loading)return;
  setSelected(a);setStatus(null);setError("");setNotice("");setUncertain(false);
  originalKey.current=null;setBusy(true);
  try{setStatus(await refreshStatus(center,a.appointmentRef));}
  catch(e){setError(e instanceof Error?e.message:"Original liability status unavailable.");}
  finally{setBusy(false)}
 };
 async function check(){
  if(!selected||busy)return;
  setBusy(true);setError("");setNotice("");
  try{
   const next=await refreshStatus(center,selected.appointmentRef);
   setStatus(next);
   setUncertain(false);
   if(next.state==="APPROVED_LIABILITY")originalKey.current=null;
   const opts=await load(center);
   setAppointments(opts.appointments);setComplete(opts.complete);
  }catch(e){setError(e instanceof Error?e.message:
   "The original completed-service state is unavailable.");}
  finally{setBusy(false);}
 }
 async function recognize(){
  if(!canManage||busy||uncertain||!selected||
   selected.state!=="READY_TO_RECOGNIZE"||
   status?.state!=="NOT_RECOGNIZED")return;
  if(!window.confirm("Recognize the approved Foundation share for this "+
   "genuinely completed consultation? This does not pay the provider "+
   "or collect any money from the patient."))return;
  originalKey.current??=selected.appointmentRef;
  setBusy(true);setError("");setNotice("");
  try{
   const value=await request<Status>("centers/"+center+"/appointments/"+
    selected.appointmentRef+"/recognize",{requestKey:originalKey.current});
   if(value.state!=="APPROVED_LIABILITY"||
    value.foundationJournalPosted!==false)
    throw Error("The new Foundation obligation source cannot be confirmed.");
   setStatus(value);setUncertain(false);originalKey.current=null;
   setNotice("Approved Foundation obligation recorded from the completed "+
    "service. CG09 journal posting and provider settlement are still pending.");
   const opts=await load(center);
   setAppointments(opts.appointments);
  }catch(e){
   const code=e&&typeof e==="object"&&"status" in e&&
    typeof e.status==="number"?e.status:503;
   setUncertain(code>=500);
   if(code<500)originalKey.current=null;
   setError(e instanceof Error?e.message:
    "Liability outcome uncertain. Recheck the original service.");
  }finally{setBusy(false);}
 }
 const recognizedCount=appointments.filter(a=>a.state==="APPROVED_LIABILITY").length;
 const awaitingCount=appointments.filter(a=>a.state==="READY_TO_RECOGNIZE").length;
 const totalSupportMinor=appointments.reduce((sum,a)=>{
  const val=typeof a.approvedSupportMinor==="string"&&/^\d{1,12}$/.test(a.approvedSupportMinor)?
   BigInt(a.approvedSupportMinor):0n;
  return sum+val;
 },0n).toString();
 return <section className="cg17-policy-workspace" aria-label="Foundation healthcare obligations">
  <header className="cg17-page-header">
   <div className="cg17-page-header-left">
    <div className="cg17-page-icon-badge" aria-hidden="true">
     <Landmark size={22} strokeWidth={2}/>
    </div>
    <div>
     <h1 className="cg17-page-title">Foundation Healthcare Obligations</h1>
     <p className="cg17-page-subtitle">Recognize an approved Foundation contribution only after the clinician has
      genuinely completed the consultation and the original accepted amount is verified.
      Patient payments belong to the healthcare center, not Foundation income.</p>
    </div>
   </div>
   {!!center&&<div className="cg17-page-actions">
    <button type="button" className="cg17-btn-secondary" disabled={busy||loading}
     onClick={()=>{
      setLoading(true);setError("");
      void load(center).then(v=>{
       setAppointments(v.appointments);setComplete(v.complete);
      }).catch(e=>setError(e instanceof Error?e.message:"Unable to refresh completed obligations."))
       .finally(()=>setLoading(false));
     }}>
     <RefreshCw size={14} aria-hidden="true"/> Refresh obligations
    </button>
   </div>}
  </header>

  <div className="cg17-kpi-row" aria-label="Obligation summary metrics">
   <div className="cg17-kpi-tile cg17-kpi-tile--amber">
    <div className="cg17-kpi-tile-icon" aria-hidden="true"><Building2 size={20} strokeWidth={2}/></div>
    <div>
     <span className="cg17-kpi-tile-label">Eligible Centers</span>
     <strong className="cg17-kpi-tile-value">{centers.length}</strong>
    </div>
   </div>
   <div className="cg17-kpi-tile cg17-kpi-tile--mint">
    <div className="cg17-kpi-tile-icon" aria-hidden="true"><CheckCircle2 size={20} strokeWidth={2}/></div>
    <div>
     <span className="cg17-kpi-tile-label">Recognized Obligations</span>
     <strong className="cg17-kpi-tile-value">{recognizedCount}</strong>
    </div>
   </div>
   <div className="cg17-kpi-tile cg17-kpi-tile--blue">
    <div className="cg17-kpi-tile-icon" aria-hidden="true"><Clock size={20} strokeWidth={2}/></div>
    <div>
     <span className="cg17-kpi-tile-label">Awaiting Recognition</span>
     <strong className="cg17-kpi-tile-value">{awaitingCount}</strong>
    </div>
   </div>
   <div className="cg17-kpi-tile cg17-kpi-tile--lavender">
    <div className="cg17-kpi-tile-icon" aria-hidden="true"><IndianRupee size={20} strokeWidth={2}/></div>
    <div>
     <span className="cg17-kpi-tile-label">Approved Support Value</span>
     <strong className="cg17-kpi-tile-value">{money(totalSupportMinor)}</strong>
    </div>
   </div>
  </div>

  {!!error&&<div className="notice error cg17-alert-row" role="alert">
   <span>{error}</span>
   <button type="button" className="cg17-alert-dismiss" aria-label="Dismiss error" onClick={()=>setError("")}>
    <X size={14} aria-hidden="true"/>
   </button>
  </div>}
  {!!notice&&<p className="notice" role="status">{notice}</p>}

  <div className="cg17-split-grid">
   <div className="cg17-main-col">
    <section className="cg17-card">
     <div className="cg17-card-header">
      <h2 className="cg17-card-header-title">
       <FileCheck2 size={16} aria-hidden="true"/>
       Center Scope &amp; Completed Consultations
      </h2>
     </div>
     <div className="cg17-card-body">
      <div className="field">
       <label>Verified healthcare center</label>
       <HealthSelect
        value={center}
        disabled={busy}
        ariaLabel="Verified healthcare center"
        options={[
         {value:"",label:"Select a verified center"},
         ...centers.map(c=>({value:c.centerRef,label:c.name}))
        ]}
        onChange={val=>setCenter(val)}
       />
      </div>

      {loading&&<div style={{display:"flex",flexDirection:"column",gap:"8px"}} role="status" aria-label="Loading obligations">
       <div className="cg17-skeleton-line" style={{width:"45%"}}/>
       <div className="cg17-skeleton-line" style={{width:"100%",height:"38px"}}/>
       <div className="cg17-skeleton-line" style={{width:"85%",height:"38px"}}/>
       <span className="muted" style={{fontSize:"0.78rem"}}>Checking original completed-service sources…</span>
      </div>}

      {!center&&!loading&&<div className="cg17-empty-center-box">
       <div className="cg17-empty-center-icon" aria-hidden="true">
        <Building2 size={20} strokeWidth={2}/>
       </div>
       <h3 className="cg17-empty-center-title">No Healthcare Center Selected</h3>
       <p className="cg17-empty-center-text">Select an approved healthcare center above to load genuinely completed consultations and recognize eligible Foundation obligations.</p>
      </div>}

      {center&&!loading&&appointments.length===0&&<div className="cg17-empty-center-box">
       <div className="cg17-empty-center-icon" aria-hidden="true">
        <FileCheck2 size={20} strokeWidth={2}/>
       </div>
       <h3 className="cg17-empty-center-title">No Completed Obligations Yet</h3>
       <p className="cg17-empty-center-text">No completed consultation has an accepted approved Foundation contribution available at this center. Bookings alone do not create obligations.</p>
      </div>}

      {center&&!complete&&<p className="cg17-tint-box" role="status" style={{margin:0}}>
       Showing the first 50 completed source records. Review older records through
       authorized historical reporting; no additional obligations were guessed.</p>}

      {appointments.length>0&&<div className="cg17-table-wrap"><table className="cg17-table">
       <thead><tr><th>Booking</th><th>Doctor</th><th>Completed</th>
        <th>Approved Foundation share</th><th>Source state</th><th>Action</th></tr></thead>
       <tbody>{appointments.map(a=><tr key={a.appointmentRef}>
        <td><strong>{a.bookingLabel??"—"}</strong></td>
        <td>{a.doctorName??"—"}</td>
        <td>{safeDate(a.completedAt)}</td>
        <td>{money(a.approvedSupportMinor)}</td>
        <td>
         <span className={`cg17-badge ${a.state==="APPROVED_LIABILITY"?"cg17-badge--green":"cg17-badge--yellow"}`}>
          {a.state==="APPROVED_LIABILITY"?"Already recognized":"Awaiting approved obligation"}
         </span>
        </td>
        <td><button type="button" className="cg17-btn-secondary" disabled={busy}
         onClick={()=>void choose(a)}>
         <Eye size={13} aria-hidden="true"/> Review original</button></td>
       </tr>)}</tbody>
      </table></div>}
     </div>
    </section>

    {!!center&&<PendingPartnerServiceClaims centerRef={center} mode="foundation"/>}
   </div>

   <div className="cg17-side-col">
    <section className="cg17-card" aria-label="Review original contribution">
     <div className="cg17-card-header">
      <h2 className="cg17-card-header-title">
       <ShieldCheck size={16} aria-hidden="true"/>
       {selected?`Review ${selected.bookingLabel}`:"Obligation Verification"}
      </h2>
     </div>
     <div className="cg17-card-body">
      {!selected?<div className="cg17-empty-center-box" style={{padding:"18px 14px"}}>
       <div className="cg17-empty-center-icon" aria-hidden="true">
        <ShieldCheck size={18} strokeWidth={2}/>
       </div>
       <h3 className="cg17-empty-center-title">Select a Completed Consultation</h3>
       <p className="cg17-empty-center-text">Click &ldquo;Review original&rdquo; on any completed consultation row to inspect its Foundation liability, CG09 journal posting, and settlement status.</p>
      </div>:<>
       <div className="cg17-tint-box">
        <p style={{margin:0}}>Original completed consultation, not booking confirmation.</p>
        <div style={{display:"flex",justifyContent:"space-between",alignItems:"center"}}>
         <span>Approved contribution:</span>
         <strong style={{fontSize:"0.98rem",color:"#0A4D26",fontVariantNumeric:"tabular-nums"}}>{money(selected.approvedSupportMinor)}</strong>
        </div>
       </div>

       {status&&<div className="cg17-tint-box" role="status">
        <div><strong>Foundation liability:</strong>{" "}
         <span className={`cg17-badge ${status.state==="APPROVED_LIABILITY"?"cg17-badge--green":"cg17-badge--yellow"}`}>
          {status.state.replaceAll("_"," ")}
         </span>
        </div>
        <div><strong>CG09 journal:</strong>{" "}
         {status.correctedByOriginalReversal?"Offset by independently verified correction":
          status.foundationJournalPosted?"Posted":"Not confirmed posted"}
        </div>
        <div><strong>Provider settlement:</strong>{" "}
         {status.providerSettled?"Verified settled":
          status.providerSettlementState==="PARTIALLY_SETTLED"?"Partially settled":
          status.providerSettlementState==="APPROVED"?"Approved, not yet paid":
          status.providerSettlementState==="PROPOSED"?"Proposed, not approved":
          "Not yet claimed"}
        </div>
        {status.correctedByOriginalReversal&&<div>
         <strong>Effective Foundation payable:</strong> {money(status.effectiveFoundationPayableMinor??"0")}
        </div>}
       </div>}

       {canManage&&status?.state==="NOT_RECOGNIZED"&&
        selected.state==="READY_TO_RECOGNIZE"&&!uncertain&&
        <button type="button" className="cg17-full-btn" disabled={busy}
         onClick={()=>void recognize()}>Recognize approved completed-service obligation</button>}

       {canPost&&status?.state==="APPROVED_LIABILITY"&&
        status.liabilityRef&&
        ID.test(status.liabilityRef)&&
        <FoundationJournalPostingPanel key={status.liabilityRef}
         centerRef={center} liabilityRef={status.liabilityRef}
         onPosted={async()=>{await check();}}/>}

       {uncertain&&<p className="notice error" role="alert" style={{margin:0}}>The previous write may have succeeded.
        Check its original status before another attempt; no new liability will be created.</p>}

       <button type="button" className="cg17-btn-secondary" style={{width:"100%"}} disabled={busy} onClick={()=>void check()}>
        <RefreshCw size={14} aria-hidden="true"/> {busy?"Checking…":"Check original obligation status"}</button>
      </>}
     </div>
    </section>
   </div>
  </div>
 </section>;
}
