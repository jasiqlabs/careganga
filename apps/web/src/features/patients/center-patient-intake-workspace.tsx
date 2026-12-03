"use client";
import {useEffect,useRef,useState} from "react";
import {Building2,Info,ShieldCheck} from "lucide-react";
import {HealthSelect} from "../health-network/health-select";
import {CenterPatientIntakePanel} from "./center-patient-intake-panel";
import {CenterAssistedConsultationBooking}
 from "../appointments/center-assisted-consultation-booking";

type Center={centerRef:string;centerName:string;providerName:string};
type Options={centers:Center[]};
const UUID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
/** Separate from CG14 center profile-editing. Intake-only reception roles
 * see only original currently assigned eligible center options.
 */
export function CenterPatientIntakeWorkspace(){
 const [centers,setCenters]=useState<Center[]>([]);
 const [chosen,setChosen]=useState("");
 const [loading,setLoading]=useState(true),[error,setError]=useState("");
 const [identityDisplay,setIdentityDisplay]=useState("");
 const [identityToken,setIdentityToken]=useState("");
 const [identityChecked,setIdentityChecked]=useState(false);
 const [verificationBusy,setVerificationBusy]=useState(false),[verificationUncertain,setVerificationUncertain]=useState(false);
 const [verificationMessage,setVerificationMessage]=useState("");
 const verificationKey=useRef<{signature:string;requestKey:string}|null>(null);
 async function verifyPatient(){
  if(verificationBusy||!chosen||!identityChecked||
    !/^CGP-[A-F0-9]{16}$/.test(identityDisplay)||
    !/^CGI-[A-F0-9]{24}$/.test(identityToken))return;
  setVerificationBusy(true);setVerificationMessage("");
  const signature=chosen+"|"+identityDisplay+"|"+identityToken;
  if(verificationUncertain&&verificationKey.current?.signature!==signature){setVerificationBusy(false);setVerificationMessage("Retry the original identity check without changing its details.");return;}
  if(verificationKey.current?.signature!==signature)
   verificationKey.current={signature,requestKey:crypto.randomUUID()};
  try{
   const response=await fetch("/api/appointments/patients/my-centers/"+
    encodeURIComponent(chosen)+"/verify-identity",{
    method:"POST",cache:"no-store",credentials:"same-origin",
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({requestKey:verificationKey.current.requestKey,
     virtualPatientId:identityDisplay,verificationCode:identityToken,
     identityCheckedInPerson:true})}).catch(e=>{setVerificationUncertain(true);throw e;});
   const raw:unknown=await response.json().catch(()=>null);
   if(!response.ok){setVerificationUncertain(response.status>=500);throw Error(raw&&typeof raw==="object"&&"message" in raw&&
    typeof raw.message==="string"?raw.message:
    "Identity check cannot be confirmed. Retry the original request key.");}
   if(!raw||typeof raw!=="object"||!("virtualPatientId" in raw)||raw.virtualPatientId!==identityDisplay||!("profileStatus" in raw)||raw.profileStatus!=="VERIFIED"){setVerificationUncertain(true);throw Error("The original identity check could not be verified. Retry the same request.");}
   setVerificationUncertain(false);
   setVerificationMessage("Identity verification recorded. The patient can refresh their profile and book a consultation.");
   setIdentityToken("");setIdentityChecked(false);verificationKey.current=null;
  }catch(e){setVerificationMessage(e instanceof Error?e.message:
   "Identity verification is uncertain. Recheck the same request.");}
  finally{setVerificationBusy(false);}
 }

 useEffect(()=>{
  let active=true;
  void fetch("/api/appointments/patients/my-centers/intake-options",{
   cache:"no-store",credentials:"same-origin"
  }).then(async response=>{
   const data:unknown=await response.json().catch(()=>null);
   if(!response.ok)throw Error(data&&typeof data==="object"&&
    "message" in data&&typeof data.message==="string"?data.message:
    "Current center assignment could not be confirmed.");
   if(!data||typeof data!=="object"||!("centers" in data)||
    !Array.isArray(data.centers))throw Error("Current center options are unavailable.");
   return data as Options;
  }).then(options=>{
   if(!active)return;
   const valid=options.centers.filter(item=>item&&typeof item==="object"&&
    typeof item.centerRef==="string"&&UUID.test(item.centerRef)&&
    typeof item.centerName==="string"&&typeof item.providerName==="string");
   setCenters(valid);
   setChosen(valid.length===1?valid[0].centerRef:"");
  }).catch(e=>{if(active)setError(e instanceof Error?e.message:
    "Current center assignment could not be confirmed.");})
  .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[]);
 return <div className="role-workspace" style={{display:"flex",flexDirection:"column",gap:"16px"}}>
  <header className="topbar" style={{marginBottom:0}}><div>
   <h1>Patient &amp; Booking Management</h1>
   <p>Center reception · provisional patient registration</p>
  </div></header>
  <div className="cg14-status-banner" style={{marginBottom:0}}>
   <Info size={16} aria-hidden="true" style={{flexShrink:0}}/>
   <span>Only your assigned, currently approved healthcare centers are available.
    Register a provisional patient, record a separately verified in-person identity
    check, or book a consultation when the patient supplies their own one-time
    center authorization code. These are distinct actions.</span>
  </div>
  {loading&&<p role="status" className="muted">Checking authorized healthcare centers…</p>}
  {!!error&&<p role="alert" className="notice error">{error}</p>}
  {!loading&&!error&&centers.length===0&&
   <div className="cg14-restricted-card" role="status">
    <Building2 size={18} aria-hidden="true" style={{color:"#64748B",flexShrink:0,marginTop:"2px"}}/>
    <div>
     <strong style={{display:"block",marginBottom:"2px",color:"#102A24"}}>No verified center assigned for intake</strong>
     <span style={{fontSize:"0.84rem"}}>No verified healthcare center is currently assigned for patient intake.
      Ask a Foundation administrator to check your current center assignment.</span>
    </div>
   </div>}
  {!loading&&centers.length>0&&<div className="cg14-settlement-card">
   <div className="cg14-form-grid-2">
    <div className="cg14-field">Register at healthcare center
     <HealthSelect ariaLabel="Register at healthcare center" value={chosen}
      disabled={verificationBusy||verificationUncertain}
      onChange={v=>{setChosen(v);setIdentityDisplay("");setIdentityToken("");setIdentityChecked(false);setVerificationMessage("");verificationKey.current=null;}}
      options={[{value:"",label:"Select your assigned center"},
       ...centers.map(x=>({value:x.centerRef,label:`${x.centerName} — ${x.providerName}`}))]}/>
    </div>
   </div>
  </div>}
  {chosen&&centers.some(x=>x.centerRef===chosen)&&<>
   <section className="cg14-settlement-card" aria-label="In-person patient identity verification">
    <div className="cg14-settlement-head">
     <div className="cg14-settlement-title">
      <div className="cg14-settlement-title-icon" aria-hidden="true"><ShieldCheck size={18}/></div>
      <h3>Verify a signed-in patient&apos;s identity</h3>
     </div>
    </div>
    <p className="muted" style={{marginTop:0}}>Ask the patient to open their own CareGanga patient profile and generate
     a one-time verification code. Check their identity document in person.
     A shared family mobile number or Virtual Patient ID alone is insufficient.</p>
    <form onSubmit={e=>{e.preventDefault();void verifyPatient();}}
     style={{display:"flex",flexDirection:"column",gap:"12px"}}>
     <div className="cg14-form-grid-2">
      <label className="cg14-field">Patient&apos;s Virtual Patient ID
       <input type="text" required maxLength={20} value={identityDisplay} disabled={verificationBusy||verificationUncertain}
        onChange={e=>{setIdentityDisplay(e.target.value.trim().toUpperCase());
         verificationKey.current=null;}} placeholder="CGP-XXXXXXXXXXXXXXXX"/>
      </label>
      <label className="cg14-field">Current one-time clinic code
       <input type="text" required maxLength={28} value={identityToken} disabled={verificationBusy||verificationUncertain}
        onChange={e=>{setIdentityToken(e.target.value.trim().toUpperCase());
         verificationKey.current=null;}} placeholder="CGI-XXXXXXXXXXXXXXXXXXXXXXXX"/>
      </label>
     </div>
     <label style={{display:"flex",alignItems:"flex-start",gap:"8px",cursor:"pointer"}}>
      <input type="checkbox" style={{width:"auto",marginTop:"3px"}} checked={identityChecked} disabled={verificationBusy||verificationUncertain}
       onChange={e=>setIdentityChecked(e.target.checked)}/>
      <span>I checked the patient&apos;s identity document in person and it matches the
       patient presenting their signed-in CareGanga profile.</span>
     </label>
     <div className="toolbar">
      <button type="submit" className="cg14-btn-green" disabled={verificationBusy||!identityChecked||
       !/^CGP-[A-F0-9]{16}$/.test(identityDisplay)||!/^CGI-[A-F0-9]{24}$/.test(identityToken)}>
       {verificationBusy?"Verifying…":verificationUncertain?"Retry original identity check":"Record verified identity"}</button>
     </div>
     {!!verificationMessage&&<p role="status" className="notice" aria-live="polite">{verificationMessage}</p>}
    </form>
   </section>
   <CenterPatientIntakePanel centerRef={chosen} key={chosen}/>
   <CenterAssistedConsultationBooking centerRef={chosen} key={"booking:"+chosen}/>
  </>}
 </div>;
}
