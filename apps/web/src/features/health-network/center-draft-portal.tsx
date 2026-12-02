"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import {Building2,Calendar,ExternalLink,FileText,Hospital,LifeBuoy,ShieldCheck,Stethoscope,Wallet} from "lucide-react";
import {CenterEditor,type CenterDraft} from "./center-editor";
import {HealthEvidenceUploader} from "./health-evidence-uploader";
import {CenterDoctorFees} from "./center-doctor-fees";
import {CenterLabPricingPanel} from "../diagnostics/center-lab-pricing-panel";
import {LabEquipmentWorkspace} from "../diagnostics/lab-equipment-workspace";
import {CenterMerchantBinding} from "../healthcare-assistance/center-merchant-binding";
import {CenterMonthlySettlementSummary} from "../healthcare-assistance/center-monthly-settlement-summary";
import {CenterSupportDesk} from "./center-support-desk";
import {CenterContentEditor} from "./center-content-editor";
import {PartnerPublicOffersWorkspace} from "./partner-public-offers-workspace";
import {CenterErpCapabilityPanel} from "./center-erp-capability-panel";
import {DoctorScheduleWorkspace} from "../appointments/doctor-schedule-workspace";
import {CenterPatientIntakePanel} from "../patients/center-patient-intake-panel";
import {CenterAssistedConsultationBooking}
 from "../appointments/center-assisted-consultation-booking";

type Row={centerRef:string;name:string;providerName:string;version:number;status:string};
type Detail={centerRef:string;providerRef:string;version:number;center:CenterDraft;status:string;
 providerStatus:string;accessState:string;publicationState:string;publicSlug:string|null};
async function get<T>(path:string):Promise<T>{
  const r=await fetch("/api/health-network/"+path,{cache:"no-store",credentials:"same-origin"});
  const result:unknown=await r.json().catch(()=>null);
  if(!r.ok)throw Error(result&&typeof result==="object"&&"message" in result&&
    typeof result.message==="string"?result.message:"Pending center unavailable");
  return result as T;
}
export function CenterDraftPortal({canViewLabPricing=false,canManageLabPricing=false,
 canViewLabEquipment=false,canManageLabEquipment=false,canUploadLabQuality=false,
 canProposeMerchant=false,canVerifyMerchant=false,canViewSettlements=false,
 labERPEnabled=false}:{
 canViewLabPricing?:boolean;canManageLabPricing?:boolean;
 canViewLabEquipment?:boolean;canManageLabEquipment?:boolean;
 canUploadLabQuality?:boolean;labERPEnabled?:boolean;
 canProposeMerchant?:boolean;canVerifyMerchant?:boolean;
 canViewSettlements?:boolean
}){
  const [centers,setCenters]=useState<Row[]>([]);
  const [active,setActive]=useState<Detail|null>(null);
  const [draft,setDraft]=useState<CenterDraft|null>(null);
  const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false);
  const [error,setError]=useState(""),[notice,setNotice]=useState("");
  const [uncertain,setUncertain]=useState(false);
  const requestKey=useRef("");
  const reviewKey=useRef("");
  const selectionSeq=useRef(0),selectedRef=useRef("");
  const [checking,setChecking]=useState(false);
  const [verifiedLicense,setVerifiedLicense]=useState("");
  const [portalTab,setPortalTab]=useState<"doctors"|"schedules"|"presentation"|"finance"|"support">("doctors");
  const loadList=useCallback(async()=>{
    const r=await get<{centers:Row[]}>("my-centers");
    if(!Array.isArray(r.centers))throw Error("Assigned center list is incomplete");
    setCenters(r.centers);
  },[]);
  useEffect(()=>{
    let alive=true;
    void get<{centers:Row[]}>("my-centers")
      .then(r=>{if(alive)setCenters(r.centers);})
      .catch(e=>{if(alive)setError(e instanceof Error?e.message:"Center access unavailable");})
      .finally(()=>{if(alive)setLoading(false);});
    return()=>{alive=false;selectionSeq.current++;};
  },[]);
  async function choose(ref:string){
    const turn=++selectionSeq.current;selectedRef.current=ref;setChecking(true);
    setError("");setNotice("");setActive(null);setDraft(null);setVerifiedLicense("");
    try{
      const record=await get<Detail>("my-centers/"+encodeURIComponent(ref));
      if(turn!==selectionSeq.current)return;
      if(!record?.center||record.centerRef!==ref)throw Error("Center draft unavailable.");
      setActive(record);setDraft(record.center);requestKey.current="";reviewKey.current="";setUncertain(false);
    }catch(e){if(turn===selectionSeq.current)setError(e instanceof Error?e.message:"Center access unavailable.");}
    finally{if(turn===selectionSeq.current)setChecking(false);}
  }
  async function save(){
    if(!active||!draft||saving||checking||uncertain)return;
    setSaving(true);setError("");setNotice("");
    if(!requestKey.current)requestKey.current=crypto.randomUUID();
    try{
      const r=await fetch("/api/health-network/my-centers/"+encodeURIComponent(active.centerRef),{
        method:"PATCH",credentials:"same-origin",cache:"no-store",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({requestKey:requestKey.current,
          expectedVersion:active.version,center:draft})
      }).catch(e=>{setUncertain(true);throw e;});
      const payload:unknown=await r.json().catch(()=>null);
      if(!r.ok){
        const message=payload&&typeof payload==="object"&&"message" in payload&&
          typeof payload.message==="string"?payload.message:"Save could not be confirmed.";
        if(r.status>=500)setUncertain(true);
        throw Error(message);
      }
      requestKey.current="";
      await choose(active.centerRef);
      await loadList();
      setNotice("Your pending center draft was saved. Foundation approval is still required.");
    }catch(e){setError(e instanceof Error?e.message:"Save outcome uncertain.");}
    finally{setSaving(false);}
  }
  async function submitForReview(){
    if(!active||saving||checking||uncertain||!verifiedLicense||active.status!=="PENDING"||
      active.providerStatus!=="VERIFIED")return;
    setSaving(true);setError("");setNotice("");
    if(!reviewKey.current)reviewKey.current=crypto.randomUUID();
    try{
      const r=await fetch("/api/health-network/my-centers/"+
        encodeURIComponent(active.centerRef)+"/submit",{
        method:"POST",credentials:"same-origin",cache:"no-store",
        headers:{"Content-Type":"application/json"},
        body:JSON.stringify({requestKey:reviewKey.current,
          expectedVersion:active.version,proofFileRef:verifiedLicense})
      }).catch(e=>{setUncertain(true);throw e;});
      const response:unknown=await r.json().catch(()=>null);
      if(!r.ok){
        if(r.status>=500)setUncertain(true);
        throw Error(response&&typeof response==="object"&&
          "message" in response&&typeof response.message==="string"?
          response.message:"Original review submission could not be confirmed.");
      }
      reviewKey.current="";
      await choose(active.centerRef);await loadList();
      setNotice("Center licence submitted for independent Foundation verification. "+
        "Activation and publication are separate.");
    }catch(e){setError(e instanceof Error?e.message:
      "Review submission outcome uncertain. Check the original center.");}
    finally{setSaving(false);}
  }
  const renderedSelection=selectionSeq.current;
  function selectCenter(ref:string){
    if(saving||checking||uncertain)return;
    if(active&&draft&&JSON.stringify(active.center)!==JSON.stringify(draft)&&!window.confirm("Discard unsaved center changes?"))return;
    void choose(ref);
  }
  return <div className="role-workspace cg-health-workspace">
    <section className="cg14-hero-banner" aria-label="My Healthcare Center command center">
      <div className="cg14-hero-left">
        <div className="cg14-hero-badge-icon" aria-hidden="true">
          <Hospital size={26} strokeWidth={2}/>
        </div>
        <div>
          <div className="cg14-hero-title-row">
            <h1>My Healthcare Center</h1>
            {active?.status==="VERIFIED"&&
              <span className="cg-hbadge cg-hbadge--verified" style={{background:"rgba(255,255,255,0.18)",color:"#FFFFFF",border:"1px solid rgba(255,255,255,0.35)"}}>
                <ShieldCheck size={13} aria-hidden="true"/> Verified Center
              </span>}
          </div>
          <p className="cg14-hero-subtitle">Complete Command Center &amp; Control Panel · Foundation approval controls verification, doctor associations and public listing.</p>
        </div>
      </div>
      <div className="cg14-hero-art" aria-hidden="true">
        <svg width="210" height="82" viewBox="0 0 210 82" fill="none" xmlns="http://www.w3.org/2000/svg">
          <rect x="28" y="24" width="44" height="54" rx="4" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.28)"/>
          <rect x="72" y="10" width="66" height="68" rx="6" fill="rgba(255,255,255,0.24)" stroke="rgba(255,255,255,0.4)"/>
          <rect x="138" y="24" width="44" height="54" rx="4" fill="rgba(255,255,255,0.16)" stroke="rgba(255,255,255,0.28)"/>
          <rect x="99" y="18" width="12" height="4" rx="1" fill="#FFFFFF"/>
          <rect x="103" y="14" width="4" height="12" rx="1" fill="#FFFFFF"/>
          <rect x="82" y="34" width="12" height="10" rx="2" fill="rgba(255,255,255,0.55)"/>
          <rect x="99" y="34" width="12" height="10" rx="2" fill="rgba(255,255,255,0.55)"/>
          <rect x="116" y="34" width="12" height="10" rx="2" fill="rgba(255,255,255,0.55)"/>
          <rect x="82" y="50" width="12" height="10" rx="2" fill="rgba(255,255,255,0.45)"/>
          <rect x="116" y="50" width="12" height="10" rx="2" fill="rgba(255,255,255,0.45)"/>
          <rect x="97" y="58" width="16" height="20" rx="2" fill="rgba(255,255,255,0.65)"/>
          <rect x="38" y="36" width="10" height="8" rx="1.5" fill="rgba(255,255,255,0.45)"/>
          <rect x="52" y="36" width="10" height="8" rx="1.5" fill="rgba(255,255,255,0.45)"/>
          <rect x="38" y="50" width="10" height="8" rx="1.5" fill="rgba(255,255,255,0.45)"/>
          <rect x="52" y="50" width="10" height="8" rx="1.5" fill="rgba(255,255,255,0.45)"/>
          <rect x="148" y="36" width="10" height="8" rx="1.5" fill="rgba(255,255,255,0.45)"/>
          <rect x="162" y="36" width="10" height="8" rx="1.5" fill="rgba(255,255,255,0.45)"/>
          <rect x="148" y="50" width="10" height="8" rx="1.5" fill="rgba(255,255,255,0.45)"/>
          <rect x="162" y="50" width="10" height="8" rx="1.5" fill="rgba(255,255,255,0.45)"/>
        </svg>
      </div>
    </section>
    {loading&&<p role="status">Checking your current center assignment…</p>}
    {!!error&&<p className="notice error" role="alert">{error}</p>}
    {!!notice&&<p className="notice" role="status">{notice}</p>}
    {uncertain&&<p role="alert">Your last save is uncertain. Refresh the original center before making another change.
      <button type="button" disabled={saving||checking||!selectedRef.current} onClick={()=>{if(selectedRef.current)void choose(selectedRef.current);}}>
        Refresh original center</button></p>}
    {!loading&&centers.length===0&&
      <div className="cg-hempty-card" role="status">
        <div className="cg-hempty-icon" aria-hidden="true">🏥</div>
        <h2>No Healthcare Center Assigned</h2>
        <p>Your current account is not affiliated with a specific healthcare center. Contact your Foundation administrator or manage providers from the Healthcare Providers console.</p>
        <Link className="cg-hnav-pill" href="/admin/health-network">Open Healthcare Providers</Link>
      </div>}
    <div className="toolbar" style={{flexWrap:"wrap",gap:"10px",marginBottom:"16px"}}>
      {centers.map(x=><button type="button" key={x.centerRef}
        className={active?.centerRef===x.centerRef?"cg14-btn-green":"cg-hbtn-outline"}
        disabled={saving||checking||uncertain} onClick={()=>selectCenter(x.centerRef)} aria-pressed={active?.centerRef===x.centerRef}>
        <Building2 size={15} aria-hidden="true"/> {x.providerName} — {x.name}</button>)}
    </div>
    {checking&&<p role="status" className="muted">Checking selected center…</p>}
    {active&&draft&&!checking&&<section className="cg-hcard">
      <div className="cg-hcard-header">
        <div style={{display:"flex",alignItems:"center",gap:"10px",flexWrap:"wrap"}}>
          <h2>{draft.displayName}</h2>
          <span className={active.status==="VERIFIED"?"cg-hbadge cg-hbadge--verified":"cg-hbadge cg-hbadge--pending"}>
            {active.status.replaceAll("_"," ")}
          </span>
          <span className={active.accessState==="ENABLED"?"cg-hbadge cg-hbadge--verified":"cg-hbadge cg-hbadge--suspended"}>
            Access: {active.accessState==="ENABLED"?"Enabled":"Disabled"}
          </span>
          <span className={active.publicationState==="PUBLISHED"?"cg-hbadge cg-hbadge--verified":"cg-hbadge cg-hbadge--pending"}>
            Listing: {active.publicationState==="PUBLISHED"?"Published":"Not published"}
          </span>
        </div>
        {active.publicationState==="PUBLISHED"&&active.publicSlug&&
          <div className="cg-hcard-actions">
            <a className="cg-hbtn-outline" href={"/healthcare/centers/"+encodeURIComponent(active.publicSlug)} target="_blank" rel="noopener noreferrer">
              <ExternalLink size={14} aria-hidden="true"/> View approved public page
            </a>
          </div>}
      </div>
      <div className="cg-hcard-body">
        <p className="muted" style={{marginTop:0,marginBottom:"14px"}}>
          Provider: <strong>{active.providerStatus.replaceAll("_"," ")}</strong> · Only the Foundation may approve, activate or publish this center.
        </p>
        {active.status==="VERIFIED"&&active.accessState==="ENABLED"&&<>
          <div className="toolbar" role="tablist" aria-label="Center workspace sections" style={{flexWrap:"wrap",gap:"8px",marginBottom:"16px"}}>
            <button type="button" role="tab" aria-selected={portalTab==="doctors"}
              className={portalTab==="doctors"?"cg14-btn-green":"cg-hbtn-outline"}
              onClick={()=>setPortalTab("doctors")}>
              <Stethoscope size={14} aria-hidden="true"/> Doctors &amp; Fees
            </button>
            <button type="button" role="tab" aria-selected={portalTab==="schedules"}
              className={portalTab==="schedules"?"cg14-btn-green":"cg-hbtn-outline"}
              onClick={()=>setPortalTab("schedules")}>
              <Calendar size={14} aria-hidden="true"/> Schedules &amp; Intake
            </button>
            <button type="button" role="tab" aria-selected={portalTab==="presentation"}
              className={portalTab==="presentation"?"cg14-btn-green":"cg-hbtn-outline"}
              onClick={()=>setPortalTab("presentation")}>
              <FileText size={14} aria-hidden="true"/> My Center Presentation
            </button>
            {(canViewSettlements||canProposeMerchant||canVerifyMerchant)&&
              <button type="button" role="tab" aria-selected={portalTab==="finance"}
                className={portalTab==="finance"?"cg14-btn-green":"cg-hbtn-outline"}
                onClick={()=>setPortalTab("finance")}>
                <Wallet size={14} aria-hidden="true"/> Finance &amp; Settlement
              </button>}
            <button type="button" role="tab" aria-selected={portalTab==="support"}
              className={portalTab==="support"?"cg14-btn-green":"cg-hbtn-outline"}
              onClick={()=>setPortalTab("support")}>
              <LifeBuoy size={14} aria-hidden="true"/> Support &amp; Operations
            </button>
          </div>
          {portalTab==="doctors"&&<div style={{display:"flex",flexDirection:"column",gap:"14px"}}>
            <CenterDoctorFees key={active.centerRef} centerRef={active.centerRef}/>
          </div>}
          {portalTab==="schedules"&&<div style={{display:"flex",flexDirection:"column",gap:"14px"}}>
            <DoctorScheduleWorkspace key={"schedule:"+active.centerRef} channel="center" centerRef={active.centerRef}/>
            <CenterPatientIntakePanel key={"intake:"+active.centerRef} centerRef={active.centerRef}/>
            <CenterAssistedConsultationBooking key={"booking:"+active.centerRef} centerRef={active.centerRef}/>
          </div>}
          {portalTab==="presentation"&&<div style={{display:"flex",flexDirection:"column",gap:"14px"}}>
            <CenterContentEditor key={"content:"+active.centerRef} centerRef={active.centerRef}/>
            {draft.capabilities.some(x=>["PHARMACY","NURSING","SURGERY"].includes(x))&&
              <PartnerPublicOffersWorkspace mode="partner" centerRef={active.centerRef}/>}
          </div>}
          {portalTab==="finance"&&<div style={{display:"flex",flexDirection:"column",gap:"14px"}}>
            {canViewSettlements&&<CenterMonthlySettlementSummary key={"settlement:"+active.centerRef} centerRef={active.centerRef}/>}
            {(canProposeMerchant||canVerifyMerchant)&&
              <CenterMerchantBinding key={"merchant:"+active.centerRef}
                centerRef={active.centerRef} canPropose={canProposeMerchant}
                canVerify={canVerifyMerchant}/>}
          </div>}
          {portalTab==="support"&&<div style={{display:"flex",flexDirection:"column",gap:"14px"}}>
            <CenterSupportDesk key={"support:"+active.centerRef} centerRef={active.centerRef}/>
            {draft.capabilities.includes("DIAGNOSTICS")&&canViewLabPricing&&
              <CenterLabPricingPanel key={"lab:"+active.centerRef}
                centerRef={active.centerRef} canManage={canManageLabPricing}/>}
            {labERPEnabled&&draft.capabilities.includes("DIAGNOSTICS")&&canViewLabEquipment&&
              <LabEquipmentWorkspace key={"equipment:"+active.centerRef}
                fixedCenterRef={active.centerRef} canView
                canManage={canManageLabEquipment} canUpload={canUploadLabQuality}/>}
            <CenterErpCapabilityPanel key={"erp:"+active.centerRef} centerRef={active.centerRef}/>
          </div>}
        </>}
        {active.status==="VERIFIED"&&active.accessState!=="ENABLED"&&
          <p className="notice" role="status">Center access is not active. Ask the Foundation to enable this verified location.</p>}
        {active.status==="PENDING"&&<div style={{display:"flex",flexDirection:"column",gap:"14px"}}>
          <CenterEditor value={draft} identityLocked disabled={saving||uncertain} onChange={setDraft}/>
          <div className="toolbar" style={{gap:"10px",flexWrap:"wrap"}}>
            <button type="button" className="cg14-btn-green" disabled={saving||uncertain}
              onClick={()=>void save()}>{saving?"Saving…":"Save pending details"}</button>
            <button type="button" className="cg-hbtn-outline" disabled={saving}
              onClick={()=>{if(window.confirm("Discard unsaved center changes?"))void choose(active.centerRef);}}>Discard unsaved changes</button>
          </div>
          <div className="cg14-subbox">
            <div className="cg14-subbox-head"><h4>Private center licence</h4></div>
            <HealthEvidenceUploader key={active.centerRef+":"+active.version} providerRef={active.providerRef}
              centerRef={active.centerRef} sourceVersion={active.version}
              classification="HEALTH_CENTER_LICENSE"
              onVerified={fileRef=>{if(renderedSelection===selectionSeq.current)setVerifiedLicense(fileRef);}}/>
            {active.providerStatus==="VERIFIED"&&<div className="toolbar" style={{marginTop:"12px"}}>
              <button type="button" className="cg14-btn-green" disabled={saving||uncertain||!verifiedLicense}
                onClick={()=>void submitForReview()}>
                Submit scanned licence for independent review</button>
            </div>}
          </div>
        </div>}
      </div>
    </section>}
  </div>;
}
