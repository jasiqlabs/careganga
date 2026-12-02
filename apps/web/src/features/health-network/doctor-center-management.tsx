"use client";
import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import {HealthSelect} from "./health-select";

type Association={associationRef:string;centerRef:string;name:string;status:string;
  centerStatus:string;version:number};
type Center={centerRef:string;name:string;providerName:string;pinCode:string};
type Fee={feeRef:string;feeKind:"CONSULTATION"|"FOLLOW_UP";
  consultationMode:"IN_PERSON"|"VIDEO";amountMinor:number;status:string;
  effectiveFromUtc:string;effectiveToUtc:string|null;current:boolean;version:number};
type ApiError=Error&{status?:number};
const readable=(s:string)=>s.replaceAll("_"," ").toLowerCase()
  .replace(/\b\w/g,c=>c.toUpperCase());
const currency=(minor:number)=>new Intl.NumberFormat("en-IN",{
  style:"currency",currency:"INR",minimumFractionDigits:0,maximumFractionDigits:2
}).format(minor/100);
async function call<T>(path:string,method:"GET"|"POST"="GET",body?:object):Promise<T>{
  const res=await fetch("/api/health-network/doctors"+path,{
    method,credentials:"same-origin",cache:"no-store",
    ...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})
  });
  const result:unknown=await res.json().catch(()=>null);
  if(!res.ok){
    const message=result&&typeof result==="object"&&"message" in result&&
      typeof result.message==="string"?result.message:
      "The center or fee outcome could not be confirmed. Check current records.";
    throw Object.assign(new Error(message),{status:res.status});
  }
  return result as T;
}
const failed=(error:unknown)=>error instanceof Error?error.message:
  "The latest healthcare change could not be confirmed.";
const unknownOutcome=(error:unknown)=>!(error&&typeof error==="object"&&
  "status" in error&&typeof error.status==="number"&&error.status<500);
function amountMinor(value:string){
  if(!/^(0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(value.trim()))
    throw new Error("Enter the fee in rupees, with at most two decimal places.");
  const [rupees,paise=""]=value.trim().split(".");
  return Number(rupees)*100+Number(paise.padEnd(2,"0"));
}
const dateUtc=(value:string)=>{
  const d=new Date(value);
  if(!value||!Number.isFinite(d.getTime()))
    throw new Error("Choose a valid fee effective date and time.");
  return d.toISOString();
};

export function DoctorCenterManagement({doctorRef,verified,canManage,canVerify}:{
  doctorRef:string;verified:boolean;canManage:boolean;canVerify:boolean
}){
  const [associations,setAssociations]=useState<Association[]>([]);
  const [options,setOptions]=useState<Center[]>([]);
  const [query,setQuery]=useState("");
  const [chosen,setChosen]=useState("");
  const [active,setActive]=useState<string|null>(null);
  const [fees,setFees]=useState<Fee[]>([]);
  const [feeKind,setFeeKind]=useState<"CONSULTATION"|"FOLLOW_UP">("CONSULTATION");
  const [mode,setMode]=useState<"IN_PERSON"|"VIDEO">("IN_PERSON");
  const [rupees,setRupees]=useState("");
  const [starts,setStarts]=useState("");
  const [ends,setEnds]=useState("");
  const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
  const [error,setError]=useState(""),[notice,setNotice]=useState("");
  const [uncertain,setUncertain]=useState(false);
  const [confirmSuspend,setConfirmSuspend]=useState<string|null>(null);
  const current=useRef(0);
  const feeReadEpoch=useRef(0);
  const keys=useRef<Record<string,string>>({});
  const keyFor=(action:string)=>{
    if(!keys.current[action])keys.current[action]=crypto.randomUUID();
    return keys.current[action];
  };
  const load=useCallback(async()=>{
    const serial=++current.current;
    const result=await call<{centers:Association[]}>(
      "/"+encodeURIComponent(doctorRef)+"/centers");
    if(serial!==current.current)return;
    setAssociations(Array.isArray(result.centers)?result.centers:[]);
  },[doctorRef]);
  const loadFees=useCallback(async(associationRef:string)=>{
    const epoch=++feeReadEpoch.current;
    const result=await call<{fees:Fee[]}>("/"+encodeURIComponent(doctorRef)+
      "/centers/"+encodeURIComponent(associationRef)+"/fees");
    if(epoch===feeReadEpoch.current)
      setFees(Array.isArray(result.fees)?result.fees:[]);
  },[doctorRef]);
  useEffect(()=>{
    ++feeReadEpoch.current;
    setLoading(true);setActive(null);setFees([]);setUncertain(false);
    void load().catch(e=>setError(failed(e))).finally(()=>setLoading(false));
  },[load]);
  async function findCenters(){
    setError("");setNotice("");
    try{
      const result=await call<{centers:Center[]}>("/eligible-centers?q="+
        encodeURIComponent(query.trim()));
      const list=Array.isArray(result.centers)?result.centers:[];
      setOptions(list);
      if(list.length===1){
        setChosen(list[0].centerRef);
        setNotice(`1 verified center found: ${list[0].name}. Click "Propose center association" to link.`);
      }else if(list.length>1){
        setChosen("");
        setNotice(`${list.length} verified centers found. Select one from the Healthcare center dropdown.`);
      }else{
        setChosen("");
        setNotice("No verified & enabled centers matched. Check that the provider & center are Verified and Center Access is Enabled.");
      }
    }catch(e){setError(failed(e));}
  }
  async function change(action:string,endpoint:string,body:object,after:()=>Promise<void>){
    if(busy||uncertain)return;
    setBusy(true);setError("");setNotice("");
    try{
      await call(endpoint,"POST",{...body,requestKey:keyFor(action)});
      delete keys.current[action];
      setConfirmSuspend(null);await after();
      setNotice("The original healthcare record was updated. Review its current status below.");
    }catch(e){
      setError(failed(e));
      if(unknownOutcome(e))setUncertain(true);
      else delete keys.current[action];
    }finally{setBusy(false);}
  }
  async function proposeAssociation(){
    if(!chosen||!canManage||!verified)return;
    const action="propose:"+chosen;
    await change(action,"/"+encodeURIComponent(doctorRef)+"/centers",
      {centerRef:chosen},async()=>{
        await load();setChosen("");setOptions([]);
      });
  }
  async function decideAssociation(row:Association,action:"approve"|"suspend"){
    if(!canVerify)return;
    const endpoint="/"+encodeURIComponent(doctorRef)+"/centers/"+
      encodeURIComponent(row.associationRef)+"/"+action;
    await change(action+":"+row.associationRef,endpoint,
      {expectedVersion:row.version},async()=>{
        await load();if(active===row.associationRef)await loadFees(row.associationRef);
      });
  }
  async function openFees(row:Association){
    ++feeReadEpoch.current;
    setError("");setNotice("");setFees([]);setActive(row.associationRef);
    const operation=loadFees(row.associationRef);
    const epoch=feeReadEpoch.current;
    try{await operation;}
    catch(e){if(epoch===feeReadEpoch.current)setError(failed(e));}
  }
  async function proposeFee(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    const row=associations.find(a=>a.associationRef===active);
    if(!row||row.status!=="APPROVED"||!canManage||busy||uncertain)return;
    try{
      const amount=amountMinor(rupees);
      const from=dateUtc(starts),to=ends?dateUtc(ends):null;
      if(to&&new Date(to).getTime()<=new Date(from).getTime())
        throw new Error("The fee end must be after the effective start.");
      const action="fee-propose:"+row.associationRef;
      await change(action,"/"+encodeURIComponent(doctorRef)+"/centers/"+
        encodeURIComponent(row.associationRef)+"/fees",{
          expectedAssociationVersion:row.version,feeKind,consultationMode:mode,
          amountMinor:amount,effectiveFromUtc:from,effectiveToUtc:to
        },async()=>{await loadFees(row.associationRef);setRupees("");setStarts("");setEnds("");});
    }catch(e){setError(failed(e));}
  }
  async function approveFee(row:Association,fee:Fee){
    if(!canVerify||fee.status!=="PROPOSED")return;
    await change("fee-approve:"+fee.feeRef,"/"+encodeURIComponent(doctorRef)+
      "/centers/"+encodeURIComponent(row.associationRef)+"/fees/"+
      encodeURIComponent(fee.feeRef)+"/approve",
      {expectedVersion:fee.version},async()=>await loadFees(row.associationRef));
  }
  const selected=associations.find(a=>a.associationRef===active);
  const badge=(s:string)=>["APPROVED","ACTIVE","VERIFIED"].includes(s)?"cg-hbadge cg-hbadge--verified":
    ["SUSPENDED","REJECTED"].includes(s)?"cg-hbadge cg-hbadge--suspended":"cg-hbadge cg-hbadge--pending";
  return <div className="cg14-subbox">
    <div className="cg14-subbox-head">
      <div>
        <h4>Doctor at healthcare centers</h4>
        {!verified&&<p className="muted" role="status">This registration must pass independent doctor
          verification before a center can be assigned.</p>}
      </div>
    </div>
    {loading&&<p role="status" className="muted">Loading approved center associations…</p>}
    {!!error&&<p role="alert" className="notice error">{error}</p>}
    {!!notice&&<p role="status" className="notice">{notice}</p>}
    {uncertain&&<div className="notice" role="alert">
      The last change may have succeeded. Refresh the original associations and fees
      before taking another action.
      <button type="button" className="cg-hbtn-outline" onClick={()=>{
        void load().then(async()=>{
          if(active)await loadFees(active);
          setUncertain(false);keys.current={};setError("");
        }).catch(e=>setError(failed(e)));
      }}>Refresh current records</button>
    </div>}
    {verified&&canManage&&<div className="cg14-subbox" style={{marginBottom:"14px"}}>
      <div className="cg14-subbox-head"><h4>Add an approved center</h4></div>
      <div className="cg14-form-grid-3" style={{alignItems:"end"}}>
        <label className="cg14-field">Find verified center by name
          <input type="search" maxLength={80} value={query} disabled={busy||uncertain}
            placeholder="Search center name or city"
            onChange={e=>setQuery(e.target.value)}/>
        </label>
        <div className="toolbar">
          <button type="button" className="cg-hbtn-outline" disabled={busy||uncertain}
            onClick={()=>void findCenters()}>Find centers</button>
        </div>
        <div className="cg14-field">Healthcare center
          <HealthSelect ariaLabel="Healthcare center" value={chosen}
            disabled={busy||uncertain||options.length===0}
            onChange={setChosen}
            options={[{value:"",label:"Select a verified center"},
              ...options.map(c=>({value:c.centerRef,label:`${c.name} — ${c.providerName} (${c.pinCode})`}))]}/>
        </div>
      </div>
      <div className="toolbar" style={{marginTop:"12px",alignItems:"center",gap:"12px",flexWrap:"wrap"}}>
        <button type="button" className="cg14-btn-green" disabled={!chosen||busy||uncertain}
          onClick={()=>void proposeAssociation()}>Propose center association</button>
        <span className="muted" style={{fontSize:"13px"}}>A center association remains pending until separately approved.
          It does not enable booking or publish a doctor.</span>
      </div>
    </div>}
    {!loading&&associations.length===0&&<p className="muted">No healthcare center association is recorded.</p>}
    {associations.length>0&&<div className="table-wrap"><table>
      <thead><tr><th>Healthcare center</th><th>Association</th><th>Actions</th></tr></thead>
      <tbody>{associations.map(row=><tr key={row.associationRef}>
        <td><strong>{row.name}</strong></td>
        <td><span className={badge(row.status)}>{readable(row.status)}</span></td><td>
          <div className="toolbar" style={{flexWrap:"wrap",gap:"8px"}}>
            {["APPROVED","SUSPENDED"].includes(row.status)&&
              <button type="button" className="cg-hbtn-outline" disabled={busy||uncertain}
                onClick={()=>void openFees(row)}>
                {row.status==="SUSPENDED"?"View past fee history":"View center fees"}
              </button>}
            {row.status==="PENDING"&&canVerify&&<button type="button" className="cg14-btn-green"
              disabled={busy||uncertain}
              onClick={()=>void decideAssociation(row,"approve")}>Approve association</button>}
            {row.status==="APPROVED"&&canVerify&&confirmSuspend!==row.associationRef&&
              <button type="button" className="cg-hbtn-outline" disabled={busy||uncertain}
                onClick={()=>setConfirmSuspend(row.associationRef)}>Suspend at center</button>}
            {row.status==="APPROVED"&&canVerify&&confirmSuspend===row.associationRef&&<>
              <button type="button" className="cg14-btn-green" disabled={busy||uncertain}
                onClick={()=>void decideAssociation(row,"suspend")}>Confirm suspension</button>
              <button type="button" className="cg-hbtn-outline" disabled={busy}
                onClick={()=>setConfirmSuspend(null)}>Cancel</button>
            </>}
          </div>
        </td>
      </tr>)}</tbody>
    </table></div>}
    {selected&&<div className="cg14-subbox" style={{marginTop:"14px"}}>
      <div className="cg14-subbox-head">
        <div>
          <h4>{selected.name} — consultation fees</h4>
          <p className="muted">Only this center&apos;s approved prices and original proposed history are shown.
            A fee is not an appointment, payment or availability slot.</p>
        </div>
      </div>
      {!loading&&fees.length===0&&<p className="muted">No consultation fees are recorded for this center.</p>}
      {fees.length>0&&<div className="table-wrap" style={{marginBottom:"14px"}}><table>
        <thead><tr><th>Type</th><th>Mode</th><th>Amount</th>
          <th>Valid from</th><th>Valid until</th><th>Status</th><th>Action</th></tr></thead>
        <tbody>{fees.map(f=><tr key={f.feeRef}>
          <td>{readable(f.feeKind)}</td><td>{readable(f.consultationMode)}</td>
          <td><strong>{currency(f.amountMinor)}</strong></td>
          <td>{new Date(f.effectiveFromUtc).toLocaleString("en-IN")}</td>
          <td>{f.effectiveToUtc?new Date(f.effectiveToUtc).toLocaleString("en-IN"):"Until changed"}</td>
          <td><span className={badge(f.current?"APPROVED":f.status)}>{f.current?"Current approved":readable(f.status)}</span></td>
          <td>{f.status==="PROPOSED"&&canVerify&&
            <button type="button" className="cg14-btn-green" disabled={busy||uncertain}
              onClick={()=>void approveFee(selected,f)}>Approve price</button>}</td>
        </tr>)}</tbody></table></div>}
      {canManage&&selected.status==="APPROVED"&&<form
        onSubmit={e=>void proposeFee(e)}>
        <h4 style={{marginBottom:"10px"}}>Propose a center fee</h4>
        <div className="cg14-form-grid-3">
          <div className="cg14-field">Fee type
            <HealthSelect ariaLabel="Fee type" disabled={busy||uncertain} value={feeKind}
              onChange={v=>setFeeKind(v as typeof feeKind)}
              options={[
                {value:"CONSULTATION",label:"Consultation"},
                {value:"FOLLOW_UP",label:"Follow-up"}
              ]}/>
          </div>
          <div className="cg14-field">Consultation mode
            <HealthSelect ariaLabel="Consultation mode" disabled={busy||uncertain} value={mode}
              onChange={v=>setMode(v as typeof mode)}
              options={[
                {value:"IN_PERSON",label:"At center"},
                {value:"VIDEO",label:"Video consultation"}
              ]}/>
          </div>
          <label className="cg14-field">Fee in rupees (₹)
            <input required inputMode="decimal" placeholder="300.00"
              value={rupees} disabled={busy||uncertain}
              onChange={e=>setRupees(e.target.value)}/>
          </label>
          <label className="cg14-field">Effective from (local date and time)
            <input required type="datetime-local" value={starts}
              disabled={busy||uncertain}
              onChange={e=>setStarts(e.target.value)}/>
          </label>
          <label className="cg14-field">Valid until (optional)
            <input type="datetime-local" value={ends}
              disabled={busy||uncertain}
              onChange={e=>setEnds(e.target.value)}/>
          </label>
        </div>
        <div className="toolbar" style={{marginTop:"12px",alignItems:"center",gap:"12px",flexWrap:"wrap"}}>
          <button type="submit" className="cg14-btn-green" disabled={busy||uncertain}>
            {busy?"Saving fee proposal…":"Save fee proposal"}</button>
          <span className="muted" style={{fontSize:"13px"}}>For a future fee change, choose a start time after the
            current approved price. The earlier amount stays in history.</span>
        </div>
      </form>}
    </div>}
  </div>;
}
