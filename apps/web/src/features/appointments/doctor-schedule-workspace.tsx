"use client";
import {useCallback,useEffect,useRef,useState} from "react";
import Link from "next/link";
import {ArrowLeft,Building2,Calendar,CalendarCheck2,CalendarDays,CalendarOff,CalendarRange,CheckCircle2,Clock,Copy,Filter,Info,Plus,RefreshCw,RotateCcw,Save,Search,SlidersHorizontal,Stethoscope,Sun,Trash2,Users} from "lucide-react";
import {HealthSelect} from "../health-network/health-select";
type Channel="foundation"|"center";
type ScheduleTab="WEEKLY"|"CALENDAR"|"SLOTS"|"LEAVE"|"HOLIDAY"|"RULES";
type Row={associationRef:string;doctorRef:string;centerRef:string;doctorName:string;
 centerName:string;specialties:string[];status:string;version:number};
type Place={centerRef:string;centerName:string;stateRef:string;stateName:string;
 districtRef:string;districtName:string;blockRef:string|null;blockName:string|null};
type Metrics={totalDoctors:string;activeSchedules:string;mappedCenters:string;
 totalAppointments:string;workingSessionsToday:string;doctorsOnActiveLeave:string};
type Window={weekday:number;startLocal:string;endLocal:string};
type BulkCopyTarget={associationRef:string;centerName:string;doctorRef:string;
 centerRef:string;timeZone:string;version:number;eligible:boolean;reason:string;
 sourceRef:string;sourceVersion:number};
type BulkCopyOutcome={associationRef:string;centerName:string;
 status:"SAVED"|"REJECTED"|"UNCERTAIN";detail:string};
type Except={exceptionRef:string;kind:string;state:string;startAt:string;
 endAt:string;reason:string;version:number};
type Detail={associationRef:string;doctorRef:string;centerRef:string;
 doctorName:string;centerName:string;timeZone:string;
 status:string;version:number;slotMinutes:number;effectiveFrom:string|null;
 effectiveUntil:string|null;windows:Window[];exceptions:Except[]};
const weekdays=[{day:1,label:"Monday"},{day:2,label:"Tuesday"},
 {day:3,label:"Wednesday"},{day:4,label:"Thursday"},
 {day:5,label:"Friday"},{day:6,label:"Saturday"},
 {day:0,label:"Sunday"}];
const clean=(s:string)=>s.replaceAll("_"," ").toLowerCase()
 .replace(/\b\w/g,x=>x.toUpperCase());
function parseError(data:unknown,fallback:string){
 return data&&typeof data==="object"&&"message" in data&&
 typeof data.message==="string"?data.message:fallback;
}
async function api<T>(path:string,method:"GET"|"PUT"|"POST"="GET",body?:unknown){
 let response:Response;
 try{
  response=await fetch("/api/appointments/schedules/"+path,{
   method,cache:"no-store",credentials:"same-origin",
   ...(body?{headers:{"Content-Type":"application/json"},
    body:JSON.stringify(body)}:{})
  });
 }catch{
  throw Object.assign(new Error("The result is uncertain. Refresh the original schedule."),
   {status:503});
 }
 const data:unknown=await response.json().catch(()=>null);
 if(!response.ok)throw Object.assign(new Error(parseError(data,
  "This doctor schedule could not be confirmed.")),{status:response.status});
 return data as T;
}
function pathFor(channel:Channel,centerRef?:string){
 return channel==="foundation"?"admin":"my-centers/"+
  encodeURIComponent(centerRef??"");
}
/** Strictly interpret H07 datetime-local in the actual center's IANA zone,
 * not in the Foundation reviewer's device zone. Reject missing and ambiguous
 * DST hours rather than moving a doctor leave interval silently. */
function centerTime(v:string,zone:string){
 if(!/^\d{4}-\d\d-\d\dT\d\d:\d\d$/.test(v))
  throw Object.assign(new Error("Choose a valid date and time for this center."),{status:400});
 const nominal=Date.parse(v+":00Z");
 if(!Number.isFinite(nominal))
  throw Object.assign(new Error("Choose a valid date and time for this center."),{status:400});
 let formatter:Intl.DateTimeFormat;
 try{formatter=new Intl.DateTimeFormat("en-GB",{
  timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit",
  hour:"2-digit",minute:"2-digit",hourCycle:"h23"
 });}catch{throw Object.assign(new Error("This healthcare center has an unsupported time zone."),{status:400});}
 const local=(millis:number)=>{
  const p=Object.fromEntries(formatter.formatToParts(new Date(millis))
   .map(t=>[t.type,t.value]));
  return p.year+"-"+p.month+"-"+p.day+"T"+p.hour+":"+p.minute;
 };
 const offsets=new Set<number>();
 for(const sample of [-129600000,-86400000,-43200000,0,43200000,86400000,129600000]){
  const moment=nominal+sample;
  const civil=local(moment);
  offsets.add(Date.parse(civil+":00Z")-moment);
 }
 const matches=[...offsets].map(offset=>nominal-offset)
  .filter(ms=>Number.isFinite(ms)&&local(ms)===v);
 if(matches.length!==1)
  throw Object.assign(new Error("That center-local time is missing or ambiguous due to a daylight-saving change. Choose another time."),{status:400});
 return new Date(matches[0]).toISOString();
}
/** Preview saved original doctor/center working sessions, not live booking inventory. */
function sourceCalendarPreview(detail:Detail){
 const today=currentCenterDay(detail.timeZone);
 const origin=Date.parse(today+"T12:00:00Z");
 const civil=(value:string)=>{
  const p=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{
   timeZone:detail.timeZone,year:"numeric",month:"2-digit",day:"2-digit"
  }).formatToParts(new Date(value)).map(x=>[x.type,x.value]));
  return p.year+"-"+p.month+"-"+p.day;
 };
 return Array.from({length:28},(_,i)=>{
  const date=new Date(origin+i*86400000).toISOString().slice(0,10);
  const weekday=new Date(date+"T12:00:00Z").getUTCDay();
  const effective=(!detail.effectiveFrom||date>=detail.effectiveFrom)&&
   (!detail.effectiveUntil||date<detail.effectiveUntil);
  return {date,windows:effective?
   detail.windows.filter(w=>w.weekday===weekday):[],
   exceptions:detail.exceptions.filter(e=>
    ["ACTIVE","APPROVED"].includes(e.state)&&civil(e.startAt)<=date&&
    civil(e.endAt)>=date)};
 });
}
function currentCenterDay(zone:string):string{
 const fields=Object.fromEntries(new Intl.DateTimeFormat("en-GB",{
  timeZone:zone,year:"numeric",month:"2-digit",day:"2-digit"
 }).formatToParts(new Date()).map(x=>[x.type,x.value]));
 return fields.year+"-"+fields.month+"-"+fields.day;
}
export function DoctorScheduleWorkspace({channel,centerRef,canManage=true}:{
 channel:Channel;centerRef?:string;canManage?:boolean
}){
 const base=pathFor(channel,centerRef);
 const [roster,setRoster]=useState<Row[]>([]);
 const [placeChoices,setPlaceChoices]=useState<Place[]>([]);
 const [placesComplete,setPlacesComplete]=useState(true);
 const [stateRef,setStateRef]=useState("");
 const [districtRef,setDistrictRef]=useState("");
 const [blockRef,setBlockRef]=useState("");
 const [chosenCenter,setChosenCenter]=useState("");
 const [statusFilter,setStatusFilter]=useState("");
 const [specialtyFilter,setSpecialtyFilter]=useState("");
 const [metrics,setMetrics]=useState<Metrics|null>(null);
 const [selected,setSelected]=useState<Detail|null>(null);
 const [tab,setTab]=useState<ScheduleTab>("WEEKLY");
 const [loading,setLoading]=useState(true),[working,setWorking]=useState(false);
 const [detailLoading,setDetailLoading]=useState(false);
 const selectionRef=useRef("");
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [uncertain,setUncertain]=useState(false),[search,setSearch]=useState("");
 const [appliedSearch,setAppliedSearch]=useState("");
 const [windows,setWindows]=useState<Window[]>([]);
 const [slot,setSlot]=useState(""),[from,setFrom]=useState(""),[until,setUntil]=useState("");
 const [kind,setKind]=useState<"LEAVE"|"BLOCK"|"HOLIDAY">("LEAVE");
 const [blockFrom,setBlockFrom]=useState(""),[blockUntil,setBlockUntil]=useState("");
 const [reason,setReason]=useState("");
 const [copyTarget,setCopyTarget]=useState("");
 const [copyReview,setCopyReview]=useState<Row|null>(null);
 const [bulkRefs,setBulkRefs]=useState<string[]>([]);
 const [bulkPreview,setBulkPreview]=useState<BulkCopyTarget[]>([]);
 const [bulkAcknowledged,setBulkAcknowledged]=useState(false);
 const [bulkOutcomes,setBulkOutcomes]=useState<BulkCopyOutcome[]>([]);
 const bulkKeys=useRef<Record<string,string>>({});
 const weekKey=useRef(""),exceptionKey=useRef(""),seq=useRef(0);
 const cancelKeys=useRef<Record<string,string>>({});
 const loadRoster=useCallback(async()=>{
  const n=++seq.current;setLoading(true);
  try{
   const params=new URLSearchParams();
   if(channel==="foundation"){
    if(stateRef)params.set("stateRef",stateRef);
    if(districtRef)params.set("districtRef",districtRef);
    if(blockRef)params.set("blockRef",blockRef);
    if(chosenCenter)params.set("centerRef",chosenCenter);
    if(appliedSearch)params.set("search",appliedSearch);
    if(statusFilter)params.set("status",statusFilter);
    if(specialtyFilter.trim())params.set("specialty",specialtyFilter.trim());
   }
   const url=base+(params.size?"?"+params.toString():"");
   const response=await api<{doctors:Row[];metrics:Metrics;
    geographyComplete?:boolean;centerChoices?:Place[]}>(url);
   if(n!==seq.current)return;
   setRoster(response.doctors);setMetrics(response.metrics??null);
   setPlaceChoices(response.centerChoices??[]);
   setPlacesComplete(response.geographyComplete!==false);
   setLoading(false);setError("");
  }catch(e){if(n===seq.current){
   setRoster([]);setMetrics(null);setLoading(false);setError(e instanceof Error?e.message:
    "The approved doctor list is currently unavailable.");
  }}
 },[base,channel,stateRef,districtRef,blockRef,chosenCenter,appliedSearch,statusFilter,specialtyFilter]);
 useEffect(()=>{
  selectionRef.current="";setDetailLoading(false);setSelected(null);setTab("WEEKLY");setRoster([]);setMetrics(null);setWindows([]);
  setCopyTarget("");
  setCopyReview(null);setBulkRefs([]);setBulkPreview([]);
  setBulkAcknowledged(false);setBulkOutcomes([]);bulkKeys.current={};
  weekKey.current="";
  exceptionKey.current="";setLoading(true);
  void loadRoster();return()=>{seq.current++;};
 },[loadRoster]);
 const select=useCallback(async(ref:string)=>{
  const n=++seq.current;selectionRef.current=ref;setDetailLoading(true);setSelected(null);setError("");setNotice("");
  try{
   const detail=await api<Detail>(base+"/"+encodeURIComponent(ref));
   if(n!==seq.current)return;
   if(!detail||detail.associationRef!==ref||!Array.isArray(detail.windows))throw Error("The selected doctor and center schedule could not be verified.");
   setSelected(detail);setTab("WEEKLY");setWindows(detail.windows);
   setSlot(detail.slotMinutes>0?String(detail.slotMinutes):"");
   setCopyTarget("");setCopyReview(null);setBulkRefs([]);setBulkPreview([]);
   setBulkAcknowledged(false);setBulkOutcomes([]);bulkKeys.current={};
   setFrom(detail.effectiveFrom??"");setUntil(detail.effectiveUntil??"");
   weekKey.current="";exceptionKey.current="";setUncertain(false);
  }catch(e){if(n===seq.current){setSelected(null);setError(e instanceof Error?e.message:"This doctor's verified schedule is unavailable.");}}
  finally{if(n===seq.current)setDetailLoading(false);}
 },[base]);
 async function refresh(){
  const ref=selected?.associationRef||selectionRef.current;
  setError("");await loadRoster();
  if(ref)await select(ref);
 }
 function changeDay(day:number,field:"startLocal"|"endLocal",index:number,value:string){
  setWindows(old=>old.map((w,i)=>w.weekday===day&&
   old.filter(k=>k.weekday===day).indexOf(w)===index?{...w,[field]:value}:w));
  weekKey.current="";
 }
 function add(day:number){
  setWindows(old=>[...old,{weekday:day,startLocal:"",endLocal:""}]);
  weekKey.current="";
 }
 function drop(day:number,index:number){
  let found=-1;
  setWindows(old=>old.filter(w=>{
   if(w.weekday!==day)return true;
   found++;
   return found!==index;
  }));
  weekKey.current="";
 }
 function reviewCopy(){
  if(channel!=="foundation"||!canManage||!selected||working||uncertain||
   selected.version<1||selected.windows.length===0)return;
  const target=roster.find(r=>r.associationRef===copyTarget&&
   r.associationRef!==selected.associationRef&&r.doctorRef===selected.doctorRef);
  if(!target){setError("Choose another approved center for this same doctor.");return;}
  setError("");setCopyReview(target);
 }
 async function prepareCopy(){
  if(!copyReview||!selected||channel!=="foundation"||!canManage||
   working||uncertain||copyReview.doctorRef!==selected.doctorRef)return;
  const source=selected,sourceWindows=source.windows.map(w=>({...w}));
  const targetRef=copyReview.associationRef;
  const n=++seq.current;setWorking(true);setError("");setNotice("");
  try{
   const destination=await api<Detail>(base+"/"+encodeURIComponent(targetRef));
   if(n!==seq.current)return;
   if(destination.doctorRef!==source.doctorRef||
      destination.associationRef===source.associationRef||
      destination.centerRef===source.centerRef)
    throw Error("The selected doctor-center association is no longer eligible.");
   if(destination.timeZone!==source.timeZone)
    throw Error("Centers have different time zones. Configure the target schedule directly to avoid shifting consultation times.");
   selectionRef.current=destination.associationRef;setSelected(destination);setTab("WEEKLY");setWindows(sourceWindows);
   setSlot(String(source.slotMinutes));
   const today=currentCenterDay(source.timeZone);
   if(source.effectiveUntil&&source.effectiveUntil<=today)
    throw Object.assign(new Error(
     "The original doctor schedule has ended. Update the source schedule before copying it."),
     {status:409});
   setFrom(source.effectiveFrom&&source.effectiveFrom>=today?
    source.effectiveFrom:today);
   setUntil(source.effectiveUntil??"");
   weekKey.current="";setCopyReview(null);setCopyTarget("");
   setNotice("The original working hours are copied into an UNSAVED draft for "+
    destination.centerName+". Review center-specific hours and doctor overlap, "+
    "adjust sessions if needed, then choose Save verified working hours. "+
    "Overlapping in-person center times are alternative locations: only one "+
    "real doctor appointment can be held at a time across ALL centers. "+
    "Other centers and old confirmed bookings have not changed.");
  }catch(e){
   if(n===seq.current)setError(e instanceof Error?e.message:
    "The destination's currently verified schedule could not be checked.");
  }finally{if(n===seq.current)setWorking(false);}
 }
 function toggleBulk(ref:string,checked:boolean){
  setBulkPreview([]);setBulkAcknowledged(false);setBulkOutcomes([]);
  bulkKeys.current={};
  setBulkRefs(old=>checked?[...old.filter(x=>x!==ref),ref].slice(0,8):
   old.filter(x=>x!==ref));
 }
 async function previewBulk(){
  if(channel!=="foundation"||!canManage||!selected||
    selected.version<1||!selected.windows.length||!bulkRefs.length||
    working||uncertain)return;
  const n=++seq.current,source=selected;
  setWorking(true);setError("");setNotice("");
  setBulkPreview([]);setBulkOutcomes([]);setBulkAcknowledged(false);
  bulkKeys.current={};
  const results:BulkCopyTarget[]=[];
  try{
   for(const ref of bulkRefs.slice(0,8)){
    const row=roster.find(x=>x.associationRef===ref);
    if(!row||row.doctorRef!==source.doctorRef||
     ref===source.associationRef||row.centerRef===source.centerRef)continue;
    try{
     const dest=await api<Detail>(base+"/"+encodeURIComponent(ref));
     if(n!==seq.current)return;
     const eligible=dest.doctorRef===source.doctorRef&&
      dest.associationRef!==source.associationRef&&
      dest.centerRef!==source.centerRef&&dest.timeZone===source.timeZone;
     results.push({associationRef:ref,centerName:dest.centerName,
      doctorRef:dest.doctorRef,centerRef:dest.centerRef,timeZone:dest.timeZone,
      version:dest.version,eligible,
      reason:eligible?"Source identity and timezone match. Same-time in-person centers are alternative choices, not simultaneous visits. Final hours, active reservations and revisions are checked by target Save.":
       "Different doctor, same original center or incompatible time zone.",
      sourceRef:source.associationRef,sourceVersion:source.version});
    }catch(e){
     results.push({associationRef:ref,centerName:row.centerName,
      doctorRef:row.doctorRef,centerRef:row.centerRef,timeZone:"",
      version:-1,eligible:false,
      reason:e instanceof Error?e.message:"Current target eligibility is unavailable.",
      sourceRef:source.associationRef,sourceVersion:source.version});
    }
   }
   if(n!==seq.current)return;
   setBulkPreview(results);
   if(!results.some(x=>x.eligible))
    setError("No matching target can be prepared. Review the current doctor and center source.");
  }finally{if(n===seq.current)setWorking(false);}
 }
 async function applyBulk(){
  if(channel!=="foundation"||!canManage||!selected||working||uncertain||
    !bulkAcknowledged||bulkOutcomes.length||
    !bulkPreview.some(x=>x.eligible)||
    bulkPreview.some(x=>x.sourceRef!==selected.associationRef||
     x.sourceVersion!==selected.version))return;
  const source=selected;
  const eligible=bulkPreview.filter(x=>x.eligible).slice(0,8);
  const outcomes:BulkCopyOutcome[]=[];
  setWorking(true);setError("");setNotice("");
  try{
   const today=currentCenterDay(source.timeZone);
   const effectiveFrom=source.effectiveFrom&&source.effectiveFrom>=today?
    source.effectiveFrom:today;
   if(source.effectiveUntil&&source.effectiveUntil<=effectiveFrom){
    setError("The original source schedule has ended. Update and save the original doctor schedule before copying it to other centers.");
    return;
   }
   const effectiveUntil=source.effectiveUntil??null;
   // Every target is read again, then guarded by its own original PUT/CAS.
   // This is an explicit sequence of independent saves, not one transaction.
   for(const target of eligible){
    const requestKey=bulkKeys.current[target.associationRef]??
     crypto.randomUUID();
    bulkKeys.current[target.associationRef]=requestKey;
    try{
     const dest=await api<Detail>(base+"/"+encodeURIComponent(target.associationRef));
     if(dest.associationRef!==target.associationRef||
      dest.doctorRef!==source.doctorRef||
      dest.centerRef===source.centerRef||
      dest.timeZone!==source.timeZone||dest.version!==target.version)
      throw Object.assign(new Error(
       "Doctor, center, timezone or target revision changed. Review again."),{status:409});
     const saved=await api<{message:string}>(
      base+"/"+encodeURIComponent(dest.associationRef),"PUT",{
       requestKey,expectedVersion:dest.version,slotMinutes:source.slotMinutes,
       consultationMode:"IN_PERSON",effectiveFrom,effectiveUntil,
       windows:source.windows.map(w=>({...w}))
      });
     delete bulkKeys.current[target.associationRef];
     outcomes.push({associationRef:target.associationRef,
      centerName:target.centerName,status:"SAVED",
      detail:saved.message??"The original target Save confirmed this center."});
    }catch(e){
     const status=e&&typeof e==="object"&&"status" in e?e.status:null;
     const isRejected=typeof status==="number"&&status>=400&&status<500;
     outcomes.push({associationRef:target.associationRef,
      centerName:target.centerName,status:isRejected?"REJECTED":"UNCERTAIN",
      detail:e instanceof Error?e.message:"The target result is uncertain."});
     if(!isRejected){
      setUncertain(true);
      setError("The last center result may have been saved. Stop and verify each original target before retrying.");
      break;
     }
     delete bulkKeys.current[target.associationRef];
    }
    setBulkOutcomes([...outcomes]);
   }
   setBulkOutcomes([...outcomes]);
   if(outcomes.every(x=>x.status==="SAVED"))
    setNotice("Each selected target was independently saved with the original source validation. Check center schedules before booking.");
   else if(!outcomes.some(x=>x.status==="UNCERTAIN"))
    setNotice("Some centers were rejected without being changed. Review the individual results below.");
  }catch(e){
   setUncertain(true);
   setError(e instanceof Error?e.message:
    "Bulk copy stopped; confirm original schedules before any retry.");
  }finally{setWorking(false);}
 }
 async function saveWeek(){
  if(!selected||!canManage||working||uncertain||windows.length===0||
   windows.some(w=>!w.startLocal||!w.endLocal)||!from||!slot)return;
  if(!weekKey.current)weekKey.current=crypto.randomUUID();
  setWorking(true);setError("");setNotice("");
  try{
   const payload={requestKey:weekKey.current,expectedVersion:selected.version,
    slotMinutes:Number(slot),consultationMode:"IN_PERSON",
    effectiveFrom:from,effectiveUntil:until||null,windows};
   const r=await api<{message:string}>(base+"/"+
    encodeURIComponent(selected.associationRef),"PUT",payload);
   weekKey.current="";await refresh();setNotice(r.message);
  }catch(e){
   setError(e instanceof Error?e.message:"Saving result uncertain.");
   if(!(e&&typeof e==="object"&&"status" in e&&
    typeof e.status==="number"&&e.status<500))setUncertain(true);
  }finally{setWorking(false);}
 }
 async function saveException(){
  if(!selected||selected.version<1||working||uncertain||!canManage||
   !blockFrom||!blockUntil||reason.trim().length<3)return;
  if(!exceptionKey.current)exceptionKey.current=crypto.randomUUID();
  setWorking(true);setError("");setNotice("");
  try{
   const r=await api<{message:string}>(base+"/"+
    encodeURIComponent(selected.associationRef)+"/exceptions","POST",{
     requestKey:exceptionKey.current,expectedVersion:selected.version,
     kind,startAt:centerTime(blockFrom,selected.timeZone),
     endAt:centerTime(blockUntil,selected.timeZone),reason
    });
   exceptionKey.current="";await refresh();
   setReason("");setBlockFrom("");setBlockUntil("");setNotice(r.message);
  }catch(e){
   setError(e instanceof Error?e.message:"The exception could not be confirmed.");
   if(!(e&&typeof e==="object"&&"status" in e&&
    typeof e.status==="number"&&e.status<500))setUncertain(true);
  }finally{setWorking(false);}
 }
 async function cancel(e:Except){
  if(!selected||busyOrUncertain()||!canManage||
    e.kind==="LEAVE"||e.state!=="ACTIVE")return;
  if(!cancelKeys.current[e.exceptionRef])
    cancelKeys.current[e.exceptionRef]=crypto.randomUUID();
  setWorking(true);setError("");setNotice("");
  try{
   const r=await api<{message:string}>(base+"/"+
    encodeURIComponent(selected.associationRef)+"/exceptions/"+
    encodeURIComponent(e.exceptionRef)+"/cancel","POST",{
     requestKey:cancelKeys.current[e.exceptionRef],expectedVersion:e.version
    });
   delete cancelKeys.current[e.exceptionRef];await refresh();setNotice(r.message);
  }catch(err){
   setError(err instanceof Error?err.message:"The blocked time could not be cancelled.");
   if(!(err&&typeof err==="object"&&"status" in err&&
    typeof err.status==="number"&&err.status<500))setUncertain(true);
  }finally{setWorking(false);}
 }
 function busyOrUncertain(){return working||uncertain;}
 const summary=[
  {label:"Total Doctors",value:metrics?.totalDoctors??"Loading…"},
  {label:"Active Schedule",value:metrics?.activeSchedules??"Loading…"},
  {label:"Today's Working Sessions",value:metrics?.workingSessionsToday??"Loading…"},
  {label:"Total Appointments",value:metrics?.totalAppointments??"Loading…"},
  {label:"Clinics Mapped",value:metrics?.mappedCenters??"Loading…"},
  {label:"On Leave",value:metrics?.doctorsOnActiveLeave??"Loading…"}
 ];
 const matchingPlaces=placeChoices.filter(p=>
  (!stateRef||p.stateRef===stateRef)&&
  (!districtRef||p.districtRef===districtRef)&&
  (!blockRef||p.blockRef===blockRef));
 const stateOptions=Array.from(new Map(placeChoices.map(p=>[
  p.stateRef,{ref:p.stateRef,name:p.stateName}
 ])).values());
 const districtOptions=Array.from(new Map(placeChoices.filter(p=>
  !stateRef||p.stateRef===stateRef).map(p=>[
   p.districtRef,{ref:p.districtRef,name:p.districtName}
 ])).values());
 const blockOptions=Array.from(new Map(placeChoices.filter(p=>
  (!stateRef||p.stateRef===stateRef)&&
  (!districtRef||p.districtRef===districtRef)&&p.blockRef).map(p=>[
   p.blockRef!,{ref:p.blockRef!,name:p.blockName??"Unnamed block"}
 ])).values());
 // The API searches all real approved associations BEFORE applying its
 // bounded 100-row limit. Never silently search only the first Web page.
 const result=roster;
 const tabs:ReadonlyArray<{id:ScheduleTab;label:string}>=[
  {id:"WEEKLY",label:"Weekly Schedule"},
  {id:"CALENDAR",label:"Availability Calendar"},
  {id:"SLOTS",label:"Time Slot Settings"},
  {id:"LEAVE",label:"Leave or Block Time"},
  {id:"HOLIDAY",label:"Holiday"},
  {id:"RULES",label:"Appointment Rule"}
 ];
 function changeTab(next:ScheduleTab){
  setTab(next);setError("");setNotice("");
  if(next==="HOLIDAY"){setKind("HOLIDAY");exceptionKey.current="";}
  else if(next==="LEAVE"&&kind==="HOLIDAY"){
   setKind("LEAVE");exceptionKey.current="";
  }
 }
 const kpiMeta=[
  {icon:Users,tone:"emerald"},
  {icon:CalendarCheck2,tone:"blue"},
  {icon:Clock,tone:"purple"},
  {icon:CalendarDays,tone:"indigo"},
  {icon:Building2,tone:"amber"},
  {icon:CalendarOff,tone:"red"}
 ] as const;
 const tabIcons:Record<ScheduleTab,typeof CalendarDays>={
  WEEKLY:CalendarDays,
  CALENDAR:CalendarRange,
  SLOTS:Clock,
  LEAVE:CalendarOff,
  HOLIDAY:Sun,
  RULES:SlidersHorizontal
 };
 const durationOptions=[5,10,15,20,30,40,45,60,90,120,180].map(n=>({value:String(n),label:n+" minutes"}));
 return <section className="role-workspace cg-health-workspace" aria-label="Doctor schedules and availability">
  <style>{`
   @keyframes cg15-shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
   .cg15-h07-skel{display:block;border-radius:6px;background:linear-gradient(90deg,#E5E7EB 25%,#F3F4F6 50%,#E5E7EB 75%);background-size:200% 100%;animation:cg15-shimmer 1.35s infinite linear}
   .cg15-h07-kpis{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;margin-bottom:10px}
   .cg15-h07-kpi{min-width:0;overflow:hidden;border-radius:10px !important;padding:9px 10px !important;border:1px solid #E2E8F0 !important;display:flex;align-items:center;gap:7px;box-shadow:0 1px 3px rgba(10,59,44,.04)}
   .cg15-h07-kpi--emerald{background:linear-gradient(135deg,#F0FDF4 0%,#DCFCE7 100%) !important;border-color:#BBF7D0 !important;color:#16A34A}
   .cg15-h07-kpi--blue{background:linear-gradient(135deg,#EFF6FF 0%,#DBEAFE 100%) !important;border-color:#BFDBFE !important;color:#2563EB}
   .cg15-h07-kpi--purple{background:linear-gradient(135deg,#F5F3FF 0%,#EDE9FE 100%) !important;border-color:#DDD6FE !important;color:#7C3AED}
   .cg15-h07-kpi--indigo{background:linear-gradient(135deg,#EEF2FF 0%,#E0E7FF 100%) !important;border-color:#C7D2FE !important;color:#4F46E5}
   .cg15-h07-kpi--amber{background:linear-gradient(135deg,#FFFBEB 0%,#FEF3C7 100%) !important;border-color:#FDE68A !important;color:#D97706}
   .cg15-h07-kpi--red{background:linear-gradient(135deg,#FEF2F2 0%,#FEE2E2 100%) !important;border-color:#FECACA !important;color:#DC2626}
   .cg15-h07-kpi-icon{width:26px;height:26px;border-radius:7px;display:grid;place-items:center;flex-shrink:0}
   .cg15-h07-kpi-body{min-width:0;flex:1}
   .cg15-h07-kpi p{font-size:clamp(.63rem,.76vw,.73rem);font-weight:600;margin:0;color:#4B5563;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
   .cg15-h07-kpi strong{display:block;color:#111827;font-size:1.18rem;line-height:1.2;font-variant-numeric:tabular-nums;margin-top:2px}
   .cg15-h07-info-strip{display:flex;align-items:flex-start;gap:8px;background:#F0FDF4;border:1px solid #BBF7D0;border-radius:9px;padding:7px 12px;font-size:.76rem;color:#14532D;margin:0;line-height:1.35}
   .cg15-h07-filter-card{background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;padding:12px 14px;box-shadow:0 1px 4px rgba(10,59,44,.04);display:grid;gap:10px}
   .cg15-h07-filter-grid{display:grid;grid-template-columns:repeat(6,minmax(0,1fr));gap:8px;align-items:end}
   .cg15-h07-field{display:grid;gap:4px;min-width:0}
   .cg15-h07-field-label{font-size:.73rem;font-weight:600;color:#374151}
   .cg15-h07-field input[type="search"],
   .cg15-h07-field input[type="date"],
   .cg15-h07-field input[type="datetime-local"],
   .cg15-h07-field textarea{min-height:2.05rem;padding:.3rem .6rem;font-size:.8rem;border:1px solid #D1D5DB;border-radius:.5rem;background:#FFFFFF;color:#111827;width:100%;min-width:0;box-sizing:border-box}
   .cg15-h07-search-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px;padding-top:8px;border-top:1px solid #F1F5F9}
   .cg15-h07-search-input{flex:1 1 220px;min-width:0;min-height:2.05rem;padding:.3rem .7rem;font-size:.82rem;border:1px solid #D1D5DB;border-radius:.5rem;background:#FFFFFF;box-sizing:border-box}
   .cg15-h07-body{display:grid;grid-template-columns:minmax(250px,285px) minmax(0,1fr);gap:14px;align-items:start}
   .cg15-h07-panel{background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;overflow:hidden;box-shadow:0 1px 4px rgba(10,59,44,.05);min-width:0}
   .cg15-h07-panel-head{background:linear-gradient(90deg,#0D5C2E 0%,#0A4623 100%);color:#FFFFFF;padding:9px 14px;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap}
   .cg15-h07-panel-head h2,.cg15-h07-panel-head h3{margin:0;color:#FFFFFF;font-size:.88rem;font-weight:700;display:flex;align-items:center;gap:7px}
   .cg15-h07-pill-count{background:rgba(255,255,255,.18);color:#FFFFFF;font-size:.72rem;font-weight:700;padding:2px 8px;border-radius:999px}
   .cg15-h07-roster-list{display:grid;gap:7px;padding:10px;max-height:540px;overflow-y:auto}
   .cg15-h07-roster-btn{text-align:left;white-space:normal;background:#FFFFFF;border:1px solid #E2E8F0;border-radius:10px;padding:9px 11px;display:grid;gap:3px;cursor:pointer;transition:border-color .15s,background .15s;width:100%;min-width:0}
   .cg15-h07-roster-btn:hover:not(:disabled){border-color:#86EFAC;background:#F0FDF4}
   .cg15-h07-roster-btn[aria-pressed="true"]{background:#DCFCE7 !important;color:#0B3D24 !important;border-color:#0F6E38 !important;box-shadow:inset 3px 0 0 #0F6E38 !important}
   .cg15-h07-roster-meta{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:.73rem;color:#4B5563}
   .cg15-h07-badge{display:inline-flex;align-items:center;gap:4px;border-radius:999px;padding:2px 8px;font-size:.7rem;font-weight:700;color:#FFFFFF;background:#16A34A;flex-shrink:0}
   .cg15-h07-badge--warn{background:#D97706}
   .cg15-h07-badge--muted{background:#6B7280}
   .cg15-h07-badge--danger{background:#DC2626}
   .cg15-h07-doc-banner{background:#FFFFFF;border:1px solid #E2E8F0;border-radius:12px;padding:12px 15px;box-shadow:0 1px 4px rgba(10,59,44,.04);display:grid;gap:10px;min-width:0}
   .cg15-h07-doc-top{display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:10px}
   .cg15-h07-doc-id{display:flex;align-items:center;gap:10px;min-width:0;flex:1 1 240px}
   .cg15-h07-doc-avatar{width:40px;height:40px;border-radius:10px;background:#DCFCE7;color:#0F6E38;display:grid;place-items:center;flex-shrink:0;border:1px solid #BBF7D0}
   .cg15-h07-doc-top h2{margin:0;font-size:1.05rem;font-weight:700;color:#111827;overflow-wrap:anywhere}
   .cg15-h07-doc-sub{margin:2px 0 0;font-size:.78rem;color:#0F6E38;font-weight:600;display:flex;flex-wrap:wrap;align-items:center;gap:6px}
   .cg15-h07-doc-chips{display:flex;flex-wrap:wrap;align-items:center;gap:6px}
   .cg15-h07-chip{background:#F8FAFC;border:1px solid #E2E8F0;border-radius:999px;padding:3px 9px;font-size:.73rem;font-weight:600;color:#374151}
   .cg15-h07-tabs{display:flex;flex-wrap:wrap;gap:6px;padding-top:4px}
   .cg15-h07-tabs [role=tab]{display:inline-flex;align-items:center;gap:6px;min-height:34px;padding:.38rem .78rem;border:1px solid #E2E8F0 !important;border-radius:9px !important;color:#1F2937 !important;background:#FFFFFF !important;font-weight:600;font-size:.79rem;cursor:pointer;white-space:nowrap}
   .cg15-h07-tabs [role=tab]:hover:not(:disabled){border-color:#86EFAC !important;background:#F0FDF4 !important}
   .cg15-h07-tabs [role=tab]:focus-visible{outline:2px solid #0F6E38 !important;outline-offset:2px !important}
   .cg15-h07-tabs [role=tab][aria-selected=true]{background:linear-gradient(90deg,#15803D 0%,#0B4F28 100%) !important;color:#FFFFFF !important;border-color:#0D5C2E !important;font-weight:700;box-shadow:0 2px 6px rgba(11,79,40,.18)}
   .cg15-h07-rules-bar{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px;padding:12px 14px;background:#F8FAFC;border-bottom:1px solid #E2E8F0}
   .cg15-h07-week-table{width:100%;border-collapse:collapse;font-size:.81rem}
   .cg15-h07-week-table th{background:#F8FAFC;color:#374151;font-weight:700;font-size:.74rem;text-transform:uppercase;letter-spacing:.03em;padding:7px 10px;border-bottom:1px solid #E2E8F0;text-align:left}
   .cg15-h07-week-table td{padding:7px 10px;border-bottom:1px solid #F1F5F9;vertical-align:middle}
   .cg15-h07-day-cell{display:flex;align-items:center;gap:8px;white-space:nowrap;font-weight:600;color:#111827}
   .cg15-h07-sessions-row{display:flex;flex-wrap:wrap;gap:6px;align-items:center}
   .cg15-h07-session-pill{display:inline-flex;align-items:center;flex-wrap:wrap;gap:5px;background:#F0FDF4;border:1px solid #BBF7D0;border-radius:8px;padding:3px 7px;max-width:100%}
   .cg15-h07-session-pill input[type="time"]{border:1px solid #D1D5DB;border-radius:6px;padding:2px 5px;font-size:.77rem;background:#FFFFFF;color:#111827;min-height:28px;font-variant-numeric:tabular-nums}
   .cg15-h07-icon-btn{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:6px;border:1px solid #FECACA;background:#FEF2F2;color:#DC2626;cursor:pointer;flex-shrink:0}
   .cg15-h07-icon-btn:hover:not(:disabled){background:#FEE2E2}
   .cg15-h07-add-btn{display:inline-flex;align-items:center;gap:4px;padding:4px 9px;border-radius:7px;border:1px solid #BBF7D0;background:#F0FDF4;color:#0F6E38;font-size:.75rem;font-weight:700;cursor:pointer;white-space:nowrap}
   .cg15-h07-add-btn:hover:not(:disabled){background:#DCFCE7}
   .cg15-h07-save-bar{position:sticky;bottom:0;background:#FFFFFF;z-index:2;border-top:1px solid #E2E8F0;padding:10px 14px;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:8px;box-shadow:0 -4px 12px rgba(10,31,68,.05)}
   .cg15-h07-cal-grid{display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:6px;padding:12px}
   .cg15-h07-cal-cell{border:1px solid #E2E8F0;border-radius:9px;padding:7px 8px;background:#FFFFFF;display:grid;gap:4px;align-content:start;min-height:76px;min-width:0}
   .cg15-h07-cal-cell--active{background:#F0FDF4;border-color:#BBF7D0}
   .cg15-h07-cal-cell--off{background:#F8FAFC}
   .cg15-h07-cal-date{font-size:.73rem;font-weight:700;color:#111827}
   .cg15-h07-cal-time{font-size:.7rem;font-weight:600;color:#0F6E38;background:#DCFCE7;border-radius:5px;padding:2px 5px;font-variant-numeric:tabular-nums;overflow-wrap:anywhere}
   .cg15-h07-cal-exc{font-size:.69rem;font-weight:700;color:#991B1B;background:#FEE2E2;border-radius:5px;padding:2px 5px}
   .cg15-h07-split{display:grid;grid-template-columns:minmax(0,1.15fr) minmax(0,.85fr);gap:12px;align-items:start}
   .cg15-h07-details{border:1px solid #E2E8F0;border-radius:10px;background:#FFFFFF;padding:8px 12px}
   .cg15-h07-details summary{cursor:pointer;font-size:.82rem;font-weight:700;color:#0B3D24;display:flex;align-items:center;gap:6px}
   .cg-health-workspace button.primary{background:#0F6E38 !important;border-color:#0F6E38 !important;color:#FFFFFF !important;border-radius:8px;padding:6px 14px;font-size:.8rem;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:6px}
   .cg-health-workspace button.primary:hover:not(:disabled){background:#0B532A !important;border-color:#0B532A !important}
   .cg-hbtn-sm{min-height:2.05rem;padding:.3rem .75rem;border-radius:.5rem;border:1px solid #D1D5DB;background:#FFFFFF;color:#1F2937;font-size:.79rem;font-weight:600;display:inline-flex;align-items:center;justify-content:center;gap:5px;cursor:pointer}
   .cg-hbtn-sm:hover:not(:disabled){background:#F8FAFC;border-color:#9CA3AF}
   @media(max-width:1180px){.cg15-h07-filter-grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
   @media(max-width:1023px){.cg15-h07-kpis{grid-template-columns:repeat(3,minmax(0,1fr))}.cg15-h07-kpi p{font-size:.73rem}}
   @media(max-width:960px){.cg15-h07-body,.cg15-h07-split{grid-template-columns:minmax(0,1fr)}.cg15-h07-roster-list{max-height:250px}.cg15-h07-cal-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
   @media(max-width:640px){.cg15-h07-kpis{grid-template-columns:repeat(2,minmax(0,1fr))}.cg15-h07-filter-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.cg15-h07-rules-bar{grid-template-columns:minmax(0,1fr)}.cg15-h07-cal-grid{grid-template-columns:repeat(2,minmax(0,1fr))}.cg15-h07-tabs [role=tab]{flex:1 1 calc(50% - 6px);justify-content:center;font-size:.76rem}.cg15-h07-save-bar{flex-direction:column;align-items:stretch}.cg15-h07-save-bar>div{display:grid;grid-template-columns:1fr 1fr;gap:8px}}
   @media(max-width:440px){.cg15-h07-filter-grid{grid-template-columns:minmax(0,1fr)}.cg15-h07-search-row button{width:100%}.cg15-h07-tabs [role=tab]{flex:1 1 100%}.cg15-h07-save-bar>div{grid-template-columns:1fr}}
   @media(max-width:360px){.cg15-h07-kpis,.cg15-h07-cal-grid{grid-template-columns:minmax(0,1fr)}}
  `}</style>
  <header className="topbar"><div>
   <p className="cg-health-eyebrow" style={{color:"#0F6E38"}}>Healthcare / Doctor scheduling</p>
   <h1><Calendar size={22} aria-hidden="true" style={{verticalAlign:"-4px",marginRight:"8px",color:"#0F6E38"}}/>Doctor Schedule &amp; Availability</h1>
   <p>Choose a currently verified doctor and center, then set real working hours.
    These are scheduling rules, not bookable slots or confirmed appointments.</p>
  </div>
  {channel==="foundation"&&<div className="cg-htopbar-actions">
   <button type="button" className="cg-hbtn-outline" disabled={working||uncertain||detailLoading||loading} onClick={()=>void refresh()}><RefreshCw size={15} aria-hidden="true"/> Refresh</button>
   <Link className="cg-hback-btn" href="/admin/health-network" aria-label="Back to Healthcare Providers" title="Back to Healthcare Providers"><ArrowLeft size={18} aria-hidden="true"/></Link>
  </div>}
  </header>
  {!!error&&<p className="notice error" role="alert">{error}</p>}
  {!!notice&&<p className="notice" role="status">{notice}</p>}
  {uncertain&&<p className="notice error" role="alert">The last change could already have been saved.
   Refresh the original schedule before submitting another change.</p>}

  <section aria-label="Schedule overview">
   <div className="cg15-h07-kpis" aria-label="Six doctor scheduling indicators">
    {summary.map((item,idx)=>{
     const meta=kpiMeta[idx]??kpiMeta[0];
     const Icon=meta.icon;
     return <div className={`cg15-h07-kpi cg15-h07-kpi--${meta.tone}`} key={item.label}
      aria-label={item.label+": "+item.value}>
      <div className="cg15-h07-kpi-icon"><Icon size={16} aria-hidden="true"/></div>
      <div className="cg15-h07-kpi-body">
       <p title={item.label}>{item.label}</p>
       {loading&&!metrics?<span className="cg15-h07-skel" style={{height:"22px",width:"48px",marginTop:"4px"}} aria-label="Loading"/>:<strong>{item.value}</strong>}
      </div>
     </div>;
    })}
   </div>
   <p className="cg15-h07-info-strip"><Info size={14} aria-hidden="true" style={{flexShrink:0}}/>
    <span>Counts reflect all approved associations matching your active filters. Working sessions are scheduling rules, not open booking guarantees.</span>
   </p>
  </section>

  {channel==="foundation"&&<div className="cg15-h07-filter-card" aria-label="Filter approved schedules by current healthcare location">
   <div className="cg15-h07-filter-grid" aria-label="Filter current doctor schedule state and real medical specialization">
    <div className="cg15-h07-field">
     <span className="cg15-h07-field-label">State</span>
     <HealthSelect size="sm" ariaLabel="State"
      value={stateRef}
      disabled={working||uncertain||detailLoading}
      options={[{value:"",label:"All states"},...stateOptions.map(p=>({value:p.ref,label:p.name}))]}
      onChange={v=>{setStateRef(v);setDistrictRef("");setBlockRef("");setChosenCenter("");}}/>
    </div>
    <div className="cg15-h07-field">
     <span className="cg15-h07-field-label">District</span>
     <HealthSelect size="sm" ariaLabel="District"
      value={districtRef}
      disabled={working||uncertain||detailLoading||!stateRef}
      options={[{value:"",label:"All districts"},...districtOptions.map(p=>({value:p.ref,label:p.name}))]}
      onChange={v=>{setDistrictRef(v);setBlockRef("");setChosenCenter("");}}/>
    </div>
    <div className="cg15-h07-field">
     <span className="cg15-h07-field-label">Block</span>
     <HealthSelect size="sm" ariaLabel="Block"
      value={blockRef}
      disabled={working||uncertain||detailLoading||!districtRef}
      options={[{value:"",label:"All blocks"},...blockOptions.map(p=>({value:p.ref,label:p.name}))]}
      onChange={v=>{setBlockRef(v);setChosenCenter("");}}/>
    </div>
    <div className="cg15-h07-field">
     <span className="cg15-h07-field-label">Healthcare center</span>
     <HealthSelect size="sm" ariaLabel="Healthcare center"
      value={chosenCenter}
      disabled={working||uncertain||detailLoading||!stateRef}
      options={[{value:"",label:"All eligible centers"},...matchingPlaces.map(p=>({value:p.centerRef,label:p.centerName}))]}
      onChange={v=>setChosenCenter(v)}/>
    </div>
    <div className="cg15-h07-field">
     <span className="cg15-h07-field-label">Schedule status</span>
     <HealthSelect size="sm" ariaLabel="Schedule status"
      value={statusFilter}
      disabled={working||uncertain||detailLoading}
      options={[
       {value:"",label:"All statuses"},
       {value:"ACTIVE",label:"Active schedules"},
       {value:"SUSPENDED",label:"Suspended schedules"},
       {value:"NOT_SCHEDULED",label:"Not yet scheduled"}
      ]}
      onChange={v=>setStatusFilter(v)}/>
    </div>
    <div className="cg15-h07-field">
     <span className="cg15-h07-field-label">Specialization</span>
     <input type="search" value={specialtyFilter}
      aria-label="Doctor specialization (current source)"
      onChange={e=>setSpecialtyFilter(e.target.value)}
      maxLength={80} disabled={working||uncertain||detailLoading}
      placeholder="e.g. General Medicine"/>
    </div>
   </div>
   {!placesComplete&&<p className="cg15-h07-info-strip" role="status">More verified centers exist than can be shown in this filter. Narrow your location to choose a center.</p>}
   <form className="cg15-h07-search-row" onSubmit={e=>{e.preventDefault();if(!working&&!uncertain&&!detailLoading&&!loading)setAppliedSearch(search.trim());}}
    aria-label="Search all approved doctors">
    <input className="cg15-h07-search-input" type="search" value={search} onChange={e=>setSearch(e.target.value)}
     aria-label="Search approved doctors, clinics or specialties"
     maxLength={80} placeholder="Search verified doctor, clinic or specialty..."/>
    <button type="submit" className="primary" disabled={working||uncertain||detailLoading||loading}><Search size={14} aria-hidden="true"/> Search verified doctors</button>
    <button type="button" className="cg-hbtn-sm" disabled={working||uncertain||detailLoading||loading||(!search&&!appliedSearch)}
     onClick={()=>{setSearch("");setAppliedSearch("");}}>Clear search</button>
    <button type="button" className="cg-hbtn-sm" disabled={working||uncertain||detailLoading||loading||
     !(stateRef||districtRef||blockRef||chosenCenter||statusFilter||
       specialtyFilter||search||appliedSearch)}
     onClick={()=>{setStateRef("");setDistrictRef("");setBlockRef("");
      setChosenCenter("");setStatusFilter("");setSpecialtyFilter("");
      setSearch("");setAppliedSearch("");}}><RotateCcw size={13} aria-hidden="true"/> Reset all H07 filters</button>
   </form>
  </div>}

  <div className="cg15-h07-body" aria-label="Current doctor roster and editable schedule">
   <div className="cg15-h07-panel">
    <div className="cg15-h07-panel-head">
     <h2><Stethoscope size={16} aria-hidden="true"/> Doctor and center</h2>
     <span className="cg15-h07-pill-count">{result.length}</span>
    </div>
    {appliedSearch&&<p style={{margin:"8px 10px 0",fontSize:".75rem",color:"#0F6E38"}} role="status">Showing results for “{appliedSearch}”.</p>}
    {loading&&<div className="cg15-h07-roster-list" role="status" aria-label="Loading doctor associations">
     {[1,2,3,4].map(n=><div key={n} className="cg15-h07-roster-btn" style={{pointerEvents:"none"}}>
      <span className="cg15-h07-skel" style={{height:"14px",width:"72%"}}/>
      <span className="cg15-h07-skel" style={{height:"11px",width:"54%",marginTop:"4px"}}/>
     </div>)}
    </div>}
    {!loading&&!error&&result.length===0&&
     <p className="cg-module-empty" role="status" style={{padding:"14px",fontSize:".82rem"}}>No matching, currently approved doctor-center associations.</p>}
    {!loading&&<div className="cg15-h07-roster-list" role="group" aria-label="Select doctor and healthcare center">
     {result.map(r=><button type="button" className="cg15-h07-roster-btn" key={r.associationRef}
      disabled={working||uncertain||detailLoading||loading} aria-pressed={selected?.associationRef===r.associationRef}
      onClick={()=>void select(r.associationRef)}>
       <div style={{display:"flex",alignItems:"center",justifyContent:"space-between",gap:"6px"}}>
        <strong style={{fontSize:".84rem",color:"#0B3D24"}}>{r.doctorName}</strong>
        <span className={`cg15-h07-badge${r.status==="SUSPENDED"?" cg15-h07-badge--danger":r.status==="NOT_SCHEDULED"?" cg15-h07-badge--warn":""}`}>{clean(r.status)}</span>
       </div>
       <div className="cg15-h07-roster-meta">
        <span>{r.centerName}</span>
       </div>
       {!!r.specialties.length&&<small style={{fontSize:".72rem",color:"#0F6E38",fontWeight:600}}>
        {r.specialties.join(" · ")}</small>}
      </button>)}
    </div>}
   </div>

   <div style={{display:"grid",gap:"12px",minWidth:0}}>
    {(loading||detailLoading)&&<div style={{display:"grid",gap:"12px"}} role="status" aria-label="Loading schedule workspace">
     <div className="cg15-h07-doc-banner">
      <div style={{display:"flex",alignItems:"center",gap:"10px"}}>
       <span className="cg15-h07-skel" style={{width:"40px",height:"40px",borderRadius:"10px",flexShrink:0}}/>
       <div style={{flex:1,display:"grid",gap:"6px"}}>
        <span className="cg15-h07-skel" style={{height:"16px",width:"48%"}}/>
        <span className="cg15-h07-skel" style={{height:"12px",width:"34%"}}/>
       </div>
      </div>
      <div style={{display:"flex",gap:"6px",flexWrap:"wrap"}}>
       {[1,2,3,4,5].map(n=><span key={n} className="cg15-h07-skel" style={{height:"32px",width:"115px",borderRadius:"9px"}}/>)}
      </div>
     </div>
     <div className="cg15-h07-panel" style={{padding:"14px",display:"grid",gap:"10px"}}>
      {[1,2,3,4,5].map(n=><span key={n} className="cg15-h07-skel" style={{height:"34px",width:"100%"}}/>)}
     </div>
    </div>}
    {selected&&!detailLoading&&!loading&&<div style={{display:"grid",gap:"12px"}} key={selected.associationRef}>
     <div className="cg15-h07-doc-banner">
      <div className="cg15-h07-doc-top">
       <div className="cg15-h07-doc-id">
        <div className="cg15-h07-doc-avatar"><Stethoscope size={20} aria-hidden="true"/></div>
        <div>
         <h2>{selected.doctorName} — {selected.centerName}</h2>
         <p className="cg15-h07-doc-sub">
          <CheckCircle2 size={14} aria-hidden="true"/>
          <span>Verified doctor at an approved healthcare center
           {roster.find(r=>r.associationRef===selected.associationRef)?.specialties
            ?.length?" · "+roster.find(r=>r.associationRef===selected.associationRef)!
             .specialties.join(" · "):""}</span>
         </p>
        </div>
       </div>
       <div className="cg15-h07-doc-chips">
        <span className="cg15-h07-badge">{clean(selected.status)}</span>
        <span className="cg15-h07-chip">{selected.timeZone}</span>
        <span className="cg15-h07-chip">Rev: {selected.version===0?"Not saved":selected.version}</span>
       </div>
      </div>
      <div role="tablist" className="cg15-h07-tabs" aria-label="Doctor schedule sections">
       {tabs.map(item=>{
        const TabIcon=tabIcons[item.id];
        return <button type="button" role="tab" key={item.id}
         aria-selected={tab===item.id}
         aria-controls={"cg15-h07-panel-"+item.id}
         id={"cg15-h07-tab-"+item.id} disabled={working}
         onKeyDown={e=>{
          if(!["ArrowLeft","ArrowRight","Home","End"].includes(e.key))return;
          e.preventDefault();
          const index=tabs.findIndex(x=>x.id===tab);
          const next=e.key==="Home"?0:e.key==="End"?tabs.length-1:
           (index+(e.key==="ArrowRight"?1:-1)+tabs.length)%tabs.length;
          changeTab(tabs[next].id);
          document.getElementById("cg15-h07-tab-"+tabs[next].id)?.focus();
         }}
         onClick={()=>changeTab(item.id)}><TabIcon size={14} aria-hidden="true"/> {item.label}</button>;
       })}
      </div>
     </div>

     {tab==="CALENDAR"&&<section role="tabpanel" className="cg15-h07-panel"
      id="cg15-h07-panel-CALENDAR" aria-labelledby="cg15-h07-tab-CALENDAR">
      <div className="cg15-h07-panel-head">
       <h3><CalendarRange size={16} aria-hidden="true"/> Saved schedule calendar — next 28 days</h3>
       <button type="button" className="cg-hbtn-sm" onClick={()=>changeTab("WEEKLY")}>Edit weekly sessions</button>
      </div>
      <p style={{margin:"10px 14px 0",fontSize:".77rem",color:"#4B5563"}}>Actual saved weekly sessions and currently recorded leave or blocks at {selected.centerName}. Preview only — real reservations and leave are checked at booking.</p>
      <div className="cg15-h07-cal-grid">
       {sourceCalendarPreview(selected).map(d=><article className={`cg15-h07-cal-cell ${d.windows.length?"cg15-h07-cal-cell--active":"cg15-h07-cal-cell--off"}`}
        key={d.date} aria-label={"Saved schedule "+d.date}>
        <div className="cg15-h07-cal-date">{new Date(d.date+"T12:00:00Z").toLocaleDateString("en-IN",{
         day:"numeric",month:"short",weekday:"short",timeZone:"UTC"})}</div>
        {d.windows.length?d.windows.map((w,idx)=><span key={idx} className="cg15-h07-cal-time">{w.startLocal}–{w.endLocal}</span>):
         <span style={{fontSize:".71rem",color:"#6B7280"}}>Closed</span>}
        {d.exceptions.map(e=><span key={e.exceptionRef} className="cg15-h07-cal-exc">
         {clean(e.kind)} ({clean(e.state)})</span>)}
       </article>)}
      </div>
     </section>}

     {tab==="RULES"&&<section role="tabpanel" className="cg15-h07-panel"
      id="cg15-h07-panel-RULES" aria-labelledby="cg15-h07-tab-RULES">
      <div className="cg15-h07-panel-head">
       <h3><SlidersHorizontal size={16} aria-hidden="true"/> Current appointment scheduling rules</h3>
       <button type="button" className="cg-hbtn-sm" onClick={()=>changeTab("SLOTS")}>Open actual slot settings</button>
      </div>
      <div style={{padding:"14px",display:"grid",gap:"10px"}}>
       <div style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(200px,1fr))",gap:"10px"}}>
        <div className="cg15-h07-chip" style={{borderRadius:"10px",padding:"10px 12px"}}>
         <small style={{display:"block",color:"#6B7280"}}>Consultation Mode</small>
         <strong style={{color:"#111827"}}>In-person</strong>
        </div>
        <div className="cg15-h07-chip" style={{borderRadius:"10px",padding:"10px 12px"}}>
         <small style={{display:"block",color:"#6B7280"}}>Saved Slot Length</small>
         <strong style={{color:"#111827"}}>{selected.slotMinutes>0?selected.slotMinutes+" minutes":"Not configured"}</strong>
        </div>
        <div className="cg15-h07-chip" style={{borderRadius:"10px",padding:"10px 12px"}}>
         <small style={{display:"block",color:"#6B7280"}}>Effective Dates</small>
         <strong style={{color:"#111827"}}>{selected.effectiveFrom??"Not set"} → {selected.effectiveUntil??"Open-ended"}</strong>
        </div>
       </div>
       <p style={{margin:0,fontSize:".8rem",color:"#4B5563"}}>A booking always rechecks verified center and doctor, approved exceptions, global doctor reservations and current accepted fee. Editing the schedule never silently cancels an existing appointment.</p>
      </div>
     </section>}

     {tab==="SLOTS"&&<section role="tabpanel" className="cg15-h07-panel"
      id="cg15-h07-panel-SLOTS" aria-labelledby="cg15-h07-tab-SLOTS">
      <div className="cg15-h07-panel-head">
       <h3><Clock size={16} aria-hidden="true"/> Time slot settings</h3>
      </div>
      <div style={{padding:"14px",display:"grid",gap:"12px"}}>
       <p style={{margin:0,fontSize:".8rem",color:"#4B5563"}}>These update the same original weekly schedule and use the original expected revision; there is no invented capacity or second slot master.</p>
       <div className="cg15-h07-rules-bar" style={{borderRadius:"10px",border:"1px solid #E2E8F0"}}>
        <div className="cg15-h07-field">
         <span className="cg15-h07-field-label">Consultation duration</span>
         <HealthSelect size="sm" ariaLabel="Consultation duration"
          value={slot} disabled={!canManage||working||uncertain}
          options={[{value:"",label:"Choose duration"},...durationOptions]}
          onChange={v=>{setSlot(v);weekKey.current="";}}/>
        </div>
        <div className="cg15-h07-field">
         <span className="cg15-h07-field-label">Effective from</span>
         <input type="date" aria-label="Effective from" value={from} disabled={!canManage||working||uncertain}
          onChange={e=>{setFrom(e.target.value);weekKey.current="";}}/>
        </div>
        <div className="cg15-h07-field">
         <span className="cg15-h07-field-label">Effective until (optional)</span>
         <input type="date" aria-label="Effective until (optional)" value={until} disabled={!canManage||working||uncertain}
          onChange={e=>{setUntil(e.target.value);weekKey.current="";}}/>
        </div>
       </div>
       {canManage&&<div><button type="button" className="primary"
        disabled={working||uncertain||!from||!slot||!windows.length||
         windows.some(w=>!w.startLocal||!w.endLocal)}
        onClick={()=>void saveWeek()}><Save size={14} aria-hidden="true"/> Save original slot settings</button></div>}
      </div>
     </section>}

     {tab==="WEEKLY"&&<section role="tabpanel" className="cg15-h07-panel"
      id="cg15-h07-panel-WEEKLY" aria-labelledby="cg15-h07-tab-WEEKLY">
      <div className="cg15-h07-panel-head">
       <h3><CalendarDays size={16} aria-hidden="true"/> Weekly OPD Schedule</h3>
       <span className="cg15-h07-pill-count">{windows.length} session(s)</span>
      </div>
      <div className="cg15-h07-rules-bar">
       <div className="cg15-h07-field">
        <span className="cg15-h07-field-label">Slot duration</span>
        <HealthSelect size="sm" ariaLabel="Consultation slot duration"
         value={slot} disabled={!canManage||working||uncertain}
         options={[{value:"",label:"Choose duration"},...durationOptions]}
         onChange={v=>{setSlot(v);weekKey.current="";}}/>
       </div>
       <div className="cg15-h07-field">
        <span className="cg15-h07-field-label">Effective from</span>
        <input type="date" aria-label="Effective from" value={from} disabled={!canManage||working||uncertain}
         onChange={e=>{setFrom(e.target.value);weekKey.current="";}}/>
       </div>
       <div className="cg15-h07-field">
        <span className="cg15-h07-field-label">Effective until (optional)</span>
        <input type="date" aria-label="Effective until (optional)" value={until} disabled={!canManage||working||uncertain}
         onChange={e=>{setUntil(e.target.value);weekKey.current="";}}/>
       </div>
      </div>
      <div className="role-table-wrap">
       <table className="cg15-h07-week-table">
        <thead><tr><th>Day</th><th>Working Sessions (Opens – Closes)</th><th style={{width:"95px"}}>Action</th></tr></thead>
        <tbody>{weekdays.map(day=>{
         const dayWindows=windows.filter(w=>w.weekday===day.day);
         return <tr key={day.day}>
          <th scope="row">
           <label className="cg15-h07-day-cell">
            {canManage&&<input type="checkbox" disabled={working||uncertain}
             checked={dayWindows.length>0}
             onChange={e=>{
              setWindows(old=>e.target.checked?
               old.some(w=>w.weekday===day.day)?old:
                [...old,{weekday:day.day,startLocal:"",endLocal:""}]:
                old.filter(w=>w.weekday!==day.day));
              weekKey.current="";
             }}/>}
            <span>{day.label}</span>
           </label>
          </th>
          <td>
           {dayWindows.length===0?<span style={{fontSize:".76rem",color:"#9CA3AF",fontWeight:600}}>Closed</span>:
           <div className="cg15-h07-sessions-row">{dayWindows.map((w,i)=>
            <div className="cg15-h07-session-pill" key={day.day+":"+i}>
             <input type="time" aria-label={day.label+" opens"} value={w.startLocal}
              disabled={!canManage||working||uncertain}
              onChange={e=>changeDay(day.day,"startLocal",i,e.target.value)}/>
             <span style={{color:"#6B7280",fontWeight:700}}>–</span>
             <input type="time" aria-label={day.label+" closes"} value={w.endLocal}
              disabled={!canManage||working||uncertain}
              onChange={e=>changeDay(day.day,"endLocal",i,e.target.value)}/>
             {canManage&&<button type="button" className="cg15-h07-icon-btn" title="Remove session" aria-label={"Remove "+day.label+" session"}
              disabled={working||uncertain} onClick={()=>drop(day.day,i)}><Trash2 size={13} aria-hidden="true"/></button>}
            </div>)}
           </div>}
          </td>
          <td>{canManage&&<button type="button" className="cg15-h07-add-btn"
           disabled={working||uncertain||windows.length>=42}
           onClick={()=>add(day.day)}><Plus size={13} aria-hidden="true"/> Add</button>}</td>
         </tr>;
        })}</tbody>
       </table>
      </div>
      {canManage&&<div className="cg15-h07-save-bar" aria-label="Save or discard verified doctor working hours">
       <span style={{fontSize:".75rem",color:"#4B5563"}}>Sessions must fit inside verified center hours &amp; slot duration.</span>
       <div style={{display:"flex",gap:"8px",flexWrap:"wrap"}}>
        <button type="button" className="cg-hbtn-sm" disabled={working}
         onClick={()=>{if(window.confirm("Discard unsaved schedule changes?"))void select(selected.associationRef);}}>Discard</button>
        <button type="button" className="primary" onClick={()=>void saveWeek()}
         disabled={working||uncertain||!from||!slot||windows.length===0||
          windows.some(w=>!w.startLocal||!w.endLocal)}>
         <Save size={14} aria-hidden="true"/> {working?"Saving…":"Save verified working hours"}</button>
       </div>
      </div>}
      {canManage&&channel==="foundation"&&selected.version>0&&selected.windows.length>0&&
       <div style={{padding:"10px 14px",display:"grid",gap:"8px",background:"#F8FAFC",borderTop:"1px solid #E2E8F0"}}>
        <details className="cg15-h07-details" aria-label="Copy current doctor schedule to another center">
         <summary><Copy size={14} aria-hidden="true"/> Copy this schedule to another verified center</summary>
         <div style={{paddingTop:"10px",display:"grid",gap:"8px"}}>
          <p style={{margin:0,fontSize:".76rem",color:"#4B5563"}}>Creates an editable draft at the target center. Existing appointments stay untouched.</p>
          <div style={{display:"flex",flexWrap:"wrap",gap:"8px",alignItems:"center"}}>
           <div style={{flex:"1 1 220px"}}>
            <HealthSelect size="sm" ariaLabel={"Another approved center for "+selected.doctorName}
             value={copyTarget} disabled={working||uncertain}
             options={[{value:"",label:"Choose target center"},...roster.filter(r=>r.doctorRef===selected.doctorRef&&
              r.associationRef!==selected.associationRef).map(row=>({value:row.associationRef,label:row.centerName}))]}
             onChange={v=>{setCopyTarget(v);setCopyReview(null);}}/>
           </div>
           <button type="button" className="cg-hbtn-sm" disabled={!copyTarget||working||uncertain} onClick={reviewCopy}>Review target center</button>
          </div>
          {copyReview&&<div className="notice" style={{margin:0}}>
           <p style={{margin:"0 0 8px",fontSize:".8rem"}}>Copy {selected.windows.length} weekly session(s) from <strong>{selected.centerName}</strong> to <strong>{copyReview.centerName}</strong>?</p>
           <div style={{display:"flex",gap:"8px"}}>
            <button type="button" className="primary" disabled={working||uncertain} onClick={()=>void prepareCopy()}>Prepare copy at selected center</button>
            <button type="button" className="cg-hbtn-sm" disabled={working} onClick={()=>setCopyReview(null)}>Keep original</button>
           </div>
          </div>}
         </div>
        </details>
        <details className="cg15-h07-details" aria-label="Bulk apply doctor working hours to verified centers">
         <summary><Filter size={14} aria-hidden="true"/> Bulk apply saved schedule to other centers (up to 8)</summary>
         <div style={{paddingTop:"10px",display:"grid",gap:"8px"}}>
          <div role="group" aria-label="Select same-doctor target centers">
           {roster.filter(row=>row.doctorRef===selected.doctorRef&&
            row.associationRef!==selected.associationRef&&
            row.centerRef!==selected.centerRef).map(row=>
            <label key={row.associationRef} style={{display:"inline-flex",alignItems:"center",gap:"6px",marginRight:"14px",fontSize:".8rem"}}>
             <input type="checkbox" checked={bulkRefs.includes(row.associationRef)}
              disabled={working||uncertain||(bulkRefs.length>=8&&!bulkRefs.includes(row.associationRef))}
              onChange={e=>toggleBulk(row.associationRef,e.target.checked)}/>
             <span>{row.centerName}</span>
            </label>)}
          </div>
          {roster.filter(row=>row.doctorRef===selected.doctorRef&&row.associationRef!==selected.associationRef&&row.centerRef!==selected.centerRef).length===0&&
           <p style={{margin:0,fontSize:".77rem",color:"#6B7280"}}>No other eligible association in this filtered list.</p>}
          <div><button type="button" className="cg-hbtn-sm" disabled={!bulkRefs.length||working||uncertain} onClick={()=>void previewBulk()}>Review selected centers</button></div>
          {!!bulkPreview.length&&<div className="notice" style={{margin:0}}>
           <h4 style={{margin:"0 0 6px"}}>Current target review</h4>
           <ul>{bulkPreview.map(item=><li key={item.associationRef}><strong>{item.centerName}:</strong> {item.eligible?"Eligible for independent save.":item.reason}</li>)}</ul>
           <label style={{display:"flex",gap:"6px",fontSize:".78rem",marginBottom:"8px"}}><input type="checkbox" checked={bulkAcknowledged}
            disabled={working||uncertain||!bulkPreview.some(item=>item.eligible)||!!bulkOutcomes.length}
            onChange={e=>setBulkAcknowledged(e.target.checked)}/>
            <span>I understand each center saves independently.</span></label>
           <button type="button" className="primary" disabled={working||uncertain||!bulkAcknowledged||!bulkPreview.some(item=>item.eligible)||!!bulkOutcomes.length}
            onClick={()=>void applyBulk()}>Apply to {bulkPreview.filter(item=>item.eligible).length} reviewed center(s)</button>
          </div>}
          {!!bulkOutcomes.length&&<div className="notice" role="status" style={{margin:0}}>
           <h4 style={{margin:"0 0 6px"}}>Individual center results</h4>
           <ul>{bulkOutcomes.map(item=><li key={item.associationRef}><strong>{item.centerName}:</strong> {item.status==="SAVED"?"Saved":"Not confirmed"} — {item.detail}</li>)}</ul>
          </div>}
         </div>
        </details>
       </div>}
     </section>}

     {(tab==="LEAVE"||tab==="HOLIDAY")&&<section role="tabpanel"
      id={"cg15-h07-panel-"+tab} aria-labelledby={"cg15-h07-tab-"+tab}>
      <div className="cg15-h07-split">
       <div className="cg15-h07-panel">
        <div className="cg15-h07-panel-head">
         <h3>{tab==="HOLIDAY"?<Sun size={16} aria-hidden="true"/>:<CalendarOff size={16} aria-hidden="true"/>} {tab==="HOLIDAY"?"Saved Center Holidays":"Saved Leave & Blocked Time"}</h3>
        </div>
        <div className="role-table-wrap"><table className="cg15-h07-week-table">
         <thead><tr><th>Type</th><th>Starts</th><th>Ends</th><th>State</th><th>Action</th></tr></thead>
         <tbody>{selected.exceptions.filter(e=>tab==="HOLIDAY"?
          e.kind==="HOLIDAY":e.kind!=="HOLIDAY").map(e=><tr key={e.exceptionRef}>
          <td><strong>{clean(e.kind)}</strong></td>
          <td style={{fontSize:".75rem"}}>{new Date(e.startAt).toLocaleString("en-IN")}</td>
          <td style={{fontSize:".75rem"}}>{new Date(e.endAt).toLocaleString("en-IN")}</td>
          <td><span className={`cg15-h07-badge${e.state==="ACTIVE"||e.state==="APPROVED"?"":" cg15-h07-badge--muted"}`}>{clean(e.state)}</span></td>
          <td>{canManage&&e.kind!=="LEAVE"&&e.state==="ACTIVE"&&
           <button type="button" className="cg-hbtn-sm" disabled={working||uncertain}
            onClick={()=>void cancel(e)}>Cancel</button>}</td>
         </tr>)}</tbody>
        </table></div>
        {selected.exceptions.filter(e=>tab==="HOLIDAY"?
         e.kind==="HOLIDAY":e.kind!=="HOLIDAY").length===0&&
         <p role="status" style={{padding:"14px",margin:0,fontSize:".8rem",color:"#6B7280"}}>No saved {tab==="HOLIDAY"?"center holidays":"leave or blocked time"}.</p>}
       </div>

       {canManage&&selected.version>0&&<div className="cg15-h07-panel">
        <div className="cg15-h07-panel-head">
         <h3><Plus size={16} aria-hidden="true"/> {tab==="HOLIDAY"?"Record Center Holiday":"Record Leave / Block Time"}</h3>
        </div>
        <div style={{padding:"12px 14px",display:"grid",gap:"10px"}}>
         <div className="cg15-h07-field">
          <span className="cg15-h07-field-label">Request type</span>
          <HealthSelect size="sm" ariaLabel="Request type"
           value={kind} disabled={working||uncertain||tab==="HOLIDAY"}
           options={tab==="HOLIDAY"?[{value:"HOLIDAY",label:"Center holiday"}]:[
            {value:"LEAVE",label:"Doctor leave — requires review"},
            {value:"BLOCK",label:"Center-specific blocked time"}
           ]}
           onChange={v=>{setKind(v as typeof kind);exceptionKey.current="";}}/>
         </div>
         <div className="cg15-h07-field">
          <span className="cg15-h07-field-label">Starts at ({selected.timeZone})</span>
          <input type="datetime-local" aria-label={"Starts at ("+selected.timeZone+" center time)"} value={blockFrom} disabled={working||uncertain}
           onChange={e=>{setBlockFrom(e.target.value);exceptionKey.current="";}}/>
         </div>
         <div className="cg15-h07-field">
          <span className="cg15-h07-field-label">Ends at ({selected.timeZone})</span>
          <input type="datetime-local" aria-label={"Ends at ("+selected.timeZone+" center time)"} value={blockUntil} disabled={working||uncertain}
           onChange={e=>{setBlockUntil(e.target.value);exceptionKey.current="";}}/>
         </div>
         <div className="cg15-h07-field">
          <span className="cg15-h07-field-label">Reason (private)</span>
          <textarea rows={2} aria-label="Reason (private)" value={reason} maxLength={240}
           disabled={working||uncertain}
           onChange={e=>{setReason(e.target.value);exceptionKey.current="";}}/>
         </div>
         <button type="button" className="primary" disabled={working||uncertain||!blockFrom||
          !blockUntil||reason.trim().length<3}
          onClick={()=>void saveException()}>
          <Save size={14} aria-hidden="true"/> {working?"Saving…":tab==="HOLIDAY"?
           "Record center holiday":"Record leave or blocked time"}</button>
        </div>
       </div>}
      </div>
     </section>}
    </div>}
   </div>
  </div>
 </section>;
}
