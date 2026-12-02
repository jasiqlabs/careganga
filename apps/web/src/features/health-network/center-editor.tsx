"use client";
import {useEffect,useState} from "react";
import {Check,Clock,Plus,Stethoscope,Trash2} from "lucide-react";
import {HealthSelect} from "./health-select";

export type CenterDraft={
  centerCode:string;displayName:string;centerType:string;addressLine:string;
  stateRef:string;districtRef:string;blockRef:string|null;pinCode:string;
  latitude:number|null;longitude:number|null;timeZone:string;publicPhone:string|null;
  diagnosticLicenseValidThrough:string|null;
  hours:{weekday:number;openLocal:string;closeLocal:string;serviceType:string}[];
  capabilities:string[];
};
type Option={value:string;label:string;level:string};
const types=[
  ["HOSPITAL","Hospital"],["CLINIC","Clinic"],["DIAGNOSTIC_LAB","Diagnostic lab"],
  ["PHARMACY","Pharmacy"],["NURSING","Nursing center"],["OTHER","Other facility"],
  ["POLYCLINIC","Polyclinic"],["DIAGNOSTIC_CENTER","Diagnostic center"],
  ["DENTAL_CLINIC","Dental clinic"],["MEDICAL_LABORATORY","Medical laboratory"],
  ["NURSING_HOME","Nursing home"],["ORTHOPEDIC_CLINIC","Orthopedic clinic"],
  ["HOMEOPATHY_CLINIC","Homeopathy clinic"],["AYURVEDIC_CLINIC","Ayurvedic clinic"]
] as const;
const services=[
  ["CONSULTATION","Consultations"],["DIAGNOSTICS","Diagnostics"],
  ["PHARMACY","Pharmacy"],["NURSING","Nursing"],["SURGERY","Surgery"],
  ["EMERGENCY","Emergency care"]
] as const;
const days=["Sunday","Monday","Tuesday","Wednesday","Thursday","Friday","Saturday"];
export function blankCenter():CenterDraft{
  return {centerCode:"",displayName:"",centerType:"CLINIC",addressLine:"",
    stateRef:"",districtRef:"",blockRef:null,pinCode:"",
    latitude:null,longitude:null,timeZone:"Asia/Kolkata",publicPhone:null,
    diagnosticLicenseValidThrough:null,hours:[],capabilities:[]};
}
async function fetchAreas(level:string,parentRef?:string):Promise<Option[]>{
  const params=new URLSearchParams({level,...(parentRef?{parentRef}:{})});
  const res=await fetch("/api/health-network/geography?"+params.toString(),{cache:"no-store"});
  const data:unknown=await res.json().catch(()=>null);
  if(!res.ok||!data||typeof data!=="object"||!("options" in data)||
    !Array.isArray(data.options))
    throw Error("Current geography options are unavailable.");
  return data.options.filter((x:unknown):x is Option=>
    !!x&&typeof x==="object"&&"value" in x&&"label" in x&&
    typeof x.value==="string"&&typeof x.label==="string"&&
    "level" in x&&typeof x.level==="string");
}
export function CenterEditor({value,onChange,disabled=false,identityLocked=false}:{
  value:CenterDraft;onChange:(next:CenterDraft)=>void;
  disabled?:boolean;identityLocked?:boolean
}){
  const [states,setStates]=useState<Option[]>([]);
  const [districts,setDistricts]=useState<Option[]>([]);
  const [blocks,setBlocks]=useState<Option[]>([]);
  const [geoError,setGeoError]=useState("");
  useEffect(()=>{
    let live=true;
    void fetchAreas("STATE").then(x=>{if(live)setStates(x);})
      .catch(e=>{if(live)setGeoError(e instanceof Error?e.message:"Geography unavailable.");});
    return()=>{live=false;};
  },[]);
  useEffect(()=>{
    let live=true;
    setDistricts([]);
    if(!value.stateRef)return;
    void fetchAreas("DISTRICT",value.stateRef).then(x=>{if(live)setDistricts(x);})
      .catch(e=>{if(live)setGeoError(e instanceof Error?e.message:"Districts unavailable.");});
    return()=>{live=false;};
  },[value.stateRef]);
  useEffect(()=>{
    let live=true;
    setBlocks([]);
    if(!value.districtRef)return;
    void fetchAreas("BLOCK",value.districtRef)
      .then(options=>{if(live)setBlocks(options);})
      .catch(e=>{if(live)setGeoError(e instanceof Error?e.message:"Blocks unavailable.");});
    return()=>{live=false;};
  },[value.districtRef]);
  const set=<K extends keyof CenterDraft,>(field:K,v:CenterDraft[K])=>onChange({...value,[field]:v});
  const typeOptions=types.map(([key,label])=>({value:key,label}));
  const stateOptions=[{value:"",label:"Choose a state"},...states.map(x=>({value:x.value,label:x.label}))];
  const districtOptions=[{value:"",label:"Choose a district"},...districts.map(x=>({value:x.value,label:x.label}))];
  const blockOptions=[{value:"",label:"Not specified"},...blocks.map(x=>({value:x.value,label:x.label}))];
  const dayOptions=days.map((d,j)=>({value:String(j),label:d}));
  const serviceHourOptions=[
    {value:"GENERAL",label:"General hours"},
    ...services.slice(0,4).map(([key,label])=>({value:key,label}))
  ];
  return <div className="cg14-center-form">
    {geoError&&<p role="alert" className="notice error" style={{margin:0}}>{geoError}</p>}
    <div className="cg14-form-grid-4">
      <label className="cg14-field">
        <span>Center code *</span>
        <input required value={value.centerCode} disabled={disabled||identityLocked}
          maxLength={24} placeholder="E.g. CENTRAL-CLINIC"
          onChange={e=>set("centerCode",e.target.value.toUpperCase())}/>
      </label>
      <label className="cg14-field">
        <span>Center name *</span>
        <input required value={value.displayName} disabled={disabled} maxLength={160}
          placeholder="E.g. CareGanga Health Clinic"
          onChange={e=>set("displayName",e.target.value)}/>
      </label>
      <div className="cg14-field">
        <span>Facility type *</span>
        <HealthSelect size="sm" ariaLabel="Facility type"
          value={value.centerType} disabled={disabled||identityLocked}
          options={typeOptions}
          onChange={v=>set("centerType",v)}/>
      </div>
      <label className="cg14-field">
        <span>Address *</span>
        <input required value={value.addressLine} disabled={disabled} maxLength={500}
          placeholder="Street, area, landmark"
          onChange={e=>set("addressLine",e.target.value)}/>
      </label>
      <div className="cg14-field">
        <span>State *</span>
        <HealthSelect size="sm" ariaLabel="State"
          value={value.stateRef} disabled={disabled||identityLocked}
          options={stateOptions}
          onChange={v=>onChange({...value,stateRef:v,districtRef:"",blockRef:null})}/>
      </div>
      <div className="cg14-field">
        <span>District *</span>
        <HealthSelect size="sm" ariaLabel="District"
          value={value.districtRef} disabled={disabled||identityLocked||!value.stateRef}
          options={districtOptions}
          onChange={v=>onChange({...value,districtRef:v,blockRef:null})}/>
      </div>
      <div className="cg14-field">
        <span>Block (optional)</span>
        <HealthSelect size="sm" ariaLabel="Block (optional)"
          value={value.blockRef??""} disabled={disabled||identityLocked||!value.districtRef}
          options={blockOptions}
          onChange={v=>set("blockRef",v||null)}/>
      </div>
      <label className="cg14-field">
        <span>PIN code *</span>
        <input required inputMode="numeric" pattern="[1-9][0-9]{5}" maxLength={6}
          placeholder="6-digit PIN"
          value={value.pinCode} disabled={disabled}
          onChange={e=>set("pinCode",e.target.value)}/>
      </label>
      <label className="cg14-field">
        <span>Time zone *</span>
        <input required value={value.timeZone} disabled={disabled} maxLength={64}
          onChange={e=>set("timeZone",e.target.value)}/>
      </label>
      <label className="cg14-field">
        <span>Public contact (optional)</span>
        <input type="tel" value={value.publicPhone??""} disabled={disabled}
          placeholder="10-digit phone"
          maxLength={16} onChange={e=>set("publicPhone",e.target.value||null)}/>
      </label>
      <label className="cg14-field">
        <span>Latitude (optional)</span>
        <input type="number" step="0.000001" min="-90" max="90" disabled={disabled}
          placeholder="e.g. 25.3176"
          value={value.latitude??""}
          onChange={e=>set("latitude",e.target.value===""?null:Number(e.target.value))}/>
      </label>
      <label className="cg14-field">
        <span>Longitude (optional)</span>
        <input type="number" step="0.000001" min="-180" max="180" disabled={disabled}
          placeholder="e.g. 82.9739"
          value={value.longitude??""}
          onChange={e=>set("longitude",e.target.value===""?null:Number(e.target.value))}/>
      </label>
      {value.capabilities.includes("DIAGNOSTICS")&&
       <label className="cg14-field" style={{gridColumn:"1 / -1"}}>
        <span>Diagnostic licence valid through</span>
        <input type="date" value={value.diagnosticLicenseValidThrough??""}
         disabled={disabled} onChange={e=>set("diagnosticLicenseValidThrough",
          e.target.value||null)}/>
        <small style={{fontSize:".73rem",color:"#4B5563"}}>Use the actual date on the diagnostic licence.
         It must be supported by the uploaded licence and independently
         verified before laboratory prices can be published.</small>
       </label>}
    </div>

    <div className="cg14-subbox">
      <div className="cg14-subbox-head">
        <span><Stethoscope size={14} aria-hidden="true"/> Services offered (tap to select)</span>
      </div>
      <div className="cg14-service-pills" role="group" aria-label="Services offered">
        {services.map(([key,label])=>{
          const active=value.capabilities.includes(key);
          return <label key={key} className={`cg14-service-pill${active?" is-active":""}`}>
            <input type="checkbox" checked={active} disabled={disabled}
              onChange={e=>set("capabilities",
                e.target.checked?[...value.capabilities,key]:value.capabilities.filter(x=>x!==key))}/>
            {active&&<Check size={13} aria-hidden="true"/>}
            <span>{label}</span>
          </label>;
        })}
      </div>
    </div>

    <div className="cg14-subbox">
      <div className="cg14-subbox-head">
        <span><Clock size={14} aria-hidden="true"/> Operating hours</span>
        <button type="button" className="cg14-add-mini" disabled={disabled||value.hours.length>=42}
          onClick={()=>set("hours",[...value.hours,{
            weekday:1,openLocal:"09:00",closeLocal:"17:00",serviceType:"GENERAL"
          }])}><Plus size={13} aria-hidden="true"/> Add operating hours</button>
      </div>
      {value.hours.length===0&&
        <p style={{margin:0,fontSize:".76rem",color:"#6B7280"}}>No operating hours added yet. Click &ldquo;Add operating hours&rdquo; to set center timings.</p>}
      <div style={{display:"grid",gap:"8px"}}>
        {value.hours.map((h,i)=><div key={i} className="cg14-hours-row">
          <div className="cg14-field">
            <span>Day</span>
            <HealthSelect size="sm" ariaLabel="Day"
              value={String(h.weekday)} disabled={disabled}
              options={dayOptions}
              onChange={v=>set("hours",value.hours.map((x,j)=>
                i===j?{...x,weekday:Number(v)}:x))}/>
          </div>
          <label className="cg14-field">
            <span>Opens</span>
            <input type="time" value={h.openLocal} disabled={disabled}
              onChange={e=>set("hours",value.hours.map((x,j)=>
                i===j?{...x,openLocal:e.target.value}:x))}/>
          </label>
          <label className="cg14-field">
            <span>Closes</span>
            <input type="time" value={h.closeLocal} disabled={disabled}
              onChange={e=>set("hours",value.hours.map((x,j)=>
                i===j?{...x,closeLocal:e.target.value}:x))}/>
          </label>
          <div className="cg14-field">
            <span>Service</span>
            <HealthSelect size="sm" ariaLabel="Service"
              value={h.serviceType} disabled={disabled}
              options={serviceHourOptions}
              onChange={v=>set("hours",value.hours.map((x,j)=>
                i===j?{...x,serviceType:v}:x))}/>
          </div>
          <button type="button" className="cg14-del-mini" title="Remove hours" aria-label="Remove hours"
            disabled={disabled} onClick={()=>set("hours",value.hours.filter((_,j)=>j!==i))}>
            <Trash2 size={14} aria-hidden="true"/></button>
        </div>)}
      </div>
    </div>
  </div>;
}
