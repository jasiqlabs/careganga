import {BadRequestException,ConflictException} from "@nestjs/common";

const uuidRe=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const invalid=()=>new BadRequestException({code:"CG06_INVALID_INPUT",message:"Check the beneficiary details and try again."});
export const conflict=()=>new ConflictException({code:"CG06_SOURCE_STALE",message:"This beneficiary changed. Refresh before saving again."});
export function ref(value:unknown):string{if(typeof value!=="string"||!uuidRe.test(value))throw invalid();return value;}
export function optionalRef(value:unknown):string|null{return value===null||value===undefined||value===""?null:ref(value);}
export function text(value:unknown,min:number,max:number):string{
 if(typeof value!=="string"||/[\u0000-\u001f\u007f]/.test(value))throw invalid();
 const v=value.trim().replace(/\s+/g," ");if(v.length<min||v.length>max)throw invalid();return v;
}
export function optionalText(value:unknown,max:number):string|null{return value===null||value===undefined||value===""?null:text(value,2,max);}
export function option<T extends string>(value:unknown,values:readonly T[]):T{
 if(typeof value!=="string"||!values.includes(value as T))throw invalid();return value as T;
}
export function revision(v:unknown):number{
 if(typeof v!=="number"||!Number.isSafeInteger(v)||v<1||v>=2147483647)throw invalid();return v;
}
export function fields(value:unknown,names:readonly string[]):Record<string,unknown>{
 if(!value||typeof value!=="object"||Array.isArray(value))throw invalid();
 const x=value as Record<string,unknown>;
 if(Object.keys(x).some(k=>!names.includes(k)))throw invalid();return x;
}
const genders=["MALE","FEMALE","OTHER","NOT_SPECIFIED"] as const;
const ageGroups=["CHILD","ADULT","SENIOR","NOT_SPECIFIED"] as const;
const consentKinds=["SELF","GUARDIAN","REPRESENTATIVE"] as const;
const lifecycles=["ACTIVE","INACTIVE"] as const;
export type BenefitItemInput={lineOrder:number;itemLabel:string;quantity:string;unitAmountMinor:string;totalAmountMinor:string};
export type ProfileExtras={identityProofType?:string|null;identityProofLastFour?:string|null;dateOfBirth?:string|null;alternateMobile?:string|null;email?:string|null;village?:string|null;address?:string|null;guardianName?:string|null;motherName?:string|null;guardianOccupation?:string|null;annualFamilyIncome?:string|null;incomeGroup?:string|null;remarks?:string|null;benefitScheme?:string|null;assistanceType?:string|null;plannedBenefitAmountMinor?:string|null};
function parseMinorAmount(v:unknown,max=99999999999999n):string{
 if(typeof v!=="string"||!/^(?:0|[1-9][0-9]{0,14})$/.test(v)||BigInt(v)>max)throw invalid();
 return v;
}
function parseBenefitQty(v:unknown):{text:string;milli:bigint}{
 const s=typeof v==="number"&&Number.isFinite(v)?String(v):typeof v==="string"?v.trim():"";
 if(!/^\d{1,7}(?:\.\d{1,3})?$/.test(s))throw invalid();
 const [whole,frac=""]=s.split(".");
 const milli=BigInt(whole)*1000n+BigInt((frac+"000").slice(0,3));
 if(milli<1n||milli>1000000000n)throw invalid();
 const normalized=frac.replace(/0+$/,"");
 return {text:normalized?`${BigInt(whole)}.${normalized}`:`${BigInt(whole)}`,milli};
}
export function parseBenefitItems(value:unknown):BenefitItemInput[]|undefined{
 if(value===undefined)return undefined;
 if(!Array.isArray(value)||value.length>50)throw invalid();
 return value.map((rawItem,idx)=>{
  const item=fields(rawItem,["itemLabel","quantity","unitAmountMinor"]);
  const itemLabel=text(item.itemLabel,2,160);
  const qty=parseBenefitQty(item.quantity);
  const unitAmountMinor=parseMinorAmount(item.unitAmountMinor,99999999999999n);
  const totalMinor=(qty.milli*BigInt(unitAmountMinor)+500n)/1000n;
  if(totalMinor>999999999999999n)throw invalid();
  return {lineOrder:idx+1,itemLabel,quantity:qty.text,unitAmountMinor,totalAmountMinor:totalMinor.toString()};
 });
}
/** Date-only, calculated in Foundation's operational timezone. No stored numeric age. */
export function ageOnDate(dob:string,asOf=new Date(Date.now()+19800000).toISOString().slice(0,10)){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(dob)||dob.startsWith("0000"))throw invalid();
 const parsed=new Date(dob+"T00:00:00Z");
 if(!Number.isFinite(parsed.getTime())||parsed.toISOString().slice(0,10)!==dob||dob>asOf)throw invalid();
 const years=Number(asOf.slice(0,4))-Number(dob.slice(0,4))-(asOf.slice(5)<dob.slice(5)?1:0);
 if(years<0||years>130)throw invalid();
 return years;
}
export function profileAgeGroup(v:{ageGroup:typeof ageGroups[number];consentKind:typeof consentKinds[number];representative:string|null},dob:string|null|undefined){
 const age=dob?ageOnDate(dob):null;
 const group=age===null?v.ageGroup:age<18?"CHILD":age>=60?"SENIOR":"ADULT";
 if(group==="CHILD"&&(v.consentKind!=="GUARDIAN"||!v.representative))throw invalid();
 return group;
}
export function parseProfileExtras(x:Record<string,unknown>):ProfileExtras{
 const out:ProfileExtras={};
 if("identityProofType" in x||"identityProofLastFour" in x){if(!("identityProofType" in x)||!("identityProofLastFour" in x))throw invalid();const kind=optionalText(x.identityProofType,40),suffix=optionalText(x.identityProofLastFour,4);if((kind===null)!==(suffix===null)||kind&&!/^[\p{L} .()\/-]{2,40}$/u.test(kind)||suffix&&(!/^[A-Za-z0-9]{4}$/.test(suffix)||kind?.toLowerCase()==="aadhaar"&&!/^\d{4}$/.test(suffix)))throw invalid();out.identityProofType=kind;out.identityProofLastFour=suffix?.toUpperCase()??null;}
 if("dateOfBirth" in x){if(x.dateOfBirth===null||x.dateOfBirth==="")out.dateOfBirth=null;else {const value=text(x.dateOfBirth,10,10);ageOnDate(value);out.dateOfBirth=value;}}
 if("alternateMobile" in x){const v=x.alternateMobile;if(v===null||v==="")out.alternateMobile=null;else {const value=text(v,2,16);if(!/^\+[1-9][0-9]{7,14}$/.test(value))throw invalid();out.alternateMobile=value;}}
 if("email" in x){const v=x.email;if(v===null||v==="")out.email=null;else {const value=text(v,2,254);if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value))throw invalid();out.email=value;}}
 if("village" in x){const v=x.village;if(v===null||v==="")out.village=null;else {const value=text(v,2,160);out.village=value;}}
 if("address" in x){const v=x.address;if(v===null||v==="")out.address=null;else {const value=text(v,2,500);out.address=value;}}
 if("motherName" in x){const v=x.motherName;if(v===null||v==="")out.motherName=null;else {const value=text(v,2,160);out.motherName=value;}}
 if("guardianName" in x){out.guardianName=optionalText(x.guardianName,160);}
 if("guardianOccupation" in x){const v=x.guardianOccupation;if(v===null||v==="")out.guardianOccupation=null;else {const value=text(v,2,160);out.guardianOccupation=value;}}
 if("annualFamilyIncome" in x){const v=x.annualFamilyIncome;if(v===null||v==="")out.annualFamilyIncome=null;else {const value=text(v,1,15);if(!/^\d{1,12}(?:\.\d{1,2})?$/.test(value))throw invalid();out.annualFamilyIncome=value;}}
 if("incomeGroup" in x){const v=x.incomeGroup;if(v===null||v==="")out.incomeGroup=null;else {const value=text(v,2,80);out.incomeGroup=value;}}
 if("remarks" in x){out.remarks=optionalText(x.remarks,300);}
 if("benefitScheme" in x){out.benefitScheme=optionalText(x.benefitScheme,160);}
 if("assistanceType" in x){out.assistanceType=optionalText(x.assistanceType,80);}
 if("plannedBenefitAmountMinor" in x){const v=x.plannedBenefitAmountMinor;out.plannedBenefitAmountMinor=v===null||v===""?null:parseMinorAmount(v,999999999999999n);}
 return out;
}
export function parseInitialProjects(value:unknown):string[]{
 if(value===undefined)return [];
 if(!Array.isArray(value)||value.length>20)throw invalid();
 const projects=value.map(v=>ref(v).toLowerCase());
 if(new Set(projects).size!==projects.length)throw invalid();
 return projects.sort();
}
export type Profile=ReturnType<typeof parseProfile>;
export function parseProfile(raw:unknown,create:boolean){
 const x=fields(raw,["requestKey","expectedRevision","branchRef","name","contactMobile","representativeName","representativeContact","stateRef","districtRef","blockRef","beneficiaryCategory","beneficiaryType","gender","ageGroup","consentKind","consentPurpose","consentAcknowledged","alternateMobile","email","village","address","guardianName","motherName","guardianOccupation","annualFamilyIncome","incomeGroup","remarks","benefitScheme","assistanceType","plannedBenefitAmountMinor","benefitItems","dateOfBirth","identityProofType","identityProofLastFour","initialProjectRefs"]);
 if(!create&&(x.branchRef!==undefined||x.initialProjectRefs!==undefined))throw invalid(); // Scope transfer is never a silent profile edit.
 if(x.consentAcknowledged!==true)throw invalid();
 const contact=x.contactMobile===null||x.contactMobile===undefined||x.contactMobile===""?null:text(x.contactMobile,8,16);
 const representative=optionalText(x.representativeName,160);
 const representativeContact=x.representativeContact===null||x.representativeContact===undefined||x.representativeContact===""?null:text(x.representativeContact,8,16);
 if(contact&&!/^\+[1-9][0-9]{7,14}$/.test(contact)||representativeContact&&!/^\+[1-9][0-9]{7,14}$/.test(representativeContact))throw invalid();
 const ageGroup=option(x.ageGroup??"NOT_SPECIFIED",ageGroups),consentKind=option(x.consentKind,consentKinds);
 const extras=parseProfileExtras(x);
 const benefitItems=parseBenefitItems(x.benefitItems);
 if(benefitItems&&benefitItems.length>0){
  const total=benefitItems.reduce((acc,item)=>acc+BigInt(item.totalAmountMinor),0n);
  if(total>999999999999999n)throw invalid();
  extras.plannedBenefitAmountMinor=total.toString();
 }
 if(consentKind!=="SELF"&&!representative)throw invalid();
 profileAgeGroup({ageGroup,consentKind,representative},extras.dateOfBirth);
 const state=ref(x.stateRef),district=optionalRef(x.districtRef),block=optionalRef(x.blockRef);
 if(block&&!district)throw invalid();
 return {key:ref(x.requestKey),expected:create?null:revision(x.expectedRevision),
   branch:create?optionalRef(x.branchRef):null,
   name:text(x.name,2,160),contact,representative,representativeContact,
   state,district,block,category:optionalText(x.beneficiaryCategory,60),beneficiaryType:text(x.beneficiaryType,2,60),
   gender:option(x.gender??"NOT_SPECIFIED",genders),ageGroup,consentKind,
   purpose:text(x.consentPurpose,5,240),...extras,
   ...(benefitItems!==undefined?{benefitItems}:{}),
   ...(x.initialProjectRefs!==undefined?{initialProjectRefs:parseInitialProjects(x.initialProjectRefs)}:{})};
}
export function parseChange(raw:unknown){
 const v=fields(raw,["requestKey","expectedRevision","lifecycle","reason"]);
 return {key:ref(v.requestKey),expected:revision(v.expectedRevision),
 lifecycle:option(v.lifecycle,lifecycles),reason:text(v.reason,3,300)};
}
export function parseLink(raw:unknown){
 const v=fields(raw,["requestKey","expectedRevision","projectRef"]);
 return {key:ref(v.requestKey),expected:revision(v.expectedRevision),project:ref(v.projectRef)};
}
export function parseUnlink(raw:unknown){
 const v=fields(raw,["requestKey","expectedRevision","linkRef"]);
 return {key:ref(v.requestKey),expected:revision(v.expectedRevision),link:ref(v.linkRef)};
}
export function parseRevoke(raw:unknown){
 const v=fields(raw,["requestKey","expectedRevision","reason"]);
 return {key:ref(v.requestKey),expected:revision(v.expectedRevision),reason:text(v.reason,3,300)};
}
export function parseListQuery(v:Record<string,unknown>){
 const clean=(x:unknown,max:number)=>x===undefined||x===null||x===""?"":text(x,1,max);
 const branch=optionalRef(v.branchRef),state=optionalRef(v.stateRef),district=optionalRef(v.districtRef),block=optionalRef(v.blockRef),project=optionalRef(v.projectRef),campaign=optionalRef(v.campaignRef);
 const status=clean(v.verification,24),lifecycle=clean(v.lifecycle,24),type=clean(v.type,60),category=clean(v.category,60),q=clean(v.q,80);
 if(status&&!["DRAFT","SUBMITTED","UNDER_REVIEW","VERIFIED","RETURNED","REJECTED","PENDING"].includes(status)
 ||lifecycle&&!["ACTIVE","INACTIVE"].includes(lifecycle))throw invalid();
 const gender=clean(v.gender,24),ageGroup=clean(v.ageGroup,24);
 if(gender)option(gender,genders);if(ageGroup)option(ageGroup,ageGroups);
 const date=(x:unknown)=>{const s=clean(x,10);if(!s)return null;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(s)||s.startsWith("0000"))throw invalid();
  const d=new Date(s+"T00:00:00.000Z");if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==s)throw invalid();return s;};
 const from=date(v.registeredFrom),to=date(v.registeredTo);
 if(from&&to&&from>to||district&&!state||block&&!district)throw invalid();
 const cursor=clean(v.cursor,240);
 let before:{date:string;id:string}|null=null;
 if(cursor){
  try{const [date,id,extra]=Buffer.from(cursor,"base64url").toString("utf8").split("|");
   if(extra!==undefined||!date||!Number.isFinite(Date.parse(date))||!id||!uuidRe.test(id))throw invalid();
   before={date,id};
  }catch{throw invalid();}
 }
 return {branch,state,district,block,project,campaign,status,lifecycle,type,category,q,before,gender,ageGroup,from,to};
}
export function nextCursor(date:string|Date,id:string):string{
 return Buffer.from((date instanceof Date?date.toISOString():new Date(date).toISOString())+"|"+id).toString("base64url");
}
