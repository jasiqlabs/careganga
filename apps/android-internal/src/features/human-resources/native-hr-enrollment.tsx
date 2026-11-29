import React,{useCallback,useEffect,useRef,useState} from "react";
import {NativeHrEvidence,type HrFile} from "./native-hr-evidence";
import {NativeHrReviews} from "./native-hr-reviews";
import {NativeHrPrivate} from "./native-hr-private";
import {NativeHrDocuments} from "./native-hr-documents";
import {FinanceExpenseClaimsScreen} from "../finance-accounting/finance-expense-claims-screen";
import {NativeHrEmploymentChanges} from "./native-hr-employment-changes";
import {NativeHrMyAppraisals,NativeHrAppraisalWorkspace} from "./native-hr-appraisals";
import {careGangaTheme as theme, roleColor} from "../../../../../packages/design-tokens/src/index";
import {NativeHrAttendance} from "./native-hr-attendance";
import {NativeHrBioConsent} from "./native-hr-bio-consent";
import * as Crypto from "expo-crypto";
import {ActivityIndicator,Modal,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from "react-native";
import {identityRequest} from "../identity-access/http-client";

type Application={applicationRef:string;reference:string;name:string;designation:string;
 employmentType:string;branchRef:string;departmentRef:string|null;
 managerRef:string|null;roleRef:string|null;accountRef:string|null;
 hireDate:string;revision:number;status:string;summary?:{branch:string;department:string|null;manager:string|null}};
type Option={label:string;branchRef?:string;departmentRef?:string;managerRef?:string;accountRef?:string;geography?:string;state?:string|null;district?:string|null};
type RoleOption={value:string;label:string};
type Draft={name:string;designation:string;employmentType:string;
 branchRef:string;departmentRef:string;managerRef:string;roleRef:string;accountRef:string;hireDate:string};
const blank=():Draft=>({name:"",designation:"",employmentType:"FULL_TIME",
 branchRef:"",departmentRef:"",managerRef:"",roleRef:"",accountRef:"",hireDate:""});
const types=["FULL_TIME","PART_TIME","CONTRACT","VOLUNTEER_STAFF"] as const;
const title=(s:string)=>s.replaceAll("_"," ").toLowerCase().replace(/\b\w/g,c=>c.toUpperCase());
async function api(token:string,path:string,method="GET",body?:object){
 const response=await identityRequest("/api/hr/"+path,{method,cache:"no-store",
  headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{})});
 if(!response.ok){const rejected:unknown=await response.json().catch(()=>null);throw Object.assign(new Error(
  response.status===409&&rejected&&typeof rejected==="object"&&"code" in rejected&&typeof rejected.code==="string"&&["CG10_ENROLLMENT_EVIDENCE_CHANGED","CG10_ENROLLMENT_PRIVATE_CHANGED"].includes(rejected.code)&&"message" in rejected&&typeof rejected.message==="string"?rejected.message:
  response.status===401?"Your session has expired. Sign in again.":
  response.status===403?"Your current role or branch cannot perform this employee action.":
  response.status===409?"The employee application has changed. Refresh before saving.":
  "The employee result could not be confirmed. Refresh before retrying."
 ),{status:response.status});}
 return response.json() as Promise<unknown>;
}
export function NativeHrEnrollment({token,canView,canManage,canReview,canViewEmployees,canSelectAccounts,canSelectRoles,canViewPrivate,canManagePrivate,canConfigureReviews,canConfigureAttendance,canManageLeave=false,canReviewLeave=false,canCorrect=false,canReviewCorrection=false,canViewStaff=false,canManageChanges=false,canReviewChanges=false,canManageDocuments=false,canReviewDocuments=false,canApproveTemplates=false,canManageAppraisals=false,canIssueDocuments=false,canRevokeDocuments=false,canViewAllowances=false,canRequestAllowances=false,canUploadAllowanceBill=false,onExit,onExpired}:{
 token:string;canView:boolean;canManage:boolean;canReview:boolean;canViewEmployees:boolean;canSelectAccounts:boolean;
 canSelectRoles:boolean;canViewPrivate:boolean;canManagePrivate:boolean;canConfigureReviews:boolean;canConfigureAttendance:boolean;canManageLeave?:boolean;canReviewLeave?:boolean;canCorrect?:boolean;canReviewCorrection?:boolean;canViewStaff?:boolean;canManageChanges?:boolean;canReviewChanges?:boolean;canManageDocuments?:boolean;canReviewDocuments?:boolean;canApproveTemplates?:boolean;canManageAppraisals?:boolean;canIssueDocuments?:boolean;canRevokeDocuments?:boolean;canViewAllowances?:boolean;canRequestAllowances?:boolean;canUploadAllowanceBill?:boolean;
 onExit:()=>void;onExpired:()=>void
}){
 const [allowancesOpen,setAllowancesOpen]=useState(false);
 const initialSection=canViewEmployees?"overview":"profile";
 const [section,setSection]=useState(initialSection),[visited,setVisited]=useState<string[]>([initialSection]);
 const scroll=useRef<React.ComponentRef<typeof ScrollView>>(null);
 const sections=[...(canViewEmployees?[{id:"overview",label:"HR Dashboard"}]:[]),{id:"profile",label:"My employment & allowances"},...((canView||canViewEmployees||canReview)?[{id:"employees",label:"Employees & enrollment"}]:[]),{id:"attendance",label:"Attendance & leave"},{id:"performance",label:"Performance"},{id:"changes",label:"Employment changes"},{id:"documents",label:"Letters & ID cards"}];
 const active=sections.some(s=>s.id===section)?section:"profile";
 const choose=(id:string)=>{setSection(id);setVisited(v=>v.includes(id)?v:[...v,id]);scroll.current?.scrollTo({y:0,animated:false});};
 const seen=(id:string)=>visited.includes(id)||active===id;
 const display=(id:string)=>({display:active===id?"flex" as const:"none" as const,gap:12});
 const [apps,setApps]=useState<Application[]>([]);
 const [branches,setBranches]=useState<Option[]>([]);
 const [departments,setDepartments]=useState<Option[]>([]);
 const [managers,setManagers]=useState<Option[]>([]);
 const [accounts,setAccounts]=useState<Option[]>([]);
 const [roles,setRoles]=useState<RoleOption[]>([]);
 const [selected,setSelected]=useState<Application|null>(null);
 const [draft,setDraft]=useState<Draft>(blank);
 const [key,setKey]=useState<string|null>(null);
 const [uncertain,setUncertain]=useState(false);
 const jumpEvidence=useRef(false);
 const [status,setStatus]=useState("");
 const [error,setError]=useState("");
 const [loading,setLoading]=useState(true),[saving,setSaving]=useState(false);
 const [self,setSelf]=useState<{status:string;name?:string;designation?:string;
   branch?:string;employeeReference?:string;message?:string}|null>(null);
 const [next,setNext]=useState<number|null>(null);
 const [focus,setFocus]=useState<Application|null>(null);
 const enrollmentRead=useRef(0);const [enrollmentLoading,setEnrollmentLoading]=useState(false);
 const [verifiedFiles,setVerifiedFiles]=useState<HrFile[]>([]);
 const [review,setReview]=useState<{status:string;caseRef:string|null;reference:string|null}|null>(null);
 const [pendingLink,setPendingLink]=useState<{pending:boolean;applicationRef?:string;
  name?:string;designation?:string}|null>(null);
 const [staff,setStaff]=useState<Array<{reference:string;name:string;designation:string;
  branch:string;status:string;department?:string|null;employmentType?:string;hireDate?:string;state?:string|null;district?:string|null;roleName?:string|null;roleAreaLevel?:string|null}>>([]);
 const [staffError,setStaffError]=useState("");
 const staffRead=useRef(0);const [staffLoading,setStaffLoading]=useState(false);
 const [employeeDetail,setEmployeeDetail]=useState<{reference:string;name:string;
  designation:string;employmentType:string;branch:string;department:string|null;
  manager:string|null;status:string;effectiveFrom:string;effectiveTo:string|null}|null>(null);
 const [detailBusy,setDetailBusy]=useState(false);
 const summarySequence=useRef(0),leaveSequence=useRef(0),birthdaySequence=useRef(0);
 const [birthdays,setBirthdays]=useState<{name:string;date:string}[]|null>(null),[birthdayBusy,setBirthdayBusy]=useState(false),[birthdayError,setBirthdayError]=useState(""),[birthdayOffset,setBirthdayOffset]=useState(0),[birthdayMore,setBirthdayMore]=useState(false);
 const loadBirthdays=async(offset=0)=>{if(!canView||!canViewPrivate||!canViewEmployees)return;const read=++birthdaySequence.current;setBirthdays(null);setBirthdayBusy(true);setBirthdayError("");setBirthdayMore(false);try{const v=await api(token,"private/birthdays?offset="+offset);if(!v||typeof v!=="object"||!("items" in v)||!Array.isArray(v.items))throw Error("Protected birthday overview unavailable.");if(read===birthdaySequence.current){setBirthdays(v.items);setBirthdayOffset(offset);setBirthdayMore("hasMore" in v&&v.hasMore===true);}}catch(e){if(read===birthdaySequence.current)setBirthdayError(e instanceof Error?e.message:"Birthday overview unavailable.");}finally{if(read===birthdaySequence.current)setBirthdayBusy(false);}};
 useEffect(()=>{setBirthdays(null);setBirthdayError("");setBirthdayBusy(false);return()=>{birthdaySequence.current++;};},[token,active,canViewPrivate,canView,canViewEmployees]);
 const [recentLeave,setRecentLeave]=useState<{reference:string;employeeName:string;leaveType:string;startDate:string;endDate:string;days:number;status:string}[]|null>(null),[recentLeaveError,setRecentLeaveError]=useState("");
 const loadRecentLeave=async()=>{const read=++leaveSequence.current;setRecentLeave(null);setRecentLeaveError("");if(!canReviewLeave)return;try{const value=await api(token,"leave-reviews?status=ALL&offset=0");if(!value||typeof value!=="object"||!("items" in value)||!Array.isArray(value.items))throw Error("Recent leave requests unavailable.");if(read===leaveSequence.current)setRecentLeave(value.items.slice(0,5));}catch(e){if(read===leaveSequence.current)setRecentLeaveError(e instanceof Error?e.message:"Recent leave requests unavailable.");}};
 useEffect(()=>{if(active==="overview"&&canReviewLeave)void loadRecentLeave();else{setRecentLeave(null);setRecentLeaveError("");}return()=>{leaveSequence.current++;};},[token,active,canReviewLeave]);
 const [summaryBusy,setSummaryBusy]=useState(false);
 const [summaryError,setSummaryError]=useState("");
 const [headcounts,setHeadcounts]=useState<{total:number;statuses:Record<string,number>;newJoinersThisMonth:number;departments:{label:string;count:number}[];joiners:{month:string;count:number}[];anniversaries?:{name:string;date:string;years:number}[];attendance:{onApprovedLeaveToday:number;employeesWithPendingLeave:number;daily?:{label:string;count:number}[];monthly?:{recordedWorkingDays:number;presentDays:number;absentDays:number;leaveDays:number;recordedAttendanceRate:number|null}|null}|null}|null>(null);
 const [empBranches,setEmpBranches]=useState<Option[]>([]);
 const [empDepartments,setEmpDepartments]=useState<Option[]>([]);
 const emptyEmployeeFilter={q:"",status:"ALL",branch:"",department:"",state:"",district:"",role:"",employeeCode:"",designation:"",employmentType:"",joinedFrom:"",joinedTo:""};
 const [empFilter,setEmpFilter]=useState(emptyEmployeeFilter);
 const [appliedEmployeeFilter,setAppliedEmployeeFilter]=useState(emptyEmployeeFilter);
 const detailRead=useRef(0);
 const [empOffset,setEmpOffset]=useState(0);
 const [empMore,setEmpMore]=useState(false);
 const enrollKeys=useRef(new Map<string,string>());
 const failure=useCallback((e:unknown)=>{
  if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
  setError(e instanceof Error?e.message:"Unable to confirm employee records.");
 },[onExpired]);
 const load=useCallback(async(offset=0)=>{
  setLoading(true);setError("");
  try{
   const own=await api(token,"me");
   if(own&&typeof own==="object"&&"status" in own)
    setSelf(own as {status:string;name?:string;designation?:string;branch?:string;message?:string});
   if(canView){
    const [records,opts]=await Promise.all([
     api(token,"applications?offset="+offset),api(token,"branch-options")]);
    if(!records||typeof records!=="object"||!("items" in records)||
      !Array.isArray(records.items)||!opts||typeof opts!=="object"||
      !("items" in opts)||!Array.isArray(opts.items))
      throw Error("Foundation employee data could not be verified.");
    const items=records.items as Application[];
    if(offset===0)setApps(items);
    else setApps(old=>{
     const known=new Set(old.map(a=>a.applicationRef));
     return [...old,...items.filter(a=>!known.has(a.applicationRef))];
    });
    setBranches(opts.items as Option[]);
    setNext("hasMore" in records&&records.hasMore===true?offset+25:null);
   }
  }catch(e){
   // A network failure cannot be treated as a confirmed empty/last-known list.
   setApps([]);setBranches([]);setSelf(null);setNext(null);
   failure(e);
  }finally{setLoading(false);}
 },[token,canView,failure]);
 useEffect(()=>{void load(0);},[load]);
 useEffect(()=>{
  let active=true;
  setDepartments([]);setManagers([]);
  if(!draft.branchRef||!canView)return;
  void Promise.all([
   api(token,"departments?branch="+encodeURIComponent(draft.branchRef)),
   api(token,"managers?branch="+encodeURIComponent(draft.branchRef))
  ]).then(([d,m])=>{
   if(!active)return;
   if(d&&typeof d==="object"&&"items" in d&&Array.isArray(d.items))
    setDepartments(d.items as Option[]);
   if(m&&typeof m==="object"&&"items" in m&&Array.isArray(m.items))
    setManagers(m.items as Option[]);
  }).catch(e=>{if(active)failure(e);});
  return()=>{active=false;};
 },[token,canView,draft.branchRef,failure]);
 useEffect(()=>{
  if(!canManage||!canSelectAccounts)return;
  let live=true;
  void api(token,"account-options?search=").then(value=>{
   if(live&&value&&typeof value==="object"&&"items" in value&&Array.isArray(value.items))
    setAccounts(value.items as Option[]);
  }).catch(e=>{if(live){setAccounts([]);failure(e);}});
  return()=>{live=false;};
 },[token,canManage,canSelectAccounts,failure]);
 useEffect(()=>{
  if(!canManage||!canSelectRoles)return;
  let active=true;
  void api(token,"role-options?search=").then(value=>{
   if(active&&value&&typeof value==="object"&&"options" in value&&
      Array.isArray(value.options))
    setRoles(value.options as RoleOption[]);
  }).catch(e=>{if(active){setRoles([]);failure(e);}});
  return()=>{active=false;};
 },[token,canManage,canSelectRoles,failure]);
 const change=(field:keyof Draft,value:string)=>{
  if(saving||uncertain)return;
  setDraft(old=>({...old,[field]:value,
   ...(field==="branchRef"?{departmentRef:"",managerRef:""}:{})}));
  setKey(null);setStatus("");setError("");
 };
 const edit=(item:Application)=>{
  if(!canManage||saving||uncertain||!["DRAFT","RETURNED"].includes(item.status))return;
  setSelected(item);
  setDraft({name:item.name,designation:item.designation,employmentType:item.employmentType,
   branchRef:item.branchRef,departmentRef:item.departmentRef??"",
   managerRef:item.managerRef??"",roleRef:item.roleRef??"",
   accountRef:item.accountRef??"",hireDate:item.hireDate});
  setKey(null);setStatus("");setError("");
 };
 const reset=()=>{
  setSelected(null);setDraft(blank());setKey(null);setUncertain(false);
 };
 const save=async()=>{
  if(!canManage||saving)return;
  if(!draft.name.trim()||!draft.designation.trim()||
    !draft.branchRef||!draft.hireDate){
   setError("Enter the required employee details, active branch and joining date.");
   return;
  }
  const requestKey=key??Crypto.randomUUID();
  setKey(requestKey);setSaving(true);setError("");setStatus("");
  const body={requestKey,name:draft.name,designation:draft.designation,
   employmentType:draft.employmentType,branchRef:draft.branchRef,
   departmentRef:draft.departmentRef||null,managerRef:draft.managerRef||null,
   hireDate:draft.hireDate,accountRef:draft.accountRef||null,
   roleRef:draft.roleRef||null,
   ...(selected?{expectedRevision:selected.revision}:{})};
  try{
   const result=await api(token,selected?"applications/"+selected.applicationRef:"applications",
    selected?"PATCH":"POST",body);
   if(!result||typeof result!=="object"||!("applicationRef" in result)||typeof result.applicationRef!=="string")throw Error("Save confirmation unavailable.");
   const ref=result.applicationRef;
   reset();await load(0);
   try{const current=await api(token,"applications/"+encodeURIComponent(ref)) as Application;
    if(current.applicationRef!==ref||!Number.isInteger(current.revision)||!current.reference)throw Error("Current application unavailable.");
    await openSource(current);setStatus("Saved "+current.reference+". Complete private details and evidence, then submit.");
   }catch(e){if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();setStatus("Draft saved. Refresh applications and open the original record to continue.");}
  }catch(e){const known=!uncertain&&e&&typeof e==="object"&&"status" in e&&typeof e.status==="number"&&e.status>=400&&e.status<500;setUncertain(!known);if(known)setKey(null);failure(e);}
  finally{setSaving(false);}
 };
 const openSource=async(app:Application)=>{
  const read=++enrollmentRead.current;setEnrollmentLoading(true);jumpEvidence.current=true;setFocus({...app,summary:undefined});setReview(null);setVerifiedFiles([]);
  setError("");setStatus("");
  try{
   const [detail,value]=await Promise.all([api(token,"applications/"+app.applicationRef),api(token,"applications/"+app.applicationRef+"/review")]);
   if(read!==enrollmentRead.current)return;
   if(!detail||typeof detail!=="object"||!("applicationRef" in detail)||detail.applicationRef!==app.applicationRef||!("summary" in detail)||!detail.summary)throw Error("Enrollment summary cannot be confirmed.");
   setFocus(detail as Application);
   if(!value||typeof value!=="object"||!("status" in value)||
     typeof value.status!=="string")
    throw Error("Original enrollment review cannot be confirmed.");
   setReview(value as {status:string;caseRef:string|null;reference:string|null});
  }catch(e){if(read===enrollmentRead.current)failure(e);}
  finally{if(read===enrollmentRead.current)setEnrollmentLoading(false);}
 };
 const submit=async(app:Application)=>{
  if(!canManage||saving)return;
  if(verifiedFiles.filter(f=>f.cleanVerified&&f.sourceVersion===app.revision&&
    f.classification==="HR_IDENTITY_PROOF").length!==1){
   setError("Exactly one current scanner-verified identity proof is required.");
   return;
  }
  const requestKey=enrollKeys.current.get(app.applicationRef)??Crypto.randomUUID();
  enrollKeys.current.set(app.applicationRef,requestKey);
  setSaving(true);setError("");setStatus("");
  try{
   // Re-attest original CG19 file state at submit time, not a remembered UI flag.
   const scan=await identityRequest("/api/documents/hr/applications/"+
    encodeURIComponent(app.applicationRef),{
    headers:{Authorization:"Bearer "+token},cache:"no-store"});
   if(scan.status===401){onExpired();return;}
   if(!scan.ok)throw Error("Original secure documents cannot be verified.");
   const files:unknown=await scan.json();
   if(!files||typeof files!=="object"||!("files" in files)||
     !Array.isArray(files.files))throw Error("Original secure evidence list unavailable.");
   const proof=(files.files as HrFile[]).filter(x=>
    x.cleanVerified&&x.sourceVersion===app.revision);
   if(proof.filter(x=>x.classification==="HR_IDENTITY_PROOF").length!==1)
    throw Error("One current scanner-verified identity proof is required.");
   const result=await api(token,"applications/"+app.applicationRef+"/submit","POST",{
    requestKey,expectedRevision:app.revision,
    files:proof.map(x=>({fileRef:x.fileRef,fileVersion:x.fileVersion,
      classification:x.classification}))});
   if(!result||typeof result!=="object"||!("reference" in result))
    throw Error("Original submission was not confirmed.");
   enrollKeys.current.delete(app.applicationRef);
   setStatus("Original enrollment sent for independent approval. Not active.");
   setFocus(null);setReview(null);await load(0);
  }catch(e){failure(e);}
  finally{setSaving(false);}
 };
 const finalize=async(app:Application)=>{
  if(!canManage||saving)return;
  setSaving(true);setError("");setStatus("");
  try{
   const state=await api(token,"applications/"+app.applicationRef+"/review");
   if(!state||typeof state!=="object"||!("status" in state)||
     state.status!=="PENDING_OWNER"||!("caseRef" in state)||
     typeof state.caseRef!=="string")
    throw Error("Original independent employee approval is not confirmed.");
   const value=await api(token,"applications/"+app.applicationRef+"/finalize","POST",{
    caseRef:state.caseRef});
   if(!value||typeof value!=="object"||!("reference" in value))
    throw Error("Original employee activation cannot be confirmed.");
   setFocus(null);setReview(null);await load(0);
   setStatus("Approved employment confirmed. CG-01 login access remains separate.");
  }catch(e){failure(e);}
  finally{setSaving(false);}
 };
 const loadPending=async()=>{
  try{
   const value=await api(token,"my-pending-link");
   if(value&&typeof value==="object"&&"pending" in value)
    setPendingLink(value as typeof pendingLink);
   else setPendingLink(null);
  }catch(e){setPendingLink(null);failure(e);}
 };
 const acceptLink=async()=>{
  if(!pendingLink?.pending||!pendingLink.applicationRef||saving)return;
  setSaving(true);setError("");
  try{
   const value=await api(token,"my-link/accept","POST",{
    applicationRef:pendingLink.applicationRef});
   if(!value||typeof value!=="object"||!("status" in value)||
     value.status!=="ACTIVE")throw Error("Employee account acceptance not confirmed.");
   setPendingLink(null);
   await load(0);
   setStatus("Your existing staff account is now linked to your approved employment.");
  }catch(e){failure(e);}finally{setSaving(false);}
 };
 const viewEmployee=async(reference:string)=>{
  if(detailBusy)return;
  const generation=++detailRead.current;
  setDetailBusy(true);setStaffError("");setEmployeeDetail(null);
  try{
   const value=await api(token,"employees/"+encodeURIComponent(reference));
   if(!value||typeof value!=="object"||!("reference" in value)||
     !("name" in value)||typeof value.name!=="string")
    throw Error("Original employee details cannot be verified.");
   if(generation===detailRead.current&&value.reference===reference)setEmployeeDetail(value as NonNullable<typeof employeeDetail>);
  }catch(e){if(generation===detailRead.current)failure(e);}
  finally{if(generation===detailRead.current)setDetailBusy(false);}
 };
 const loadHeadcounts=async()=>{
  if(!canViewEmployees)return;
  const read=++summarySequence.current;
  setSummaryError("");setSummaryBusy(true);setHeadcounts(null);
  try{
   const value=await api(token,"summary");
   if(!value||typeof value!=="object"||!("statuses" in value)||
    !("total" in value)||typeof value.total!=="number"||!("newJoinersThisMonth" in value)||typeof value.newJoinersThisMonth!=="number"||!("attendance" in value)||
    !("departments" in value)||!Array.isArray(value.departments)||!("joiners" in value)||!Array.isArray(value.joiners))
    throw Error("Original employee summary unavailable.");
   if(read===summarySequence.current)setHeadcounts(value as NonNullable<typeof headcounts>);
  }catch(e){if(read===summarySequence.current){setHeadcounts(null);setSummaryError(e instanceof Error?e.message:"HR dashboard unavailable.");failure(e);}}
  finally{if(read===summarySequence.current)setSummaryBusy(false);}
 };
 useEffect(()=>{if(canViewEmployees&&(active==="overview"||active==="employees"))void loadHeadcounts();else{setHeadcounts(null);setSummaryBusy(false);setSummaryError("");}return()=>{summarySequence.current++;};},[token,canViewEmployees,active]);
 const loadStaff=async(page=0,filters=appliedEmployeeFilter)=>{
  if(!canViewEmployees)return;
  const seq=++staffRead.current;++detailRead.current;setDetailBusy(false);setStaffError("");setStaffLoading(true);setStaff([]);setEmpMore(false);setEmployeeDetail(null);
  try{
   const opts=new URLSearchParams({offset:String(page),status:filters.status,q:filters.q.trim()});
   for(const key of ["branch","department","state","district","employeeCode","designation","employmentType","joinedFrom","joinedTo"] as const){if(filters[key].trim())opts.set(key,filters[key].trim());}
   if(canSelectRoles&&filters.role.trim())opts.set("role",filters.role.trim());
   const data=await api(token,"employees?"+opts.toString());
   if(!data||typeof data!=="object"||!("items" in data)||
    !Array.isArray(data.items))throw Error("Original employee directory cannot be verified.");
   if(seq!==staffRead.current)return;
   setStaff(data.items as typeof staff);setAppliedEmployeeFilter(filters);
   setEmpMore("hasMore" in data&&data.hasMore===true);setEmpOffset(page);
  }catch(e){if(seq!==staffRead.current)return;setStaff([]);setEmpMore(false);
   setStaffError(e instanceof Error?e.message:"Employee directory unavailable.");if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();}
  finally{if(seq===staffRead.current)setStaffLoading(false);}
 };

 useEffect(()=>{if(canViewEmployees&&active==="employees"){setEmpFilter(emptyEmployeeFilter);void loadStaff(0,emptyEmployeeFilter);}else{setStaff([]);setEmployeeDetail(null);setStaffLoading(false);setDetailBusy(false);}return()=>{++staffRead.current;++detailRead.current;};},[token,canViewEmployees,canSelectRoles,active]);
 useEffect(()=>{
  if(!canViewEmployees)return;
  let active=true;
  void api(token,"employee-branches").then(x=>{
   if(active&&x&&typeof x==="object"&&"items" in x&&Array.isArray(x.items))
    setEmpBranches(x.items as Option[]);
  }).catch(e=>{if(active){setEmpBranches([]);failure(e);}});
  return()=>{active=false;};
 },[token,canViewEmployees,failure]);
 useEffect(()=>{
  if(!canViewEmployees||!empFilter.branch){setEmpDepartments([]);return;}
  let active=true;
  void api(token,"employee-departments?branch="+encodeURIComponent(empFilter.branch))
   .then(x=>{
    if(active&&x&&typeof x==="object"&&"items" in x&&Array.isArray(x.items))
     setEmpDepartments(x.items as Option[]);
   }).catch(e=>{if(active){setEmpDepartments([]);failure(e);}});
  return()=>{active=false;};
 },[token,canViewEmployees,empFilter.branch,failure]);
 const field=(label:string,value:string,onChange:(v:string)=>void,placeholder:string)=>(
  <View style={styles.field}>
   <Text style={styles.label}>{label}</Text>
   <TextInput accessibilityLabel={label} style={styles.input} value={value}
    onChangeText={onChange} placeholder={placeholder} placeholderTextColor="#94A3B8"
    autoCapitalize={label==="Joining date"?"none":"words"}/>
  </View>
 );
 const allowanceEligible=canViewAllowances&&!!self&&["ACTIVE","PROBATION"].includes(self.status);
 const allowanceVisible=allowancesOpen&&allowanceEligible;
 return <View style={{flex:1}}>
 {allowanceEligible&&allowancesOpen&&<View style={{flex:1}}><FinanceExpenseClaimsScreen token={token} allowanceMode canView canCreate={canRequestAllowances} canUploadBill={canUploadAllowanceBill} onExit={()=>setAllowancesOpen(false)} onExpired={onExpired}/></View>}
 <ScrollView ref={scroll} style={[styles.page,allowanceVisible&&{display:"none"}]} accessibilityElementsHidden={allowanceVisible} importantForAccessibility={allowanceVisible?"no-hide-descendants":"auto"} keyboardShouldPersistTaps="handled"
  contentContainerStyle={styles.content}>
   <View style={styles.heading}>
    <Text style={styles.title}>Human Resources</Text>
    <Pressable accessibilityRole="button" onPress={onExit} style={styles.outline}>
     <Text style={styles.outlineText}>Back</Text></Pressable>
   </View>
   <View style={styles.choices} accessibilityLabel="Human resources workflows">{sections.map(s=><Pressable key={s.id} accessibilityRole="button" accessibilityState={{selected:active===s.id}} onPress={()=>choose(s.id)} style={[styles.chip,{minHeight:44,justifyContent:"center"},active===s.id&&{backgroundColor:theme.primary,borderColor:theme.primary}]}><Text style={active===s.id?styles.selectedText:styles.chipText}>{s.label}</Text></Pressable>)}</View>
   {loading&&<ActivityIndicator accessibilityLabel="Loading employee records"/>}
   {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
   {!!status&&<Text style={styles.success}>{status}</Text>}
   {seen("overview")&&canViewEmployees&&<View style={display("overview")}>
    <View style={styles.heading}><Text style={styles.h2}>HR Dashboard</Text><Pressable accessibilityRole="button" onPress={()=>{void loadHeadcounts();void loadRecentLeave();}} disabled={summaryBusy} accessibilityState={{disabled:summaryBusy}} style={styles.outline}><Text style={styles.outlineText}>Refresh</Text></Pressable></View>
    <Text style={styles.muted}>Current employee statistics for your permitted branches.</Text>
    {summaryBusy&&<ActivityIndicator accessibilityLabel="Loading HR dashboard"/>}{!!summaryError&&<Text accessibilityRole="alert" style={styles.error}>{summaryError}</Text>}
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:10}}>{[
     {label:"Total employees",value:headcounts?.total},{label:"Active employees",value:headcounts?.statuses.ACTIVE},
     {label:"On probation",value:headcounts?.statuses.PROBATION},{label:"Pending access",value:headcounts?.statuses.PENDING_ACCESS},
     {label:"New joiners this month",value:headcounts?.newJoinersThisMonth},{label:"Exited employees",value:headcounts?.statuses.EXITED},
     ...(headcounts?.attendance?[{label:"On approved leave today",value:headcounts.attendance.onApprovedLeaveToday},{label:"Employees with pending leave",value:headcounts.attendance.employeesWithPendingLeave}]:[])
    ].map(x=><View key={x.label} style={[styles.card,{flexBasis:"46%",flexGrow:1,minWidth:130,padding:13,borderRadius:12}]}><Text style={styles.muted}>{x.label}</Text><Text style={styles.title}>{x.value??"—"}</Text></View>)}</View>
    {headcounts&&<View style={styles.card}><Text style={styles.h2}>Employees by status</Text>{Object.entries(headcounts.statuses).map(([key,count])=><View key={key} style={{gap:5}}><View style={styles.heading}><Text style={styles.label}>{title(key)}</Text><Text style={styles.label}>{count}</Text></View><View accessibilityLabel={title(key)+" "+count+" of "+headcounts.total} style={{height:8,backgroundColor:theme.selectedSurface,borderRadius:8,overflow:"hidden"}}><View style={{height:8,width:(headcounts.total?Math.min(100,100*count/headcounts.total):0)+"%" as `${number}%`,backgroundColor:({ACTIVE:theme.primary,PROBATION:roleColor("green"),PENDING_ACCESS:roleColor("amber"),ON_HOLD:roleColor("violet"),EXITED:theme.error} as Record<string,string>)[key]??theme.mutedText}}/></View></View>)}</View>}
    {headcounts&&<View style={styles.card}><Text style={styles.h2}>Current employees by department</Text>{headcounts.departments.length===0?<Text style={styles.muted}>No current employees in permitted branches.</Text>:headcounts.departments.map((x,i)=><View key={i} style={{gap:5}}><View style={styles.heading}><Text style={[styles.label,{flex:1}]}>{x.label}</Text><Text style={styles.label}>{x.count}</Text></View><View style={{height:8,backgroundColor:theme.selectedSurface,borderRadius:8,overflow:"hidden"}}><View style={{height:8,width:(100*x.count/Math.max(1,headcounts.departments.reduce((sum,v)=>sum+v.count,0)))+"%" as `${number}%`,backgroundColor:theme.primary}}/></View></View>)}</View>}
    {headcounts&&<View style={styles.card}><Text style={styles.h2}>Joining trend</Text><Text style={styles.muted}>Joining month of employees currently in your permitted branches · last six months</Text>{headcounts.joiners.length===0?<Text style={styles.muted}>No employee data available.</Text>:headcounts.joiners.map(x=><View key={x.month} style={{gap:5}}><View style={styles.heading}><Text style={styles.label}>{x.month}</Text><Text style={styles.label}>{x.count}</Text></View><View style={{height:8,backgroundColor:theme.selectedSurface,borderRadius:8,overflow:"hidden"}}><View style={{height:8,width:(100*x.count/Math.max(1,...headcounts.joiners.map(v=>v.count)))+"%" as `${number}%`,backgroundColor:theme.primary}}/></View></View>)}</View>}
    {headcounts?.attendance?.monthly&&<View style={styles.card}><Text style={styles.h2}>Attendance overview · this month</Text><Text style={styles.muted}>Recorded working days for current assignments only; unrecorded days excluded.</Text><View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{[{label:"Recorded working days",value:headcounts.attendance.monthly.recordedWorkingDays},{label:"Present days",value:headcounts.attendance.monthly.presentDays},{label:"Absent days",value:headcounts.attendance.monthly.absentDays},{label:"Leave days",value:headcounts.attendance.monthly.leaveDays},{label:"Recorded attendance rate",value:headcounts.attendance.monthly.recordedAttendanceRate===null?"—":headcounts.attendance.monthly.recordedAttendanceRate+"%"}].map(x=><View key={x.label} style={[styles.card,{flexBasis:"46%",flexGrow:1,padding:10}]}><Text style={styles.muted}>{x.label}</Text><Text style={styles.h2}>{x.value}</Text></View>)}</View></View>}
    {headcounts?.attendance&&<View style={styles.card}><Text style={styles.h2}>Today’s attendance</Text><Text style={styles.muted}>Current employees · each shift’s local date. No record is not an absence.</Text>{headcounts.attendance.daily?.length?<View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>{headcounts.attendance.daily.map(x=><View key={x.label} style={[styles.card,{flexBasis:"46%",flexGrow:1,padding:10}]}><Text style={styles.muted}>{x.label==="NOT_RECORDED"?"Not recorded":title(x.label)}</Text><Text style={styles.h2}>{x.count}</Text></View>)}</View>:<Text style={styles.muted}>No attendance records available for your current scope.</Text>}<Pressable accessibilityRole="button" style={styles.outline} onPress={()=>choose("attendance")}><Text style={styles.outlineText}>Open attendance sheet</Text></Pressable></View>}
    {canReviewLeave&&<View style={styles.card}><Text style={styles.h2}>Recent leave requests</Text>{recentLeaveError?<Text accessibilityRole="alert" style={styles.error}>{recentLeaveError}</Text>:recentLeave===null?<ActivityIndicator accessibilityLabel="Loading recent leave"/>:recentLeave.length===0?<Text style={styles.muted}>No leave requests in your permitted scope.</Text>:recentLeave.map(x=><View key={x.reference} style={{borderTopWidth:1,borderColor:theme.border,paddingVertical:8,gap:4}}><Text style={styles.label}>{x.employeeName} · {x.leaveType}</Text><Text style={styles.muted}>{x.startDate} – {x.endDate} · {x.days} days</Text><Text style={styles.muted}>{x.reference} · {title(x.status)}</Text></View>)}<Pressable accessibilityRole="button" style={styles.outline} onPress={()=>choose("attendance")}><Text style={styles.outlineText}>View leave management</Text></Pressable></View>}
    {headcounts&&<View style={styles.card}><Text style={styles.h2}>Work anniversaries</Text><Text style={styles.muted}>Next 30 days · up to 20 upcoming</Text>{headcounts.anniversaries?.length?headcounts.anniversaries.map((x,i)=><View key={i} style={styles.heading}><Text style={[styles.label,{flex:1}]}>{x.name}</Text><Text>{x.date} · {x.years} year(s)</Text></View>):<Text>No upcoming work anniversaries.</Text>}</View>}
    {canViewPrivate&&canView&&<View style={styles.card}><Text style={styles.h2}>Upcoming birthdays</Text><Text style={styles.muted}>Next 30 days · protected private read. Birth year is not shown.</Text><Pressable accessibilityRole="button" style={styles.outline} disabled={birthdayBusy} onPress={()=>void loadBirthdays(0)}><Text style={styles.outlineText}>{birthdayBusy?"Loading…":"Show protected birthday overview"}</Text></Pressable>{!!birthdayError&&<Text accessibilityRole="alert" style={styles.error}>{birthdayError}</Text>}{birthdays!==null&&<>{birthdays.length?birthdays.map((x,i)=><Text key={i}>{x.name} · {x.date.slice(5)}</Text>):<Text>No birthdays on this page.</Text>}<View style={styles.choices}>{birthdayOffset>0&&<Pressable style={styles.outline} disabled={birthdayBusy} onPress={()=>void loadBirthdays(Math.max(0,birthdayOffset-250))}><Text style={styles.outlineText}>Previous</Text></Pressable>}{birthdayMore&&<Pressable style={styles.outline} disabled={birthdayBusy} onPress={()=>void loadBirthdays(birthdayOffset+250)}><Text style={styles.outlineText}>Next</Text></Pressable>}</View></>}</View>}
    <View style={styles.card}><Text style={styles.h2}>Quick actions</Text><View style={{flexDirection:"row",flexWrap:"wrap",gap:10}}>{[{id:"employees",label:canManage&&canView?"Add employee / employee directory":"Employee directory"},{id:"attendance",label:"Attendance & leave"},{id:"documents",label:"Letters & ID cards"},{id:"performance",label:"Performance"},{id:"profile",label:"My employment & allowances"}].filter(x=>sections.some(s=>s.id===x.id)).map(x=><Pressable key={x.id} accessibilityRole="button" onPress={()=>choose(x.id)} style={[styles.outline,{minHeight:60,justifyContent:"center",flexBasis:"46%",flexGrow:1,minWidth:130,backgroundColor:theme.selectedSurface}]}><Text style={[styles.outlineText,{color:theme.primary}]}>{x.label}</Text></Pressable>)}</View></View>
   </View>}
   {seen("profile")&&<View style={display("profile")}>
   <View style={styles.card}>
    <Text style={styles.h2}>My employment</Text>
    {self?.status==="NOT_LINKED"?
      <Text style={styles.muted}>{self.message??"No approved employee profile linked."}</Text>:
      self?<View>
       <Text style={styles.label}>{self.name??"Employee"}</Text>
       <Text style={styles.muted}>{self.designation??""} · {self.branch??""}</Text>
       <Text style={styles.muted}>Current status: {title(self.status)}</Text>
      </View>:
      <Text style={styles.muted}>Profile unavailable until your session is verified.</Text>}
   </View>
   {canViewAllowances&&self&&["ACTIVE","PROBATION"].includes(self.status)&&<Pressable accessibilityRole="button" style={styles.outline} onPress={()=>setAllowancesOpen(true)}><Text style={styles.outlineText}>My Allowances</Text></Pressable>}
   <NativeHrBioConsent token={token} onExpired={onExpired}/>
   {pendingLink?.pending&&<View style={styles.card}>
    <Text style={styles.h2}>Accept approved employment</Text>
    <Text style={styles.muted}>{pendingLink.name} · {pendingLink.designation}
      {" — "}You must confirm this existing staff login belongs to you.
      No new role or privilege will be granted.</Text>
    <Pressable accessibilityRole="button" onPress={()=>void acceptLink()}
      disabled={saving} style={styles.primary}>
      <Text style={styles.primaryText}>Accept my employee account link</Text>
    </Pressable>
   </View>}
   <Pressable accessibilityRole="button" onPress={()=>void loadPending()}
     style={styles.outline}><Text style={styles.outlineText}>
      Check my pending account acceptance</Text></Pressable>

   </View>}
   {seen("performance")&&<View style={display("performance")}><NativeHrMyAppraisals token={token} onExpired={onExpired}/>{canManageAppraisals&&<NativeHrAppraisalWorkspace token={token} onExpired={onExpired}/>}</View>}
   {seen("documents")&&<View style={display("documents")}>
   <NativeHrDocuments token={token} onExpired={onExpired} mode="own"/>
   {canManageDocuments&&<NativeHrDocuments token={token} onExpired={onExpired} mode="manage" canIssue={canIssueDocuments} canApproveTemplate={canApproveTemplates} canRevoke={canRevokeDocuments}/>}
   {canReviewDocuments&&<NativeHrDocuments token={token} onExpired={onExpired} mode="review"/>}
   </View>}
   {seen("changes")&&<View style={display("changes")}>
   <NativeHrEmploymentChanges token={token} mode="own" onExpired={onExpired}/>
   {canManageChanges&&<NativeHrEmploymentChanges token={token} mode="manage" canSelectRoles={canSelectRoles} onExpired={onExpired}/>}
   {canReviewChanges&&<NativeHrEmploymentChanges token={token} mode="review" onExpired={onExpired}/>}
   </View>}
   {seen("attendance")&&<View style={display("attendance")}>
   <NativeHrAttendance token={token} onExpired={onExpired}
     canConfigure={canConfigureAttendance} canManageLeave={canManageLeave} canReviewLeave={canReviewLeave} canCorrect={canCorrect} canReviewCorrection={canReviewCorrection} canViewStaff={canViewStaff}/>
   </View>}
   {seen("employees")&&<View style={display("employees")}>
   {focus&&canManage&&<View style={styles.card} onLayout={()=>{if(jumpEvidence.current){jumpEvidence.current=false;scroll.current?.scrollTo({y:0,animated:false});}}}>
    <Text style={styles.h2}>Original enrollment — {focus.name}</Text>
    {enrollmentLoading&&<ActivityIndicator accessibilityLabel="Confirming registration details"/>}
    {focus.summary&&<View style={styles.card}><Text style={styles.h2}>Registration summary</Text>{[["Application",focus.reference],["Employee",focus.name],["Designation",focus.designation],["Employment type",title(focus.employmentType)],["Foundation branch",focus.summary.branch],["Department",focus.summary.department??"Not assigned"],["Reporting manager",focus.summary.manager??"Not assigned"],["Joining date",focus.hireDate],["Application status",title(focus.status)]].map(([label,value])=><View key={label}><Text style={styles.muted}>{label}</Text><Text style={styles.label}>{value}</Text></View>)}</View>}
    {canViewPrivate&&<NativeHrPrivate key={focus.applicationRef+"-"+token}
      token={token} applicationRef={focus.applicationRef}
      canManage={canManagePrivate&&["DRAFT","RETURNED"].includes(focus.status)}
      onExpired={onExpired}/>}
    {review&&<Text style={styles.muted}>
      {review.reference??"Not submitted"} · {title(review.status)}</Text>}
    {["DRAFT","RETURNED"].includes(focus.status)&&<>
      <NativeHrEvidence token={token} applicationRef={focus.applicationRef}
        revision={focus.revision} onExpired={onExpired} onFiles={setVerifiedFiles}/>
      <Pressable accessibilityRole="button" disabled={saving||enrollmentLoading||!focus.summary||!review}
        onPress={()=>void submit(focus)} style={styles.primary}>
        <Text style={styles.primaryText}>Submit scanner-verified enrollment</Text>
      </Pressable>
    </>}
    {focus.status==="FINAL_APPROVED_PENDING_ACTIVATION"&&
     <Pressable accessibilityRole="button" disabled={saving||enrollmentLoading||!focus.summary||!review}
       style={styles.primary} onPress={()=>void finalize(focus)}>
       <Text style={styles.primaryText}>Activate independently approved employee</Text>
     </Pressable>}
    <Pressable accessibilityRole="button" style={styles.outline}
      disabled={saving} onPress={()=>{enrollmentRead.current++;setEnrollmentLoading(false);setFocus(null);setReview(null);}}>
      <Text style={styles.outlineText}>Close enrollment</Text>
    </Pressable>
   </View>}
   {canManage&&canView&&<View style={styles.card}>
    {uncertain&&<Text accessibilityRole="alert" style={styles.error}>The original save is uncertain. Retry it before changing the application.</Text>}
    <Text style={styles.h2}>{selected?"Edit employee registration":"Employee Registration"}</Text>
    <Text style={styles.muted}>Registration → Protected details and documents → Independent approval → Activation. Actual review stages follow the configured approval process.</Text>
    <Text style={[styles.h2,{color:theme.primary}]}>Personal information</Text>
    {field("Employee name",draft.name,v=>change("name",v),"Employee name")}
    <Text style={[styles.h2,{color:theme.primary,borderTopWidth:1,borderColor:theme.border,paddingTop:12}]}>Employment details</Text>
    {field("Designation",draft.designation,v=>change("designation",v),"Role or designation")}
    <Text style={styles.label}>Employment type</Text>
    <View style={styles.choices}>{types.map(v=><Pressable key={v}
      accessibilityRole="button" accessibilityState={{selected:draft.employmentType===v}}
      style={[styles.chip,draft.employmentType===v&&styles.selected]}
      onPress={()=>change("employmentType",v)}>
      <Text style={draft.employmentType===v?styles.selectedText:styles.chipText}>{title(v)}</Text>
     </Pressable>)}</View>
    <Text style={styles.label}>Active Foundation branch</Text>
    {branches.length===0?<Text style={styles.muted}>No eligible branches available.</Text>:
      <View style={styles.choices}>{branches.map(opt=><Pressable key={opt.branchRef}
       accessibilityRole="button" accessibilityState={{selected:draft.branchRef===opt.branchRef}}
       style={[styles.chip,draft.branchRef===opt.branchRef&&styles.selected]}
       onPress={()=>change("branchRef",opt.branchRef??"")}>
       <Text style={draft.branchRef===opt.branchRef?styles.selectedText:styles.chipText}>
        {opt.label}</Text></Pressable>)}</View>}
    {!!draft.branchRef&&<Text style={styles.muted}>Verified Foundation branch location:
     {" "}{branches.find(x=>x.branchRef===draft.branchRef)?.geography||
     "Location unavailable from current branch source"}</Text>}
    {!!draft.branchRef&&<><Text style={styles.label}>Department (optional)</Text>
     <View style={styles.choices}><Pressable accessibilityRole="button"
       style={[styles.chip,!draft.departmentRef&&styles.selected]}
       onPress={()=>change("departmentRef","")}>
       <Text style={!draft.departmentRef?styles.selectedText:styles.chipText}>Not assigned</Text>
      </Pressable>
      {departments.map(opt=><Pressable key={opt.departmentRef}
       accessibilityRole="button" style={[styles.chip,draft.departmentRef===opt.departmentRef&&styles.selected]}
       onPress={()=>change("departmentRef",opt.departmentRef??"")}>
       <Text style={draft.departmentRef===opt.departmentRef?styles.selectedText:styles.chipText}>
        {opt.label}</Text>
       </Pressable>)}</View></>}
    {!!draft.branchRef&&<><Text style={styles.label}>Reporting manager (optional)</Text>
      <View style={styles.choices}>
       <Pressable accessibilityRole="button" style={[styles.chip,!draft.managerRef&&styles.selected]}
        onPress={()=>change("managerRef","")}>
        <Text style={!draft.managerRef?styles.selectedText:styles.chipText}>Not assigned</Text>
       </Pressable>
       {managers.map(x=><Pressable key={x.managerRef} accessibilityRole="button"
        accessibilityState={{selected:draft.managerRef===x.managerRef}}
        onPress={()=>change("managerRef",x.managerRef??"")}
        style={[styles.chip,draft.managerRef===x.managerRef&&styles.selected]}>
        <Text style={draft.managerRef===x.managerRef?styles.selectedText:styles.chipText}>
         {x.label}</Text></Pressable>)}
      </View></>}
    {field("Joining date",draft.hireDate,v=>change("hireDate",v),"YYYY-MM-DD")}
    {(canSelectAccounts||canSelectRoles)&&<Text style={[styles.h2,{color:theme.primary,borderTopWidth:1,borderColor:theme.border,paddingTop:12}]}>Account and role proposal</Text>}
    {canSelectAccounts&&<><Text style={styles.label}>Existing staff login (optional)</Text>
      <View style={styles.choices}>
       <Pressable accessibilityRole="button" style={[styles.chip,!draft.accountRef&&styles.selected]}
        onPress={()=>change("accountRef","")}>
        <Text style={!draft.accountRef?styles.selectedText:styles.chipText}>Employment only</Text>
       </Pressable>
       {accounts.map(x=><Pressable key={x.accountRef} accessibilityRole="button"
        accessibilityState={{selected:draft.accountRef===x.accountRef}}
        onPress={()=>change("accountRef",x.accountRef??"")}
        style={[styles.chip,draft.accountRef===x.accountRef&&styles.selected]}>
        <Text style={draft.accountRef===x.accountRef?styles.selectedText:styles.chipText}>
         {x.label}</Text></Pressable>)}
      </View></>}
    {canSelectRoles&&<><Text style={styles.label}>Proposed CG-01 role (does not grant login)</Text>
      <View style={styles.choices}>
       <Pressable accessibilityRole="button" style={[styles.chip,!draft.roleRef&&styles.selected]}
        onPress={()=>change("roleRef","")}>
        <Text style={!draft.roleRef?styles.selectedText:styles.chipText}>No role proposed</Text>
       </Pressable>
       {roles.map(r=><Pressable key={r.value} accessibilityRole="button"
        accessibilityState={{selected:draft.roleRef===r.value}}
        onPress={()=>change("roleRef",r.value)}
        style={[styles.chip,draft.roleRef===r.value&&styles.selected]}>
        <Text style={draft.roleRef===r.value?styles.selectedText:styles.chipText}>
         {r.label}</Text></Pressable>)}
      </View></>}
    <Pressable accessibilityRole="button" disabled={saving}
     style={[styles.primary,saving&&{opacity:.5}]} onPress={()=>void save()}>
     <Text style={styles.primaryText}>{saving?"Saving…":uncertain?"Retry original save":selected?"Update & continue":"Save & continue"}</Text>
    </Pressable>
    {selected&&<Pressable accessibilityRole="button" disabled={saving||uncertain} onPress={reset} style={styles.outline}>
      <Text style={styles.outlineText}>Cancel edit</Text></Pressable>}
   </View>}
   {canReview&&<NativeHrReviews token={token} canConfigure={canConfigureReviews} onExpired={onExpired}/>}
   {canView&&<View style={styles.card}>
    <View style={styles.heading}><Text style={styles.h2}>Employee applications</Text>
     <Pressable accessibilityRole="button" onPress={()=>void load(0)} style={styles.outline}>
      <Text style={styles.outlineText}>Refresh</Text>
     </Pressable></View>
    {apps.length===0?<Text style={styles.muted}>No applications in your permitted branches.</Text>:
     apps.map(item=><View key={item.applicationRef} style={styles.item}>
      <Text style={styles.label}>{item.name}</Text>
      <Text style={styles.muted}>{item.reference} · {item.designation}</Text>
      <Text style={styles.muted}>Status: {title(item.status)}</Text>
      {canManage&&<Pressable accessibilityRole="button"
        onPress={()=>void openSource(item)} style={styles.outline}>
        <Text style={styles.outlineText}>{["DRAFT","RETURNED"].includes(item.status)?
          "Manage private evidence":"Original review status"}</Text>
       </Pressable>}
      {canManage&&["DRAFT","RETURNED"].includes(item.status)&&
       <Pressable accessibilityRole="button" onPress={()=>edit(item)} style={styles.outline}>
        <Text style={styles.outlineText}>Edit draft</Text></Pressable>}
     </View>)}
    {next!==null&&<Pressable accessibilityRole="button" style={styles.outline}
     onPress={()=>void load(next)}>
     <Text style={styles.outlineText}>Load more</Text></Pressable>}
   </View>}
   {canViewEmployees&&<View style={styles.card}>
    <Text style={styles.h2}>Approved employee directory</Text>
    <Pressable accessibilityRole="button" onPress={()=>void loadHeadcounts()}
      style={styles.outline}><Text style={styles.outlineText}>
       Refresh actual employee headcount</Text></Pressable>
    {summaryBusy&&<ActivityIndicator accessibilityLabel="Loading directory totals"/>}{!!summaryError&&<Text accessibilityRole="alert" style={styles.error}>{summaryError}</Text>}
    {headcounts&&<View style={styles.choices}>
     {Object.entries(headcounts.statuses).map(([key,value])=>
       <View key={key} style={[styles.card,{flexBasis:"46%",flexGrow:1,padding:10}]}><Text style={styles.muted}>{title(key)}</Text><Text style={styles.h2}>{value}</Text></View>)}
     <Text style={styles.label}>Total: {headcounts.total}</Text>
     <Text style={styles.label}>New joiners this month: {headcounts.newJoinersThisMonth}</Text>
     {headcounts.attendance&&<><Text style={styles.muted}>On approved leave today: {headcounts.attendance.onApprovedLeaveToday}</Text>
      <Text style={styles.muted}>Employees with pending leave: {headcounts.attendance.employeesWithPendingLeave}</Text></>}
    </View>}
    {field("Search employees",empFilter.q,
      v=>setEmpFilter(x=>({...x,q:v.slice(0,80)})),"Name, employee ID or designation")}
    {field("Employee ID",empFilter.employeeCode,v=>setEmpFilter(x=>({...x,employeeCode:v.slice(0,100)})),"Employee ID")}
    {field("Designation",empFilter.designation,v=>setEmpFilter(x=>({...x,designation:v.slice(0,100)})),"Designation")}
    <Text style={styles.label}>Employment type</Text><View style={styles.choices}>{["","FULL_TIME","PART_TIME","CONTRACT","VOLUNTEER_STAFF"].map(v=><Pressable key={v||"all"} accessibilityRole="button" accessibilityState={{selected:empFilter.employmentType===v}} style={[styles.chip,empFilter.employmentType===v&&styles.selected]} onPress={()=>setEmpFilter(x=>({...x,employmentType:v}))}><Text style={empFilter.employmentType===v?styles.selectedText:styles.chipText}>{v?title(v):"All types"}</Text></Pressable>)}</View>
    {field("Joined from",empFilter.joinedFrom,v=>setEmpFilter(x=>({...x,joinedFrom:v.slice(0,10)})),"YYYY-MM-DD")}
    {field("Joined to",empFilter.joinedTo,v=>setEmpFilter(x=>({...x,joinedTo:v.slice(0,10)})),"YYYY-MM-DD")}
    <Text style={styles.label}>Employee status</Text>
    <View style={styles.choices}>
     {["ALL","ACTIVE","PROBATION","ON_HOLD","PENDING_ACCESS","EXITED"].map(v=>
      <Pressable key={v} accessibilityRole="button"
       accessibilityState={{selected:empFilter.status===v}}
       style={[styles.chip,empFilter.status===v&&styles.selected]}
       onPress={()=>setEmpFilter(x=>({...x,status:v}))}>
       <Text style={empFilter.status===v?styles.selectedText:styles.chipText}>
        {title(v)}</Text></Pressable>)}
    </View>
    <Text style={styles.label}>State</Text><View style={styles.choices}>{["",...Array.from(new Set(empBranches.flatMap(v=>v.state?[v.state]:[]))).sort()].map(v=><Pressable key={v||"all"} accessibilityRole="button" accessibilityState={{selected:empFilter.state===v}} style={[styles.chip,empFilter.state===v&&styles.selected]} onPress={()=>setEmpFilter(x=>({...x,state:v,district:"",branch:"",department:""}))}><Text style={empFilter.state===v?styles.selectedText:styles.chipText}>{v||"All permitted states"}</Text></Pressable>)}</View>
    <Text style={styles.label}>District</Text><View style={styles.choices}>{["",...Array.from(new Set(empBranches.filter(v=>!empFilter.state||v.state===empFilter.state).flatMap(v=>v.district?[v.district]:[]))).sort()].map(v=><Pressable key={v||"all"} accessibilityRole="button" accessibilityState={{selected:empFilter.district===v}} style={[styles.chip,empFilter.district===v&&styles.selected]} onPress={()=>setEmpFilter(x=>({...x,district:v,branch:"",department:""}))}><Text style={empFilter.district===v?styles.selectedText:styles.chipText}>{v||"All permitted districts"}</Text></Pressable>)}</View>
    {canSelectRoles&&field("Current assigned role",empFilter.role,v=>setEmpFilter(x=>({...x,role:v.slice(0,100)})),"Role name")}
    <Text style={styles.label}>Original Foundation branch</Text>
    <View style={styles.choices}>
      <Pressable accessibilityRole="button"
       style={[styles.chip,!empFilter.branch&&styles.selected]}
       onPress={()=>setEmpFilter(x=>({...x,branch:"",department:""}))}>
       <Text style={!empFilter.branch?styles.selectedText:styles.chipText}>
        All permitted</Text></Pressable>
      {empBranches.filter(v=>(!empFilter.state||v.state===empFilter.state)&&(!empFilter.district||v.district===empFilter.district)).map(v=><Pressable key={v.branchRef} accessibilityRole="button"
       style={[styles.chip,empFilter.branch===v.branchRef&&styles.selected]}
       onPress={()=>setEmpFilter(x=>({...x,branch:v.branchRef??"",department:""}))}>
       <Text style={empFilter.branch===v.branchRef?styles.selectedText:styles.chipText}>
        {v.label}</Text></Pressable>)}
    </View>
    {!!empFilter.branch&&<><Text style={styles.label}>Department</Text>
     <View style={styles.choices}><Pressable accessibilityRole="button"
      style={[styles.chip,!empFilter.department&&styles.selected]}
      onPress={()=>setEmpFilter(x=>({...x,department:""}))}>
      <Text style={!empFilter.department?styles.selectedText:styles.chipText}>
       All departments</Text></Pressable>
      {empDepartments.map(v=><Pressable key={v.departmentRef}
       accessibilityRole="button" onPress={()=>setEmpFilter(x=>({...x,department:v.departmentRef??""}))}
       style={[styles.chip,empFilter.department===v.departmentRef&&styles.selected]}>
       <Text style={empFilter.department===v.departmentRef?styles.selectedText:styles.chipText}>
        {v.label}</Text></Pressable>)}</View></>}
    <Pressable accessibilityRole="button" style={styles.primary}
      disabled={staffLoading} onPress={()=>void loadStaff(0,empFilter)}>
      <Text style={styles.primaryText}>Apply employee filters</Text>
    </Pressable>
    <Pressable accessibilityRole="button" disabled={staffLoading} style={styles.outline} onPress={()=>{setEmpFilter(emptyEmployeeFilter);void loadStaff(0,emptyEmployeeFilter);}}><Text style={styles.outlineText}>Clear all filters</Text></Pressable>
    {!!staffError&&<Text accessibilityRole="alert" style={styles.error}>{staffError}</Text>}
    {staffLoading&&<ActivityIndicator accessibilityLabel="Loading employee directory"/>}{!staffLoading&&!staffError&&!staff.length&&<Text style={styles.muted}>No employees match the filters.</Text>}
    {staff.map(item=><View key={item.reference} style={styles.item}>
      <Text style={styles.label}>{item.name} — {item.designation}</Text>
      <Text style={styles.muted}>{item.reference} · {item.branch} · {title(item.status)}</Text><Text style={styles.muted}>Department: {item.department??"Not assigned"} · Joined: {item.hireDate??"Not available"}</Text><Text style={styles.muted}>{[item.district,item.state,item.employmentType?title(item.employmentType):null].filter(Boolean).join(" · ")}</Text>{item.roleName&&<Text style={styles.muted}>{item.roleName}{item.roleAreaLevel?" · "+title(item.roleAreaLevel):""}</Text>}
      <Pressable accessibilityRole="button" style={styles.outline}
        disabled={detailBusy} onPress={()=>void viewEmployee(item.reference)}>
        <Text style={styles.outlineText}>View employment</Text>
      </Pressable>
    </View>)}
    <Modal visible={!!employeeDetail} animationType="slide" onRequestClose={()=>setEmployeeDetail(null)}><View style={{flex:1,backgroundColor:theme.surface}}><ScrollView contentContainerStyle={{padding:16}}>{employeeDetail&&<View style={styles.card}>
      <Text style={styles.h2}>{employeeDetail.name}</Text>
      <Text style={styles.muted}>{employeeDetail.reference} · {title(employeeDetail.status)}</Text>
      <Text style={styles.label}>Designation: {employeeDetail.designation}</Text>
      <Text style={styles.label}>Branch: {employeeDetail.branch}</Text>
      <Text style={styles.label}>Department: {employeeDetail.department??"Not assigned"}</Text>
      <Text style={styles.label}>Manager: {employeeDetail.manager??"Not assigned"}</Text>
      <Text style={styles.label}>Employment type: {title(employeeDetail.employmentType)}</Text>
      <Text style={styles.label}>Effective: {employeeDetail.effectiveFrom}</Text>
      <Text style={styles.muted}>Current assignments and changes require separate
        authorized personnel review. Private bank and identity data are not shown.</Text>
      <Pressable accessibilityRole="button" onPress={()=>setEmployeeDetail(null)}
        style={styles.outline}><Text style={styles.outlineText}>Close employee</Text>
      </Pressable>
    </View>}</ScrollView></View></Modal>
    <View style={styles.choices}>
     {empOffset>0&&<Pressable accessibilityRole="button"
       onPress={()=>void loadStaff(Math.max(0,empOffset-25))} style={styles.outline}>
       <Text style={styles.outlineText}>Previous employees</Text>
      </Pressable>}
     {empMore&&<Pressable accessibilityRole="button"
       onPress={()=>void loadStaff(empOffset+25)} style={styles.outline}>
       <Text style={styles.outlineText}>Next employees</Text>
      </Pressable>}
    </View>
   </View>}
   </View>}
  </ScrollView>
 </View>;
}
const styles=StyleSheet.create({
 page:{flex:1,backgroundColor:theme.adminCanvas},
 content:{padding:17,paddingBottom:140,gap:15},
 heading:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8},
 title:{fontSize:22,fontWeight:"800",color:theme.text},
 h2:{fontSize:17,fontWeight:"700",color:theme.text,marginBottom:7},
 muted:{color:theme.mutedText,lineHeight:20,fontSize:13,marginBottom:8},
 label:{fontWeight:"600",fontSize:13,color:theme.text,marginBottom:6},
 card:{backgroundColor:theme.surface,padding:16,borderRadius:16,borderWidth:1,borderColor:theme.border,gap:7},
 field:{gap:3,marginVertical:5},
 input:{borderColor:theme.border,borderWidth:1,borderRadius:9,padding:12,
  fontSize:15,color:theme.text,backgroundColor:theme.surface,minHeight:48},
 choices:{flexDirection:"row",flexWrap:"wrap",gap:8,marginBottom:8},
 chip:{paddingVertical:9,paddingHorizontal:12,borderRadius:9,borderWidth:1,
  borderColor:theme.border,backgroundColor:theme.surface},
 selected:{backgroundColor:theme.primary,borderColor:theme.primary},
 chipText:{fontSize:13,color:theme.text},selectedText:{fontSize:13,color:theme.surface,fontWeight:"700"},
 primary:{padding:13,backgroundColor:theme.primary,borderRadius:10,alignItems:"center",marginTop:8},
 primaryText:{color:theme.surface,fontSize:14,fontWeight:"700"},
 outline:{paddingVertical:9,paddingHorizontal:12,backgroundColor:"#F1F5F9",
  borderRadius:9,alignSelf:"flex-start",marginTop:5},
 outlineText:{color:theme.text,fontWeight:"600",fontSize:13},
 item:{paddingVertical:12,borderTopWidth:1,borderColor:theme.border},
 error:{backgroundColor:"#FEF2F2",padding:12,borderRadius:10,color:"#991B1B"},
 success:{backgroundColor:"#ECFDF5",padding:12,borderRadius:10,color:"#166534"}
});
