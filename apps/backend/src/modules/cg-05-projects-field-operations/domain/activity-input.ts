import {BadRequestException} from "@nestjs/common";
import {choice,clean,fields,invalid,optionalRef,ref,version} from "./project-input";
export const activityKinds=["ACTIVITY","EVENT"] as const;
export const activityStatuses=["DRAFT","SCHEDULED","ONGOING","COMPLETED","CANCELLED"] as const;
export type ActivityStatus=typeof activityStatuses[number];
const workKeys=["projectRef","kind","title","category","activityType","description","program","branchRef","stateRef","districtRef","venue","ownerRef","scheduledStart","scheduledEnd","blockRef","beneficiaryTarget","ownerKind","volunteerRef"] as const;
/** Explicit offset is mandatory: never interpret device-local wall time on the backend. */
export function instant(v:unknown){
 if(typeof v!=="string"||!/^20\d\d-\d\d-\d\dT\d\d:\d\d(?::\d\d(?:\.\d{1,3})?)?(?:Z|[+-]\d\d:\d\d)$/.test(v))throw invalid();
 const ms=Date.parse(v);if(!Number.isFinite(ms))throw invalid();
 const day=v.slice(0,10);if(new Date(day+"T00:00:00Z").toISOString().slice(0,10)!==day)throw invalid();
 const [hh,mm,ss="0"]=v.slice(11).split(/[:Z+-]/);
 if(Number(hh)>23||Number(mm)>59||Number(ss)>=60)throw invalid();
 return new Date(ms).toISOString();
}
const activityLabels:Record<string,string>={projectRef:"project",branchRef:"branch",ownerRef:"assigned person",ownerKind:"assignment type",volunteerRef:"assigned volunteer",title:"activity name",category:"category",activityType:"activity type",kind:"activity or event",venue:"location",scheduledStart:"start date and time",scheduledEnd:"end date and time",status:"status",reason:"reason",outcome:"outcome",description:"description",program:"program",stateRef:"state",districtRef:"district",blockRef:"block / mandal",beneficiaryTarget:"beneficiary target",beneficiariesReached:"beneficiaries reached"};
export function activityInputError(field:string,code="CG05_ACTIVITY_FIELD_INVALID"){
 const messages:Record<string,string>={CG05_ACTIVITY_DATES_INVALID:"Check the schedule. End time must not precede start time or fall outside the permitted project dates.",CG05_ACTIVITY_GEOGRAPHY_INVALID:"Choose a state before choosing its district."};
 return new BadRequestException({code,field,message:messages[code]??"Check the "+(activityLabels[field]??"activity details")+" and try again."});
}
function checked<T>(field:string,fn:()=>T,code="CG05_ACTIVITY_FIELD_INVALID"):T{try{return fn();}catch(e){if(e instanceof BadRequestException)throw activityInputError(field,code);throw e;}}
function count(v:unknown):number|null{if(v===null)return null;if(typeof v!=="number"||!Number.isSafeInteger(v)||v<0||v>2147483647)throw invalid();return v;}
function assignment(x:Record<string,unknown>){
 if(!("ownerKind" in x)){if("volunteerRef" in x)throw activityInputError("ownerRef");return {owner:checked("ownerRef",()=>ref(x.ownerRef))};}
 const ownerKind=checked("ownerKind",()=>choice(x.ownerKind,["STAFF","VOLUNTEER","UNASSIGNED"] as const));
 const owner=checked("ownerRef",()=>optionalRef(x.ownerRef)),volunteer=checked("volunteerRef",()=>optionalRef(x.volunteerRef));
 if(ownerKind==="STAFF"&&(!owner||volunteer)||ownerKind==="VOLUNTEER"&&(owner||!volunteer)||ownerKind==="UNASSIGNED"&&(owner||volunteer))throw activityInputError("ownerRef");
 return {owner,ownerKind,volunteer};
}
function work(x:Record<string,unknown>){
 const state=checked("stateRef",()=>optionalRef(x.stateRef)),district=checked("districtRef",()=>optionalRef(x.districtRef)),start=checked("scheduledStart",()=>instant(x.scheduledStart),"CG05_ACTIVITY_DATES_INVALID"),end=checked("scheduledEnd",()=>instant(x.scheduledEnd),"CG05_ACTIVITY_DATES_INVALID");
 if(district&&!state)throw activityInputError("stateRef","CG05_ACTIVITY_GEOGRAPHY_INVALID");
 const block="blockRef" in x?checked("blockRef",()=>optionalRef(x.blockRef)):undefined;
 if(block&&!district)throw activityInputError("blockRef","CG05_ACTIVITY_GEOGRAPHY_INVALID");
 if(start>end)throw activityInputError("scheduledEnd","CG05_ACTIVITY_DATES_INVALID");
 return {project:checked("projectRef",()=>optionalRef(x.projectRef)),kind:checked("kind",()=>choice(x.kind,activityKinds)),title:checked("title",()=>clean(x.title,2,160)),category:checked("category",()=>clean(x.category,1,80)),activityType:checked("activityType",()=>clean(x.activityType,1,80)),description:checked("description",()=>clean(x.description??"",0,4000)),program:checked("program",()=>clean(x.program??"",0,160)),branch:checked("branchRef",()=>optionalRef(x.branchRef)),state,district,venue:checked("venue",()=>clean(x.venue,2,250)),...assignment(x),start,end,...(block!==undefined?{block}:{}),...("beneficiaryTarget" in x?{beneficiaryTarget:checked("beneficiaryTarget",()=>count(x.beneficiaryTarget))}:{})};
}
export function parseActivityCreate(raw:unknown){const x=fields(raw,["requestKey",...workKeys,"status"]);return {key:ref(x.requestKey),...work(x),status:checked("status",()=>choice(x.status,["DRAFT","SCHEDULED"] as const))};}
export function parseActivityEdit(raw:unknown){const x=fields(raw,["requestKey","expectedVersion",...workKeys]);return {key:ref(x.requestKey),expected:version(x.expectedVersion),...work(x)};}
export function parseActivityStatus(raw:unknown){const x=fields(raw,["requestKey","expectedVersion","status","reason","outcome","beneficiariesReached"]);if("beneficiariesReached" in x&&x.status!=="COMPLETED")throw activityInputError("beneficiariesReached");return {key:ref(x.requestKey),expected:version(x.expectedVersion),status:checked("status",()=>choice(x.status,activityStatuses)),reason:checked("reason",()=>clean(x.reason??"",x.status==="CANCELLED"?3:0,500)),outcome:checked("outcome",()=>clean(x.outcome??"",0,2000)),...("beneficiariesReached" in x?{beneficiariesReached:checked("beneficiariesReached",()=>count(x.beneficiariesReached))}:{})};}
export function activityTransition(from:ActivityStatus,to:ActivityStatus){const graph:Record<ActivityStatus,readonly ActivityStatus[]>={DRAFT:["SCHEDULED","CANCELLED"],SCHEDULED:["ONGOING","CANCELLED"],ONGOING:["COMPLETED","CANCELLED"],COMPLETED:[],CANCELLED:[]};return graph[from].includes(to);}
