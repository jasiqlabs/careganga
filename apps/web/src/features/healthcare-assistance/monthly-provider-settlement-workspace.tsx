"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import {Building2,CalendarRange,CheckCircle2,ClipboardCheck,IndianRupee,Landmark,RefreshCw,ShieldCheck,Wallet,X} from "lucide-react";
import {HealthSelect} from "../health-network/health-select";
import {VerifiedProviderPayoutPanel} from "./verified-provider-payout-panel";
type Center={centerRef:string;name:string};
type Summary={month:string;state:string;settlementRef?:string;revision?:number;
 postedLiabilities?:number;eligibleAccruedMinor?:string;proposedClaimMinor?:string;
 approvedFoundationMinor:string;actualPaidMinor:string;
 centerGrossServicesMinor?:string;patientPayableMinor?:string;
 patientCollectedVerifiedMinor?:string;patientRefundedMinor?:string;
 partnerPatientCollectedAttestedMinor?:string;
 foundationApprovedLiabilityMinor?:string;
 originalApprovedFoundationMinor?:string;
 effectiveState?:string;originalClaimState?:string;adjustedFoundationMinor?:string;
 grossFoundationPaidMinor?:string;verifiedProviderRecoveryMinor?:string;
 collectionsScope?:"VERIFIED_TO_DATE_FOR_COMPLETED_SERVICES";
 outstandingMinor:string;currency?:string;independentlyApproved?:boolean;
 paidVerified:boolean;patientCollectionNotFoundationIncome:true};
type Props={canPropose:boolean;canReview:boolean;canPay:boolean};
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const MONTH=/^20[2-9]\d-(0[1-9]|1[0-2])$/;
const money=(v:string|undefined|null)=>typeof v==="string"&&/^-?\d{1,14}$/.test(v)&&Number.isSafeInteger(Number(v))?new Intl.NumberFormat("en-IN",{
 style:"currency",currency:"INR",maximumFractionDigits:2}).format(Number(v)/100):"—";
const root="/api/healthcare-assistance/provider-settlements/";
async function api<T>(path:string,body?:object):Promise<T>{
 const reply=await fetch(root+path,{credentials:"same-origin",cache:"no-store",
  method:body?"POST":"GET",...(body?{
   headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
 const data:unknown=await reply.json().catch(()=>null);
 if(!reply.ok)throw Object.assign(new Error(data&&typeof data==="object"&&
  "message" in data&&typeof data.message==="string"?data.message:
  "Original settlement claim source unavailable."),{status:reply.status});
 if(!data||typeof data!=="object"||Array.isArray(data))
  throw Error("Original monthly source was not verified.");
 return data as T;
}
function verified(x:Summary){
 return typeof x.month==="string"&&typeof x.state==="string"&&
  typeof x.approvedFoundationMinor==="string"&&
  typeof x.actualPaidMinor==="string"&&
  typeof x.outstandingMinor==="string"&&typeof x.paidVerified==="boolean"&&
  x.patientCollectionNotFoundationIncome===true;
}
/** Uses CG14/CG15/CG17/CG09 originals. Nothing here executes a bank transfer.
 * Approval is explicitly independent from proposal and later actual payout.
 */
export function MonthlyProviderSettlementWorkspace({canPropose,canReview,canPay}:Props){
 const [centers,setCenters]=useState<Center[]>([]);
 const [center,setCenter]=useState(""),[month,setMonth]=useState("");
 const [data,setData]=useState<Summary|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [uncertain,setUncertain]=useState(false);
 const attempt=useRef<{kind:"propose"|"review";center:string;month:string;
  key:string;revision:number}|null>(null);
 const revision=useRef(0);
 useEffect(()=>{
  let live=true;
  void api<{centers:Center[]}>("centers/eligible").then(v=>{
   if(!live)return;
   if(!Array.isArray(v.centers)||v.centers.length>50)
    throw Error("Original verified center options are unavailable.");
   setCenters(v.centers.filter(x=>ID.test(x.centerRef)&&x.name));
   if(v.centers.length===1)setCenter(v.centers[0].centerRef);
  }).catch(e=>{if(live)setError(e instanceof Error?e.message:
   "Foundation centers unavailable.")})
   .finally(()=>{if(live)setLoading(false)});
  return()=>{live=false};
 },[]);
 const load=useCallback(async(c:string,m:string)=>{
  if(!ID.test(c)||!MONTH.test(m))
   throw Error("Select a verified healthcare center and calendar month.");
  const v=await api<Summary>("centers/"+c+"/months/"+m);
  if(!verified(v)||v.month!==m)throw Error("Original monthly posting status is incomplete.");
  return v;
 },[]);
 useEffect(()=>{
  const nonce=++revision.current;
  setData(null);setError("");setNotice("");setUncertain(false);
  attempt.current=null;
  if(!ID.test(center)||!MONTH.test(month)){setLoading(false);return;}
  setLoading(true);
  void load(center,month).then(v=>{
   if(nonce===revision.current)setData(v);
  }).catch(e=>{if(nonce===revision.current)
   setError(e instanceof Error?e.message:"Original settlement unavailable.");})
   .finally(()=>{if(nonce===revision.current)setLoading(false)});
 },[center,month,load]);
 async function refresh(){
  if(busy||!ID.test(center)||!MONTH.test(month))return;
  setBusy(true);setError("");setNotice("");
  try{
   const v=await load(center,month);setData(v);setUncertain(false);
   if(v.state!=="NOT_PREPARED")attempt.current=null;
  }catch(e){setUncertain(true);setError(e instanceof Error?e.message:"Original claim unavailable.");}
  finally{setBusy(false);}
 }
 async function execute(kind:"propose"|"review"){
  if(busy||!data||uncertain||!ID.test(center)||!MONTH.test(month))return;
  if(kind==="propose"&&(!canPropose||data.state!=="NOT_PREPARED"||
    !data.postedLiabilities))return;
  if(kind==="review"&&(!canReview||data.state!=="PROPOSED"||
    !Number.isSafeInteger(data.revision)))return;
  const prompt=kind==="review"?
   "Independently approve this source-backed Foundation provider claim? "+
   "This does not send money or mark a bank transfer as paid.":
   "Prepare an original monthly claim only from already recorded "+
   "Foundation obligations? No patient money will be collected.";
  if(!window.confirm(prompt))return;
  const expectedRevision=kind==="review"?data.revision!:1;
  if(!attempt.current||attempt.current.kind!==kind||
   attempt.current.center!==center||attempt.current.month!==month)
   attempt.current={kind,center,month,key:crypto.randomUUID(),
    revision:expectedRevision};
  setBusy(true);setError("");setNotice("");
  try{
   const payload=kind==="review"?
    {requestKey:attempt.current.key,expectedRevision:attempt.current.revision}:
    {requestKey:attempt.current.key};
   const v=await api<Summary>("centers/"+center+"/months/"+month+"/"+
    (kind==="review"?"review":"propose"),payload);
   if(!verified(v)||v.state!==(kind==="review"?"APPROVED":"PROPOSED"))
    throw Error("The original claim outcome could not be confirmed.");
   setData(v);setUncertain(false);attempt.current=null;
   try{setData(await load(center,month));}catch{/* Original mutation confirmed; UI can refresh later. */}
   setNotice(kind==="review"?
    "Independent monthly claim approval recorded. No provider bank payment has occurred.":
    "Source-backed monthly claim prepared. Independent approval is required.");
  }catch(e){
   const status=e&&typeof e==="object"&&"status" in e&&
    typeof e.status==="number"?e.status:503;
   setUncertain(status>=500);
   if(status<500)attempt.current=null;
   setError(e instanceof Error?e.message:
    "Original settlement claim outcome uncertain. Refresh before retrying.");
  }finally{setBusy(false);}
 }
 const claimStatusLabel=data?(data.effectiveState??data.state).replaceAll("_"," "):"—";
 const outstandingLabel=data&&["APPROVED","PARTIALLY_SETTLED","SETTLED"].includes(data.state)?
  money(data.outstandingMinor):"Not yet approved";
 return <section className="cg17-policy-workspace" aria-label="Monthly Foundation provider settlements">
  <header className="cg17-page-header">
   <div className="cg17-page-header-left">
    <div className="cg17-page-icon-badge" aria-hidden="true">
     <Wallet size={22} strokeWidth={2}/>
    </div>
    <div>
     <h1 className="cg17-page-title">Healthcare Provider Settlements</h1>
     <p className="cg17-page-subtitle">These claims use approved completed services and the original posted
      Foundation accounting obligations. Center-collected patient money is never
      Foundation income. A reviewed claim does not prove provider payment.</p>
    </div>
   </div>
   {!!data&&<div className="cg17-page-actions">
    <button type="button" className="cg17-btn-secondary" disabled={busy} onClick={()=>void refresh()}>
     <RefreshCw size={14} aria-hidden="true"/> {busy?"Checking…":"Refresh original monthly status"}
    </button>
   </div>}
  </header>

  <div className="cg17-kpi-row" aria-label="Source-backed settlement totals">
   <div className="cg17-kpi-tile cg17-kpi-tile--amber">
    <div className="cg17-kpi-tile-icon" aria-hidden="true"><IndianRupee size={20} strokeWidth={2}/></div>
    <div>
     <span className="cg17-kpi-tile-label">Verified patient collections</span>
     <strong className="cg17-kpi-tile-value">{data?.collectionsScope==="VERIFIED_TO_DATE_FOR_COMPLETED_SERVICES"?
      money(data.patientCollectedVerifiedMinor):"—"}</strong>
    </div>
   </div>
   <div className="cg17-kpi-tile cg17-kpi-tile--mint">
    <div className="cg17-kpi-tile-icon" aria-hidden="true"><CheckCircle2 size={20} strokeWidth={2}/></div>
    <div>
     <span className="cg17-kpi-tile-label">Foundation claim status</span>
     <strong className="cg17-kpi-tile-value" style={{fontSize:"0.98rem"}}>{claimStatusLabel}</strong>
    </div>
   </div>
   <div className="cg17-kpi-tile cg17-kpi-tile--blue">
    <div className="cg17-kpi-tile-icon" aria-hidden="true"><Landmark size={20} strokeWidth={2}/></div>
    <div>
     <span className="cg17-kpi-tile-label">Verified provider payout</span>
     <strong className="cg17-kpi-tile-value">{data?money(data.actualPaidMinor):"—"}</strong>
    </div>
   </div>
   <div className="cg17-kpi-tile cg17-kpi-tile--lavender">
    <div className="cg17-kpi-tile-icon" aria-hidden="true"><ClipboardCheck size={20} strokeWidth={2}/></div>
    <div>
     <span className="cg17-kpi-tile-label">Outstanding approved claim</span>
     <strong className="cg17-kpi-tile-value" style={{fontSize:outstandingLabel==="Not yet approved"?"0.95rem":"1.22rem"}}>{outstandingLabel}</strong>
    </div>
   </div>
  </div>

  {!!error&&<div className="notice error cg17-alert-row" role="alert">
   <span>{error}</span>
   <button type="button" className="cg17-alert-dismiss" aria-label="Dismiss error" onClick={()=>setError("")}>
    <X size={14} aria-hidden="true"/>
   </button>
  </div>}
  {!!notice&&<p role="status" className="notice">{notice}</p>}

  <section className="cg17-card">
   <div className="cg17-card-header">
    <h2 className="cg17-card-header-title">
     <CalendarRange size={16} aria-hidden="true"/>
     Settlement Center &amp; Month Scope
    </h2>
   </div>
   <div className="cg17-card-body">
    <div className="cg17-form-grid-2">
     <div className="field">
      <label>Verified healthcare center</label>
      <HealthSelect
       value={center}
       disabled={busy||uncertain}
       ariaLabel="Verified healthcare center"
       options={[
        {value:"",label:"Select a center"},
        ...centers.map(c=>({value:c.centerRef,label:c.name}))
       ]}
       onChange={val=>setCenter(val)}
      />
     </div>
     <label className="field">Original liability month
      <input type="month" min="2020-01" value={month} disabled={busy||uncertain}
       onChange={e=>setMonth(e.target.value)}/>
     </label>
    </div>

    {loading&&<div style={{display:"flex",flexDirection:"column",gap:"8px"}} role="status" aria-label="Loading monthly sources">
     <div className="cg17-skeleton-line" style={{width:"40%"}}/>
     <div className="cg17-skeleton-line" style={{width:"100%",height:"36px"}}/>
     <span className="muted" style={{fontSize:"0.78rem"}}>Checking original monthly sources…</span>
    </div>}

    {(!center||!month)&&!loading&&<div className="cg17-empty-center-box">
     <div className="cg17-empty-center-icon" aria-hidden="true">
      <Building2 size={20} strokeWidth={2}/>
     </div>
     <h3 className="cg17-empty-center-title">Select Center and Liability Month</h3>
     <p className="cg17-empty-center-text">Choose an approved healthcare center and calendar month above to load completed eligible service totals, Foundation monthly claims, and verified bank payouts.</p>
    </div>}
   </div>
  </section>

  {data&&<div className="cg17-split-grid">
   <div className="cg17-main-col">
    {data.collectionsScope==="VERIFIED_TO_DATE_FOR_COMPLETED_SERVICES"&&
     data.centerGrossServicesMinor!==undefined&&<section className="cg17-card"
      aria-label="Original H17 service and contribution breakdown">
      <div className="cg17-card-header">
       <h2 className="cg17-card-header-title">
        <ClipboardCheck size={16} aria-hidden="true"/>
        Completed eligible services in {data.month}
       </h2>
      </div>
      <div className="cg17-card-body">
       <div className="cg17-table-wrap"><table className="cg17-table">
        <thead><tr><th>Settlement metric</th><th>Verified amount</th></tr></thead>
        <tbody>
         <tr><td>Eligible center gross service value</td><td><strong>{money(data.centerGrossServicesMinor)}</strong></td></tr>
         <tr><td>Patient due from eligible original charges</td><td>{money(data.patientPayableMinor)}</td></tr>
         <tr><td>Center patient collections verified to date for these services</td><td>{money(data.patientCollectedVerifiedMinor)}</td></tr>
         <tr><td>Partner-attested patient collections for approved pharmacy/nursing/OT</td><td>{money(data.partnerPatientCollectedAttestedMinor)}</td></tr>
         <tr><td>Center patient refunds/corrections to date</td><td>{money(data.patientRefundedMinor)}</td></tr>
         <tr><td><strong>Original approved Foundation liability</strong></td><td><strong style={{color:"#0A4D26"}}>{money(data.foundationApprovedLiabilityMinor)}</strong></td></tr>
        </tbody>
       </table></div>
       <p style={{margin:0,fontSize:"0.78rem",color:"#4B5563"}}>Actual center receipts are verified money received by the
        center, not Foundation income. Collections and refunds can occur
        after the original service month.</p>
      </div>
     </section>}

    <section className="cg17-card">
     <div className="cg17-card-header">
      <h2 className="cg17-card-header-title">
       <ShieldCheck size={16} aria-hidden="true"/>
       Settlement overview — {data.month}
      </h2>
      <span className={`cg17-badge ${
       ["APPROVED","SETTLED"].includes(data.state)?"cg17-badge--green":
       ["PROPOSED","PARTIALLY_SETTLED"].includes(data.state)?"cg17-badge--yellow":
       "cg17-badge--muted"
      }`}>
       {data.state.replaceAll("_"," ")}
      </span>
     </div>
     <div className="cg17-card-body">
      <div className="cg17-table-wrap"><table className="cg17-table">
       <tbody>
        <tr><td>Original monthly claim</td><td><strong>{data.state.replaceAll("_"," ")}</strong></td></tr>
        {data.effectiveState&&data.effectiveState!==data.state&&
         <tr><td>Current verified payable status</td><td><strong>{data.effectiveState.replaceAll("_"," ")}</strong></td></tr>}
        <tr>
         <td>{data.state==="NOT_PREPARED"?"Eligible posted liabilities":
          data.state==="PROPOSED"?"Prepared claim awaiting independent approval":
          "Approved monthly Foundation claim"}</td>
         <td><strong>{money(data.state==="NOT_PREPARED"?data.eligibleAccruedMinor:
          data.state==="PROPOSED"?data.proposedClaimMinor:
          data.approvedFoundationMinor)}</strong></td>
        </tr>
        {data.adjustedFoundationMinor&&/^-?\d+$/.test(data.adjustedFoundationMinor)&&BigInt(data.adjustedFoundationMinor)>0n&&<>
         <tr><td>Historical original approved claim</td><td>{money(data.originalApprovedFoundationMinor)}</td></tr>
         <tr><td>Verified Foundation liability corrections</td><td>{money(data.adjustedFoundationMinor)}</td></tr>
         <tr><td>Original gross bank payout</td><td>{money(data.grossFoundationPaidMinor)}</td></tr>
         <tr><td>Actual verified returned bank money</td><td>{money(data.verifiedProviderRecoveryMinor)}</td></tr>
        </>}
        <tr><td>Verified actual provider payout</td><td><strong>{money(data.actualPaidMinor)}</strong></td></tr>
        <tr><td>Outstanding approved claim</td><td><strong>{outstandingLabel}</strong></td></tr>
       </tbody>
      </table></div>

      <p style={{margin:0,fontSize:"0.78rem",color:"#4B5563"}}>Patient collection is excluded. Provider payment remains unverified
       unless a separate verified bank reconciliation confirms it.</p>

      {uncertain&&<p className="notice error" role="alert" style={{margin:0}}>
       The last outcome may have succeeded. Refresh the original claim before retrying
       rather than creating a different request.</p>}

      <div className="toolbar" style={{flexWrap:"wrap",gap:"10px"}}>
       {data.state==="NOT_PREPARED"&&canPropose&&
        <button type="button" className="cg17-btn-primary" disabled={busy||uncertain||
         !data.postedLiabilities} onClick={()=>void execute("propose")}>
         Prepare source-backed monthly claim</button>}
       {data.state==="PROPOSED"&&canReview&&
        <button type="button" className="cg17-btn-primary" disabled={busy||uncertain}
         onClick={()=>void execute("review")}>
         Independently approve original claim</button>}
       <button type="button" className="cg17-btn-secondary" disabled={busy} onClick={()=>void refresh()}>
        <RefreshCw size={14} aria-hidden="true"/> {busy?"Checking…":"Refresh original monthly status"}</button>
      </div>
     </div>
    </section>
   </div>

   <div className="cg17-side-col">
    {canPay&&!uncertain&&["APPROVED","PARTIALLY_SETTLED"].includes(data.state)?
     <VerifiedProviderPayoutPanel key={data.settlementRef}
      centerRef={center} month={month} onApplied={refresh}/>:
     <section className="cg17-card" aria-label="Verified CG09 provider bank payout status">
      <div className="cg17-card-header">
       <h2 className="cg17-card-header-title">
        <Landmark size={16} aria-hidden="true"/>
        Verified Bank Payout
       </h2>
      </div>
      <div className="cg17-card-body">
       <div className="cg17-empty-center-box" style={{padding:"18px 14px"}}>
        <div className="cg17-empty-center-icon" aria-hidden="true">
         <Landmark size={18} strokeWidth={2}/>
        </div>
        <h3 className="cg17-empty-center-title">Payout Allocation Not Active</h3>
        <p className="cg17-empty-center-text">Bank payout allocation becomes available after the monthly claim is independently approved and while an unpaid balance remains.</p>
       </div>
      </div>
     </section>}
   </div>
  </div>}
 </section>;
}
