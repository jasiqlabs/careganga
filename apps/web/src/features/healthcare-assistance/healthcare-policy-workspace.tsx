"use client";
import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import {Building2,CheckCircle2,Clock,HeartHandshake,RefreshCw,RotateCcw,SlidersHorizontal,Stethoscope,Table2} from "lucide-react";
import {HealthSelect} from "../health-network/health-select";
import {HealthcarePolicyApprovalCard,HealthcarePolicyReviewerInboxCard,useHealthcarePolicyApproval} from "./healthcare-policy-approval-panel";

type Center={centerRef:string;name:string};
type Doctor={doctorRef:string;name:string};
type Kind="CONSULTATION"|"LAB"|"PHARMACY"|"NURSING"|"OT";
type Policy={policyRef:string;revisionRef:string;centerRef:string;
 doctorRef:string|null;serviceKind:Kind;revision:number;
 validFrom:string;validUntil:string;mode:"PERCENT"|"FIXED";
 percentBasisPoints:number|null;fixedMinor:string|null;capMinor:string;
 status:string;current:boolean;eligibility:string;createdAt:string;
 reviewCaseRef:string|null;reviewStatus:string|null};
type ServiceEstimate={state:"NO_APPROVED_SERVICE_POLICY"|"POLICY_ESTIMATE_ONLY";
 grossMinor:string;estimatedSupportMinor:string;estimatedPatientDueMinor:string;
 centerName:string;serviceKind:Kind;estimateOnly:true;
 caution:string;eligiblePatientVerified:false;invoiceVerified:false};
type Payload={requestKey:string;policyRef?:string;expectedRevision:number;
 centerRef:string;doctorRef:string|null;serviceKind:Kind;validFrom:string;
 validUntil:string;mode:"PERCENT"|"FIXED";percentBasisPoints?:number;
 fixedMinor?:string;capMinor:string};
const kinds:readonly Kind[]=["CONSULTATION","LAB","PHARMACY","NURSING","OT"];
type Props={canView:boolean;canManage:boolean;canReview:boolean};
type Estimate={state:"NO_APPROVED_FEE"|"NO_EFFECTIVE_POLICY"|"POLICY_ESTIMATE_ONLY";
 grossMinor?:string;estimatedSupportMinor?:string;estimatedPatientDueMinor?:string;
 actualFeeVersion?:number;policyRevisionRef?:string;eligiblePatientVerified:false;
 caution?:string};
async function api<T>(parts:string,method:"GET"|"POST"="GET",body?:object){
 const response=await fetch("/api/healthcare-assistance/policies/"+parts,{
  method,credentials:"same-origin",cache:"no-store",
  ...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})
 });
 if(!response.ok){
  const body:unknown=await response.json().catch(()=>null);
  const safe=body&&typeof body==="object"&&!Array.isArray(body)?
   body as Record<string,unknown>:null;
  const text=safe&&typeof safe.message==="string"&&
   safe.message.length>=16&&safe.message.length<=220&&
   !/[<>\r\n]/.test(safe.message)?safe.message:null;
  throw Object.assign(new Error(text??(
  response.status===401?"Staff session expired. Sign in again.":
  response.status===403?"You are not authorized to change healthcare assistance.":
  response.status===404?"Verified center, doctor or policy is unavailable.":
  response.status===409?"Policy dates or revision conflict. Refresh the original record.":
  response.status===400?"Check the valid dates, support amount and approved center.":
  "The policy outcome is uncertain. Check the original record; never submit a new request.")),
  {status:response.status});
 }
 return response.json() as Promise<T>;
}
function rupees(v:string){
 if(!/^(0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(v))
  throw Error("Enter a positive rupee amount with up to 2 paise digits.");
 const [whole,decimal=""]=v.split(".");
 const minor=BigInt(whole)*100n+BigInt((decimal+"00").slice(0,2));
 if(minor<1n||minor>10000000000n)
  throw Error("Amount is outside the approved policy limit.");
 return minor.toString();
}
const money=(v:string|null)=>v&&/^\d{1,11}$/.test(v)?
 "₹"+(Number(v)/100).toLocaleString("en-IN",{
  minimumFractionDigits:2,maximumFractionDigits:2}):"—";
const dateInput=(value:string)=>{
 const d=new Date(value);if(!Number.isFinite(d.getTime()))return "";
 const two=(n:number)=>String(n).padStart(2,"0");
 return String(d.getFullYear())+"-"+two(d.getMonth()+1)+"-"+two(d.getDate())+"T"+two(d.getHours())+":"+two(d.getMinutes());
};
const when=(value:string)=>{
 const d=new Date(value);if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)||!Number.isFinite(d.getTime())||dateInput(d.toISOString())!==value)
  throw Error("Select valid starting and ending local dates.");
 return d.toISOString();
};
const pct=(value:string)=>{
 if(!/^(?:[0-9]{1,2}(?:\.[0-9]{1,2})?|100(?:\.0{1,2})?)$/.test(value))
  throw Error("Percentage must be between 0.01 and 100 with two decimals.");
 const [whole,decimal=""]=value.split(".");
 const basis=Number(whole)*100+Number((decimal+"00").slice(0,2));
 if(basis<1||basis>10000)throw Error("Percentage outside approved range.");
 return basis;
};
export function HealthcarePolicyWorkspace({canView,canManage,canReview}:Props){
 const [centers,setCenters]=useState<Center[]>([]),[center,setCenter]=useState("");
 const [doctors,setDoctors]=useState<Doctor[]>([]),[doctor,setDoctor]=useState("");
 const [policies,setPolicies]=useState<Policy[]>([]);
 const [estimate,setEstimate]=useState<Estimate|null>(null);
 const [quotedGross,setQuotedGross]=useState(""),
  [serviceEstimate,setServiceEstimate]=useState<ServiceEstimate|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [message,setMessage]=useState(""),[error,setError]=useState("");
 const [uncertain,setUncertain]=useState(false);
 const [mode,setMode]=useState<"PERCENT"|"FIXED">("PERCENT");
 const [service,setService]=useState<Kind>("CONSULTATION");
 const [percent,setPercent]=useState("50"),[fixed,setFixed]=useState(""),
  [cap,setCap]=useState("500"),[from,setFrom]=useState(""),
  [until,setUntil]=useState("");
 const [revision,setRevision]=useState<Policy|null>(null);
 const last=useRef<{parts:string;body:Payload;label:string}|null>(null);
 useEffect(()=>setEstimate(null),[center,doctor]);
 useEffect(()=>setServiceEstimate(null),[center,service,quotedGross]);
 const request=useRef(0),centerSeq=useRef(0);
 const refresh=useCallback(async(c:string)=>{
  const id=++request.current;
  const result=await api<{policies:Policy[]}>("centers/"+c);
  if(id===request.current)setPolicies(result.policies);
 },[]);
 useEffect(()=>{
  let active=true;
  if(!canView){setLoading(false);return()=>{active=false};}
  void api<{centers:Center[]}>("centers/eligible").then(v=>{
   if(!active)return;
   setCenters(v.centers);
   if(v.centers.length===1)setCenter(v.centers[0].centerRef);
  }).catch(e=>{if(active)setError(e instanceof Error?e.message:
   "Approved healthcare centers are unavailable.");})
   .finally(()=>{if(active)setLoading(false)});
  return()=>{active=false;++request.current;++centerSeq.current};
 },[canView]);
 useEffect(()=>{
  const scope=++centerSeq.current;++request.current;setPolicies([]);setDoctors([]);setDoctor("");
  setRevision(null);setUncertain(false);last.current=null;
  if(!center){setLoading(false);return;}
  setLoading(true);setError("");
  void Promise.all([
   refresh(center),
   api<{doctors:Doctor[]}>("centers/"+center+"/doctors").then(x=>{if(scope===centerSeq.current)setDoctors(x.doctors);})
  ]).catch(e=>{if(scope===centerSeq.current)setError(e instanceof Error?e.message:"Current center policy unavailable.");})
   .finally(()=>{if(scope===centerSeq.current)setLoading(false);});
  return()=>{++centerSeq.current;++request.current;};
 },[center,refresh]);
 async function preview(){
  if(!center||!doctor||busy||uncertain)return;
  setBusy(true);setError("");setEstimate(null);
  try{
   const value=await api<Estimate>(
    "centers/"+center+"/doctors/"+doctor+"/estimate");
   setEstimate(value);
  }catch(e){setError(e instanceof Error?e.message:
   "Current fee and assistance source cannot be verified.");}
  finally{setBusy(false);}
 }
 async function previewPartnerService(){
  if(!center||service==="CONSULTATION"||busy||uncertain)return;
  setBusy(true);setError("");setServiceEstimate(null);
  try{
   const grossMinor=rupees(quotedGross);
   const result=await api<ServiceEstimate>(
    "centers/"+center+"/services/"+service+"/estimate?grossMinor="+grossMinor);
   if(result.estimateOnly!==true||result.serviceKind!==service)
    throw Error("The original partner estimate could not be verified.");
   setServiceEstimate(result);
  }catch(e){setError(e instanceof Error?e.message:
   "The verified partner policy estimate is unavailable.");}
  finally{setBusy(false);}
 }
 function edit(p:Policy){
  if(p.status!=="ACTIVE")return;
  setRevision(p);setMode(p.mode);setService(p.serviceKind);
  setDoctor(p.doctorRef??"");
  setPercent(p.percentBasisPoints===null?"50":(p.percentBasisPoints/100).toFixed(2));
  setFixed(p.fixedMinor?String(Number(p.fixedMinor)/100):"");
  setCap(String(Number(p.capMinor)/100));
  setFrom(dateInput(p.validFrom));setUntil(dateInput(p.validUntil));
  setMessage("Editing a new version. Previously accepted booking values remain unchanged.");
 }
 function clear(){
  setRevision(null);setMode("PERCENT");setService("CONSULTATION");
  setPercent("50");setFixed("");setCap("500");setFrom("");setUntil("");
 }
 async function commit(parts:string,body:object,label:string,retry=false){
  if(busy||!center||uncertain&&!retry)return;
  setBusy(true);setMessage("");setError("");
  try{
   const result=await api<{status:string;warning?:string;replayed?:boolean}>(
    parts,"POST",body);
   last.current=null;setUncertain(false);
   setMessage(result.status==="PENDING_APPROVAL"?
    result.warning??"Policy request recorded but not approved or effective.":
    label+(result.replayed?" Earlier request recovered.":""));
   try{await refresh(center);}catch{
    setMessage("Policy response recorded, but original list refresh failed.");}
   if(parts==="submit")clear();
  }catch(e){
   const s=e&&typeof e==="object"&&"status" in e&&
    typeof e.status==="number"?e.status:503;
   setUncertain(s>=500);
   if(s<500)last.current=null;
   setError(e instanceof Error?e.message:"Policy result unconfirmed.");
  }finally{setBusy(false);}
 }
 function submit(e:FormEvent){
  e.preventDefault();
  if(!canManage||!center||uncertain)return;
  try{
   const validFrom=when(from),validUntil=when(until);
   if(new Date(validUntil)<=new Date(validFrom))
    throw Error("The ending date must be later than the starting date.");
   const body:Payload={requestKey:crypto.randomUUID(),
    ...(revision?{policyRef:revision.policyRef}:{}),
    expectedRevision:revision?.revision??0,centerRef:center,
    doctorRef:doctor||null,serviceKind:service,
    validFrom,validUntil,mode,
    ...(mode==="PERCENT"?{percentBasisPoints:pct(percent)}:
     {fixedMinor:rupees(fixed)}),
    capMinor:rupees(cap)};
   last.current={parts:"submit",body,label:"Assistance policy saved."};
   void commit("submit",body,"Assistance policy saved.");
  }catch(e){setError(e instanceof Error?e.message:"Check policy details.");}
 }
 function withdraw(p:Policy){
  if(!canManage||uncertain||p.status!=="ACTIVE")return;
  if(!window.confirm("Withdraw this healthcare assistance policy? "+
   "Existing accepted patient charges will keep their original policy snapshot."))return;
  const body={expectedRevision:p.revision};
  last.current=null;
  void commit(p.policyRef+"/withdraw",body,"Policy withdrawn.");
 }
 const activePoliciesCount=policies.filter(p=>p.status==="ACTIVE"&&p.current).length;
 const pendingPoliciesCount=policies.filter(p=>p.status==="PENDING_APPROVAL").length;
 const approvalState=useHealthcarePolicyApproval({
  canReview,
  canManage,
  pendingPolicies:policies,
  onChanged:async()=>{if(center)await refresh(center);}
 });
 return <section className="cg17-policy-workspace" aria-label="Foundation healthcare support policies">
  <header className="cg17-page-header">
   <div className="cg17-page-header-left">
    <div className="cg17-page-icon-badge" aria-hidden="true">
     <HeartHandshake size={22} strokeWidth={2}/>
    </div>
    <div>
     <h1 className="cg17-page-title">Foundation Contribution Policies</h1>
     <p className="cg17-page-subtitle">Configure assistance for a genuine approved center, and optionally a
      currently verified doctor. A displayed 50% value is only an editable
      starting point; no patient receives support until an effective policy and
      individual eligibility are verified. No money is collected here.</p>
    </div>
   </div>
   <div className="cg17-page-actions">
    {canView&&!!center&&<button type="button" className="cg17-btn-secondary" disabled={busy||uncertain||loading}
     onClick={()=>void refresh(center).catch(e=>setError(e instanceof Error?e.message:
      "Original policy history is unavailable."))}>
     <RefreshCw size={14} aria-hidden="true"/> Refresh history
    </button>}
    {canManage&&<button type="button" className="cg17-btn-primary" disabled={busy||uncertain} onClick={clear}>
     <RotateCcw size={14} aria-hidden="true"/> Reset form
    </button>}
   </div>
  </header>

  <div className="cg17-kpi-row" aria-label="Policy summary metrics">
   <div className="cg17-kpi-tile cg17-kpi-tile--amber">
    <div className="cg17-kpi-tile-icon" aria-hidden="true"><Building2 size={20} strokeWidth={2}/></div>
    <div>
     <span className="cg17-kpi-tile-label">Approved Centers</span>
     <strong className="cg17-kpi-tile-value">{centers.length}</strong>
    </div>
   </div>
   <div className="cg17-kpi-tile cg17-kpi-tile--mint">
    <div className="cg17-kpi-tile-icon" aria-hidden="true"><CheckCircle2 size={20} strokeWidth={2}/></div>
    <div>
     <span className="cg17-kpi-tile-label">Effective Policies</span>
     <strong className="cg17-kpi-tile-value">{activePoliciesCount}</strong>
    </div>
   </div>
   <div className="cg17-kpi-tile cg17-kpi-tile--blue">
    <div className="cg17-kpi-tile-icon" aria-hidden="true"><Clock size={20} strokeWidth={2}/></div>
    <div>
     <span className="cg17-kpi-tile-label">Pending Approvals</span>
     <strong className="cg17-kpi-tile-value">{pendingPoliciesCount}</strong>
    </div>
   </div>
   <div className="cg17-kpi-tile cg17-kpi-tile--lavender">
    <div className="cg17-kpi-tile-icon" aria-hidden="true"><Stethoscope size={20} strokeWidth={2}/></div>
    <div>
     <span className="cg17-kpi-tile-label">Verified Doctors</span>
     <strong className="cg17-kpi-tile-value">{doctors.length}</strong>
    </div>
   </div>
  </div>

  {!!message&&<p className="notice" role="status">{message}</p>}
  {!!error&&<p className="notice error" role="alert">{error}</p>}

  <div className="cg17-split-grid">
   <div className="cg17-main-col">
    <div className="cg17-card">
     <div className="cg17-card-header">
      <h2 className="cg17-card-header-title">
       <SlidersHorizontal size={16} aria-hidden="true"/>
       {revision?"Revise Approved Contribution Policy":"Policy Configuration & Center Scope"}
      </h2>
     </div>
     <div className="cg17-card-body">
      {canView&&<div className="field">
       <label>Verified healthcare center</label>
       <HealthSelect
        value={center}
        disabled={busy||uncertain}
        ariaLabel="Verified healthcare center"
        options={[
         {value:"",label:"Select an approved center"},
         ...centers.map(v=>({value:v.centerRef,label:v.name}))
        ]}
        onChange={val=>setCenter(val)}
       />
      </div>}
      {loading&&<p role="status">Checking original center and policy source…</p>}
      {canView&&!loading&&centers.length===0&&<p className="cg-module-empty">
       No eligible approved healthcare centers are available.</p>}
      {canView&&!loading&&centers.length>0&&!center&&<div className="cg17-empty-center-box">
       <div className="cg17-empty-center-icon" aria-hidden="true">
        <Building2 size={20} strokeWidth={2}/>
       </div>
       <h3 className="cg17-empty-center-title">No Healthcare Center Selected</h3>
       <p className="cg17-empty-center-text">Choose an approved center from the dropdown above to view or configure its active contribution percentages and doctor-level policies.</p>
      </div>}
      {uncertain&&<section className="cg17-tint-box" role="alert">
       <p>Last policy command may already have been committed. Do not submit a
        new request with different details.</p>
       <div className="toolbar">
        <button type="button" className="cg17-btn-primary" disabled={busy||!last.current} onClick={()=>{
         const v=last.current;if(v)void commit(v.parts,v.body,v.label,true);
        }}>Retry the exact original request</button>
        <button type="button" className="cg17-btn-secondary" disabled={busy||!center} onClick={()=>
         void refresh(center).catch(e=>setError(e instanceof Error?e.message:
          "Cannot check original policy state."))}>Check existing policy history</button>
       </div>
      </section>}
      {canManage&&canView&&!!center&&!uncertain&&!loading&&<form
       onSubmit={submit} aria-label="Original assistance policy" style={{display:"flex",flexDirection:"column",gap:"14px"}}>
       <h3 className="cg17-subsection-title">1. Service &amp; eligibility scope</h3>
       <div className="cg17-form-grid-2">
        <div className="field">
         <label>Service type</label>
         <HealthSelect
          value={service}
          disabled={busy||!!revision}
          ariaLabel="Service type"
          options={kinds.map(v=>({value:v,label:v.replaceAll("_"," ")}))}
          onChange={val=>{const kind=val as Kind;
           setService(kind);if(kind!=="CONSULTATION")setDoctor("");}}
         />
        </div>
        {service==="CONSULTATION"&&<div className="field">
         <label>Verified doctor (optional center-wide rule)</label>
         <HealthSelect
          value={doctor}
          disabled={busy||!!revision}
          ariaLabel="Verified doctor"
          options={[
           {value:"",label:"All eligible doctors at this center"},
           ...doctors.map(v=>({value:v.doctorRef,label:v.name}))
          ]}
          onChange={val=>setDoctor(val)}
         />
        </div>}
       </div>
       {!!doctor&&<div className="cg17-tint-box">
        <strong>Current verified fee estimate</strong>
        <p style={{margin:0}}>Read-only illustration from the actual CG-14 fee and current approved
         support policy; never an accepted patient charge.</p>
        <div>
         <button type="button" className="cg17-btn-secondary" disabled={busy||uncertain}
          onClick={()=>void preview()}>Check current fee and cap</button>
        </div>
        {estimate&&<p role="status" style={{margin:0,fontWeight:600}}>
         {estimate.state==="POLICY_ESTIMATE_ONLY"?
          "Actual gross "+money(estimate.grossMinor??null)+
          " · capped support "+money(estimate.estimatedSupportMinor??null)+
          " · estimated patient due "+money(estimate.estimatedPatientDueMinor??null)+
          ". Patient eligibility has NOT been verified.":
          estimate.state==="NO_EFFECTIVE_POLICY"?
          "Current approved fee exists, but no effective assistance policy applies.":
          "No currently approved consultation fee is available."}
        </p>}
       </div>}
       {service!=="CONSULTATION"&&<section className="cg17-tint-box">
        <strong>Estimated partner service contribution</strong>
        <p style={{margin:0}}>Enter the partner&apos;s quoted gross total for an illustrative calculation.
         No retail invoice, patient consent, performed care, patient payment
         or Foundation liability has been verified by this estimate.</p>
        <div className="cg17-form-grid-2" style={{alignItems:"end"}}>
         <label className="field">Partner-quoted gross amount (₹)
          <input inputMode="decimal" value={quotedGross} disabled={busy}
           onChange={e=>setQuotedGross(e.target.value)} placeholder="1000.00"/>
         </label>
         <div>
          <button type="button" className="cg17-btn-secondary" disabled={busy||uncertain||!quotedGross}
           onClick={()=>void previewPartnerService()}>
           Calculate provisional Foundation share</button>
         </div>
        </div>
        {serviceEstimate&&<p role="status" style={{margin:0,fontWeight:600}}>
         {serviceEstimate.state==="POLICY_ESTIMATE_ONLY"?
          "Quoted gross "+money(serviceEstimate.grossMinor)+
          " · estimated Foundation contribution "+money(serviceEstimate.estimatedSupportMinor)+
          " · estimated patient payable "+money(serviceEstimate.estimatedPatientDueMinor):
          "No current approved contribution; patient-quoted total "+
           money(serviceEstimate.grossMinor)}.
         {" "}{serviceEstimate.caution}
        </p>}
       </section>}
       <h3 className="cg17-subsection-title">2. Contribution &amp; maximum support</h3>
       <div className="cg17-form-grid-3">
        <div className="field">
         <label>Assistance type</label>
         <HealthSelect
          value={mode}
          disabled={busy}
          ariaLabel="Assistance type"
          options={[
           {value:"PERCENT",label:"Percentage"},
           {value:"FIXED",label:"Fixed rupee amount"}
          ]}
          onChange={val=>setMode(val as "PERCENT"|"FIXED")}
         />
        </div>
        {mode==="PERCENT"?<label className="field">Foundation support percentage
         <input value={percent} disabled={busy} required inputMode="decimal"
          onChange={e=>setPercent(e.target.value)} placeholder="50.00"/>
        </label>:<label className="field">Fixed support amount (₹)
         <input value={fixed} disabled={busy} required inputMode="decimal"
          onChange={e=>setFixed(e.target.value)}/>
        </label>}
        <label className="field">Maximum Foundation contribution (₹)
         <input required inputMode="decimal" disabled={busy} value={cap}
          onChange={e=>setCap(e.target.value)}/>
        </label>
       </div>
       <h3 className="cg17-subsection-title">3. Effective dates</h3>
       <div className="cg17-form-grid-2">
        <label className="field">Valid from (your local time)
         <input type="datetime-local" required disabled={busy} value={from}
          onChange={e=>setFrom(e.target.value)}/>
        </label>
        <label className="field">Valid until (your local time)
         <input type="datetime-local" required disabled={busy} value={until}
          onChange={e=>setUntil(e.target.value)}/>
        </label>
       </div>
       <p style={{margin:0,fontSize:"0.78rem",color:"#4B5563"}}>Eligibility: patient identity and consent must be verified by the
        original CG-15 source when a real appointment is charged. All non-consultation policies and 100% consultation
        support require separate genuine CG-03 protected approval and owner finalization.
        No medicine, nursing or OT amount is payable without real completed service proof.
        Unavailable laboratory, pharmacy, nursing and OT integrations remain
        pending, not a published offer.</p>
       <div className="toolbar">
        <button className="cg17-btn-primary" type="submit" disabled={busy}>
         {busy?"Checking original policy…":revision?"Save policy revision":"Create policy"}</button>
        {revision&&<button type="button" className="cg17-btn-secondary" disabled={busy} onClick={clear}>
         Cancel revision</button>}
       </div>
      </form>}
     </div>
    </div>

    {canView&&!!center&&<section className="cg17-card">
     <div className="cg17-card-header">
      <h2 className="cg17-card-header-title">
       <Table2 size={16} aria-hidden="true"/>
       Actual policy revisions
      </h2>
      <button type="button" className="cg17-btn-header-ghost" disabled={busy||uncertain||loading} onClick={()=>
       void refresh(center).catch(e=>setError(e instanceof Error?e.message:
        "Original policy history is unavailable."))}>
       <RefreshCw size={13} aria-hidden="true"/> Refresh history
      </button>
     </div>
     <div className="cg17-card-body">
      {policies.length===0&&!loading?<p className="cg-module-empty">
       No assistance policy has been recorded for this center.</p>:
      <div className="cg17-table-wrap"><table className="cg17-table">
       <thead><tr><th>Service / scope</th><th>Support</th><th>Cap</th>
        <th>Effective period</th><th>Source status</th><th>Action</th></tr></thead>
       <tbody>{policies.map(p=><tr key={p.revisionRef}>
        <td>{p.serviceKind} · {p.doctorRef?
         doctors.find(d=>d.doctorRef===p.doctorRef)?.name??"Verified doctor":"Center-wide"}</td>
        <td>{p.mode==="PERCENT"?(p.percentBasisPoints??0)/100+"%":
         money(p.fixedMinor)}</td>
        <td>{money(p.capMinor)}</td>
        <td>{new Date(p.validFrom).toLocaleDateString("en-IN")} to
         {" "+new Date(p.validUntil).toLocaleDateString("en-IN")}</td>
        <td>
         <span className={`cg17-badge ${
          p.status==="ACTIVE"&&p.current?"cg17-badge--green":
          p.status==="PENDING_APPROVAL"?"cg17-badge--yellow":
          "cg17-badge--muted"
         }`}>
          {p.status==="ACTIVE"&&p.current?"Effective":
           p.status==="ACTIVE"?"Approved, outside active dates":
           p.status==="PENDING_APPROVAL"?"Pending approval":
           p.status.toLowerCase().replaceAll("_"," ")}
         </span>
        </td>
        <td>{canManage&&p.status==="ACTIVE"&&<div style={{display:"flex",gap:"6px"}}>
         <button type="button" className="cg17-btn-secondary" disabled={busy||uncertain} onClick={()=>edit(p)}>
          Revise</button>
         <button type="button" className="cg17-btn-secondary" disabled={busy||uncertain} onClick={()=>withdraw(p)}>
          Withdraw</button>
        </div>}</td>
       </tr>)}</tbody>
      </table></div>}
     </div>
    </section>}
    <HealthcarePolicyReviewerInboxCard state={approvalState}/>
   </div>

   <div className="cg17-side-col">
    <HealthcarePolicyApprovalCard state={approvalState}/>
   </div>
  </div>
 </section>;
}
