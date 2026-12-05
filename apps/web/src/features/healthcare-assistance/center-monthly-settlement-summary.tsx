"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Building2,CalendarDays,CheckCircle2,ClipboardCheck,FileSpreadsheet,HeartPulse,IndianRupee,Info,RefreshCw,ShieldCheck,Stethoscope,TrendingUp,Users,Wallet} from "lucide-react";
import {PendingPartnerServiceClaims} from "./pending-partner-service-claims";

type Summary={
 month:string;state:string;
 eligibleAccruedMinor?:string;
 approvedFoundationMinor:string;actualPaidMinor:string;
 outstandingMinor:string;paidVerified:boolean;
 centerGrossServicesMinor?:string;patientPayableMinor?:string;
 patientCollectedVerifiedMinor?:string;patientRefundedMinor?:string;
 partnerPatientCollectedAttestedMinor?:string;
 foundationApprovedLiabilityMinor?:string;
 originalApprovedFoundationMinor?:string;
 effectiveState?:string;adjustedFoundationMinor?:string;
 grossFoundationPaidMinor?:string;verifiedProviderRecoveryMinor?:string;
 patientCollectionNotFoundationIncome:true
};
const monthNow=()=>{
 const date=new Date();
 return String(date.getFullYear())+"-"+String(date.getMonth()+1).padStart(2,"0");
};
const money=(value:string|undefined)=>{
 if(typeof value!=="string"||!/^-?[0-9]{1,14}$/.test(value))
  return "Not yet confirmed";
 const amt=BigInt(value),abs=amt<0n?-amt:amt;
 return (amt<0n?"−":"")+"₹"+(abs/100n).toLocaleString("en-IN")+"."+
  (abs%100n).toString().padStart(2,"0");
};
const MONTH=/^20[2-9]\d-(0[1-9]|1[0-2])$/;
type Props={centerRef:string};
/** CG14 restricts to assigned center, CG17 reads original CG09-posted
 * liability and payment ledger. Read-only: no invented payout or bank UI.
 */
export function CenterMonthlySettlementSummary({centerRef}:Props){
 const [month,setMonth]=useState(monthNow);
 const [data,setData]=useState<Summary|null>(null);
 const [loading,setLoading]=useState(true);
 const [exporting,setExporting]=useState(false);
 const [exportNotice,setExportNotice]=useState("");
 const [error,setError]=useState("");
 const requestVersion=useRef(0);
 const load=useCallback(async()=>{
  if(!MONTH.test(month))throw Error("Select a valid settlement month.");
  const response=await fetch(
   "/api/healthcare-assistance/provider-settlements/my-centers/"+
    encodeURIComponent(centerRef)+"/months/"+encodeURIComponent(month),{
    cache:"no-store",credentials:"same-origin"});
  if(!response.ok)throw Error(response.status===403?
   "Your account cannot view this center's Foundation contributions.":
   response.status===404?"Your assigned healthcare center is unavailable.":
   "The verified Foundation settlement statement is unavailable.");
  const body:unknown=await response.json();
  if(!body||typeof body!=="object"||Array.isArray(body)||
   !("approvedFoundationMinor" in body)||
   !("patientCollectionNotFoundationIncome" in body)||
   body.patientCollectionNotFoundationIncome!==true)
   throw Error("Original settlement statement could not be verified.");
  return body as Summary;
 },[centerRef,month]);
 useEffect(()=>{
  const version=++requestVersion.current;
  setLoading(true);setError("");setData(null);
  void load().then(result=>{
   if(version===requestVersion.current)setData(result);
  }).catch(e=>{
   if(version===requestVersion.current)
    setError(e instanceof Error?e.message:
     "Your center's settlement status could not be verified.");
  }).finally(()=>{
   if(version===requestVersion.current)setLoading(false);
  });
  return()=>{requestVersion.current++};
 },[load]);
 // Browser visibility is not an authorization grant. Old CG17 monetary
 // data must be discarded while hidden and rechecked after returning.
 useEffect(()=>{
  const recheck=()=>{
   const version=++requestVersion.current;
   setData(null);
   if(document.visibilityState!=="visible"){
    setLoading(false);return;
   }
   setLoading(true);setError("");
   void load().then(result=>{
    if(version===requestVersion.current)setData(result);
   }).catch(error=>{
    if(version===requestVersion.current)setError(error instanceof Error?
     error.message:"Current center settlement access could not be verified.");
   }).finally(()=>{
    if(version===requestVersion.current)setLoading(false);
   });
  };
  document.addEventListener("visibilitychange",recheck);
  return()=>document.removeEventListener("visibilitychange",recheck);
 },[load]);
 async function exportCurrentStatement(){
  if(loading||exporting||!data||!MONTH.test(month))return;
  setExporting(true);setExportNotice("");
  try{
   // The server rechecks the ORIGINAL CG14 current center and CG17 monthly
   // statement on every download; a displayed Web summary never grants bytes.
   const response=await fetch(
    "/api/healthcare-assistance/provider-settlements/my-centers/"+
    encodeURIComponent(centerRef)+"/months/"+encodeURIComponent(month)+
    "/export.csv",{cache:"no-store",credentials:"same-origin"});
   if(!response.ok||response.headers.get("content-type")?.split(";")[0]!=="text/csv")
    throw Error("Your current center statement cannot be exported. Refresh your permissions.");
   const bytes=await response.arrayBuffer();
   if(bytes.byteLength<30||bytes.byteLength>65536)
    throw Error("Your protected center statement file could not be verified.");
   const blob=new Blob([bytes],{type:"text/csv;charset=utf-8"});
   const url=URL.createObjectURL(blob);
   try{
    const link=document.createElement("a");
    link.href=url;link.download="CareGanga-Center-Settlement-"+month+".csv";
    document.body.append(link);link.click();link.remove();
    setExportNotice("The current verified center statement is ready in your downloads.");
   }finally{window.setTimeout(()=>URL.revokeObjectURL(url),1000);}
  }catch(e){setExportNotice(e instanceof Error?e.message:
   "This center statement could not be verified for export.");
  }finally{setExporting(false);}
 }
 const approved=data&&["APPROVED","PARTIALLY_SETTLED","SETTLED"].includes(data.state);
 const statusMessage=approved?
  "Only independently reconciled bank payments count as paid.":
  data?.state==="PROPOSED"?
  "A monthly claim has been prepared but is awaiting independent Foundation approval.":
  "The Foundation has not yet prepared a monthly payout claim for this period.";
 const kpiCards=[
  {key:"gross",label:"Eligible Healthcare Service Value (Gross)",value:money(data?.centerGrossServicesMinor),tone:"blue",Icon:HeartPulse},
  {key:"due",label:"Patient Due for These Services",value:money(data?.patientPayableMinor),tone:"green",Icon:Users},
  {key:"collected",label:"Verified Center Collections",value:money(data?.patientCollectedVerifiedMinor),tone:"purple",Icon:RefreshCw},
  {key:"partner",label:"Partner-Attested Collections",value:money(data?.partnerPatientCollectedAttestedMinor),tone:"amber",Icon:ClipboardCheck},
  {key:"refunds",label:"Verified Refunds",value:money(data?.patientRefundedMinor),tone:"teal",Icon:CalendarDays},
  {key:"liability",label:"Foundation Liability",value:money(data?.foundationApprovedLiabilityMinor),tone:"indigo",Icon:ShieldCheck}
 ] as const;

 return <div style={{display:"flex",flexDirection:"column",gap:"16px"}} aria-label="My Foundation settlement">
  <div className="cg14-kpi-grid" aria-busy={loading}>
   {kpiCards.map(({key,label,value,tone,Icon})=>(
    <div key={key} className={`cg14-kpi-card cg14-kpi-card--${tone}`}>
     <div className={`cg14-kpi-icon cg14-kpi-icon--${tone}`} aria-hidden="true">
      <Icon size={18} strokeWidth={2}/>
     </div>
     <div className="cg14-kpi-meta">
      {loading?<div className="cg14-skeleton" aria-label="Loading"/>:
       <strong className="cg14-kpi-value">{data?value:"—"}</strong>}
      <span className="cg14-kpi-label">{label}</span>
     </div>
    </div>
   ))}
  </div>

  {data&&<div className={`cg14-status-banner${data.state==="PROPOSED"?" cg14-status-banner--warn":""}`} role="status">
   <CheckCircle2 size={17} aria-hidden="true" style={{flexShrink:0}}/>
   <span>{statusMessage}</span>
  </div>}

  <section className="cg14-settlement-card">
   <div className="cg14-settlement-head">
    <div className="cg14-settlement-title">
     <div className="cg14-settlement-title-icon" aria-hidden="true">
      <Wallet size={18} strokeWidth={2}/>
     </div>
     <h3>My Foundation contribution and settlement</h3>
    </div>
    <div className="cg14-settlement-controls">
     <label htmlFor={"center-settlement-month-"+centerRef} className="muted" style={{fontSize:"0.8rem",fontWeight:600}}>Settlement month</label>
     <input id={"center-settlement-month-"+centerRef} type="month"
      min="2020-01" max={monthNow()} value={month}
      onChange={e=>setMonth(e.target.value)}/>
     <button type="button" className="cg-hbtn-outline" disabled={loading}
      onClick={()=>{
       const version=++requestVersion.current;
       setLoading(true);setData(null);setError("");
       void load().then(result=>{
        if(version===requestVersion.current)setData(result);
       }).catch(e=>{
        if(version===requestVersion.current)
         setError(e instanceof Error?e.message:"Unable to refresh.");
       }).finally(()=>{
        if(version===requestVersion.current)setLoading(false);
       });
      }}>
      <RefreshCw size={14} aria-hidden="true"/> Refresh statement
     </button>
    </div>
   </div>

   <div className="cg14-status-banner" style={{marginBottom:"12px"}}>
    <Info size={16} aria-hidden="true" style={{flexShrink:0}}/>
    <span>Only amounts for this approved healthcare center are shown. Patient payments belong to the center, not to the Foundation.</span>
   </div>

   <div className="toolbar" style={{flexWrap:"wrap",gap:"10px",alignItems:"center"}}>
    {!!data&&<button type="button" className="cg14-btn-green" disabled={loading||exporting}
     onClick={()=>void exportCurrentStatement()}>
     <FileSpreadsheet size={15} aria-hidden="true"/>
     {exporting?"Verifying current center statement…":"Export my center statement (CSV)"}
    </button>}
    {data&&<span className="cg-hbtn-outline" style={{cursor:"default"}} role="status">
     Foundation settlement: <strong>{data.state==="NOT_PREPARED"?
      "Monthly claim not yet prepared":(data.effectiveState??data.state).replaceAll("_"," ")}</strong>
    </span>}
   </div>

   {!!exportNotice&&<p role="status" className="notice" style={{marginTop:"10px"}}>{exportNotice}</p>}
   {loading&&<p role="status" className="muted" style={{marginTop:"10px"}}>Checking original completed services…</p>}
   {!!error&&<p role="alert" className="notice error" style={{marginTop:"10px"}}>{error}</p>}

   {data&&<div className="cg14-settlement-split">
    <div>
     {data.effectiveState&&data.effectiveState!==data.state&&
      <p className="muted" style={{marginTop:0,marginBottom:"8px"}}>Original recorded claim state: {data.state.replaceAll("_"," ")}.</p>}
     <div className="cg14-breakdown-list">
      <div className="cg14-breakdown-row">
       <span className="cg14-breakdown-row-label"><Stethoscope size={16} className="cg14-breakdown-row-icon" aria-hidden="true"/> Eligible completed healthcare-service value (gross)</span>
       <span className="cg14-breakdown-row-val">{money(data.centerGrossServicesMinor)}</span>
      </div>
      <div className="cg14-breakdown-row">
       <span className="cg14-breakdown-row-label"><Users size={16} className="cg14-breakdown-row-icon" aria-hidden="true"/> Patient due for these eligible services</span>
       <span className="cg14-breakdown-row-val">{money(data.patientPayableMinor)}</span>
      </div>
      <div className="cg14-breakdown-row">
       <span className="cg14-breakdown-row-label"><RefreshCw size={16} className="cg14-breakdown-row-icon" aria-hidden="true"/> Verified center collections (net of recorded refunds)</span>
       <span className="cg14-breakdown-row-val">{money(data.patientCollectedVerifiedMinor)}</span>
      </div>
      <div className="cg14-breakdown-row">
       <span className="cg14-breakdown-row-label"><ClipboardCheck size={16} className="cg14-breakdown-row-icon" aria-hidden="true"/> Partner-attested patient collections for approved pharmacy/nursing/OT services</span>
       <span className="cg14-breakdown-row-val">{money(data.partnerPatientCollectedAttestedMinor)}</span>
      </div>
      <div className="cg14-breakdown-row">
       <span className="cg14-breakdown-row-label"><TrendingUp size={16} className="cg14-breakdown-row-icon" aria-hidden="true"/> Verified center refunds/corrections to date</span>
       <span className="cg14-breakdown-row-val">{money(data.patientRefundedMinor)}</span>
      </div>
      <div className="cg14-breakdown-row">
       <span className="cg14-breakdown-row-label"><Building2 size={16} className="cg14-breakdown-row-icon" aria-hidden="true"/> Foundation liability from completed eligible services</span>
       <span className="cg14-breakdown-row-val">{money(data.foundationApprovedLiabilityMinor)}</span>
      </div>
      {approved?<>
       <div className="cg14-breakdown-row">
        <span className="cg14-breakdown-row-label"><ShieldCheck size={16} className="cg14-breakdown-row-icon" aria-hidden="true"/> Approved monthly Foundation claim</span>
        <span className="cg14-breakdown-row-val">{money(data.approvedFoundationMinor)}</span>
       </div>
       {data.adjustedFoundationMinor&&/^[0-9]{1,14}$/.test(data.adjustedFoundationMinor)&&
        BigInt(data.adjustedFoundationMinor)>0n&&<>
        <div className="cg14-breakdown-row">
         <span className="cg14-breakdown-row-label"><IndianRupee size={16} className="cg14-breakdown-row-icon" aria-hidden="true"/> Original Foundation claim before correction</span>
         <span className="cg14-breakdown-row-val">{money(data.originalApprovedFoundationMinor)}</span>
        </div>
        <div className="cg14-breakdown-row">
         <span className="cg14-breakdown-row-label"><IndianRupee size={16} className="cg14-breakdown-row-icon" aria-hidden="true"/> Verified original claim adjustments</span>
         <span className="cg14-breakdown-row-val">{money(data.adjustedFoundationMinor)}</span>
        </div>
        <div className="cg14-breakdown-row">
         <span className="cg14-breakdown-row-label"><IndianRupee size={16} className="cg14-breakdown-row-icon" aria-hidden="true"/> Original gross bank payout</span>
         <span className="cg14-breakdown-row-val">{money(data.grossFoundationPaidMinor)}</span>
        </div>
        <div className="cg14-breakdown-row">
         <span className="cg14-breakdown-row-label"><IndianRupee size={16} className="cg14-breakdown-row-icon" aria-hidden="true"/> Verified provider money returned to Foundation</span>
         <span className="cg14-breakdown-row-val">{money(data.verifiedProviderRecoveryMinor)}</span>
        </div>
       </>}
       <div className="cg14-breakdown-row">
        <span className="cg14-breakdown-row-label"><Wallet size={16} className="cg14-breakdown-row-icon" aria-hidden="true"/> Verified Foundation payout to partner</span>
        <span className="cg14-breakdown-row-val">{money(data.actualPaidMinor)}</span>
       </div>
       <div className="cg14-breakdown-row">
        <span className="cg14-breakdown-row-label"><IndianRupee size={16} className="cg14-breakdown-row-icon" aria-hidden="true"/> Foundation payout outstanding</span>
        <span className="cg14-breakdown-row-val">{money(data.outstandingMinor)}</span>
       </div>
      </>:
       <div className="cg14-breakdown-row">
        <span className="cg14-breakdown-row-label"><IndianRupee size={16} className="cg14-breakdown-row-icon" aria-hidden="true"/> {data.state==="PROPOSED"?
         "Proposed Foundation claim (not approved)":
         "Posted Foundation accrual before monthly claim"}</span>
        <span className="cg14-breakdown-row-val">{money(data.eligibleAccruedMinor)}</span>
       </div>}
     </div>
    </div>
    <aside className="cg14-together-card" aria-label="CareGanga Foundation mission">
     <svg width="96" height="96" viewBox="0 0 96 96" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <rect x="20" y="14" width="46" height="62" rx="8" fill="#FFFFFF" stroke="#86EFAC" strokeWidth="2"/>
      <rect x="33" y="9" width="20" height="9" rx="4" fill="#047857"/>
      <path d="M30 34H54M30 46H50M30 58H44" stroke="#CBD5E1" strokeWidth="3" strokeLinecap="round"/>
      <path d="M68 42C75.5 45.5 81 50 81 59C81 70 72.5 78 64 81C55.5 78 47 70 47 59C47 50 52.5 45.5 60 42L64 40L68 42Z" fill="#047857"/>
      <path d="M64 52V66M57 59H71" stroke="#FFFFFF" strokeWidth="3" strokeLinecap="round"/>
     </svg>
     <h4>Together for Better Healthcare</h4>
     <p>CareGanga Foundation · Empowering Healthcare Access</p>
    </aside>
   </div>}
  </section>
  <PendingPartnerServiceClaims centerRef={centerRef} mode="partner"/>
 </div>;
}
