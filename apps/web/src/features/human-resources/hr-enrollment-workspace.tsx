"use client";
import {useCallback,useEffect,useRef,useState,type FormEvent} from "react";
import {HrEvidenceUploader} from "./hr-evidence-uploader";
import {HrPrivateDetails} from "./hr-private-details";
import {EmployeeStatsCards} from "../identity-access/users-management/employee-stats-cards";

type Choice={label:string;branchRef?:string;departmentRef?:string;managerRef?:string;accountRef?:string;geography?:string;state?:string|null;district?:string|null};
type RoleChoice={value:string;label:string;context:string};
type Application={applicationRef:string;reference:string;name:string;designation:string;
 employmentType:string;branchRef:string;departmentRef:string|null;
 managerRef:string|null;roleRef:string|null;accountRef:string|null;
 hireDate:string;revision:number;status:string;summary?:{branch:string;department:string|null;manager:string|null}};
type Draft={name:string;designation:string;employmentType:string;
 branchRef:string;departmentRef:string;managerRef:string;roleRef:string;accountRef:string;hireDate:string};
const blank=():Draft=>({name:"",designation:"",employmentType:"FULL_TIME",
 branchRef:"",departmentRef:"",managerRef:"",roleRef:"",accountRef:"",hireDate:""});
type Result={message:string;error:boolean};
const fieldStyle={display:"grid",gap:".35rem",fontWeight:600,fontSize:".91rem"} as const;
const inputStyle={padding:".78rem",border:"1px solid var(--cg-border)",borderRadius:"10px",
 fontSize:"1rem",background:"#fff",width:"100%",minWidth:0} as const;
const buttonStyle={border:0,borderRadius:"10px",padding:".85rem 1.15rem",
 background:"var(--cg-accent)",color:"#fff",fontWeight:700,cursor:"pointer"} as const;
async function request(path:string,init?:RequestInit):Promise<unknown>{
 const response=await fetch("/api/hr/"+path,{...init,cache:"no-store",credentials:"same-origin",
  headers:{"Content-Type":"application/json",...init?.headers}});
 const obj:unknown=await response.json().catch(()=>null);
 if(!response.ok){
  const text=obj&&typeof obj==="object"&&"message" in obj&&
    typeof obj.message==="string"?obj.message:"Employee information cannot be confirmed.";
  throw Object.assign(Error(text),{status:response.status});
 }
 return obj;
}
function isApps(x:unknown):x is {items:Application[];hasMore:boolean}{
 return x!==null&&typeof x==="object"&&"items" in x&&
  Array.isArray((x as {items:unknown}).items);
}
function isChoices(x:unknown):x is {items:Choice[]} {
 return x!==null&&typeof x==="object"&&"items" in x&&
  Array.isArray((x as {items:unknown}).items);
}
export function HrEnrollmentWorkspace({canViewApps,canManage,canViewEmployees,canSelectAccounts,canSelectRoles,canViewPrivate,canManagePrivate,verificationOnly=false,referenceLayout=false,onAddStaff}:{
  canViewApps:boolean;canManage:boolean;canViewEmployees:boolean;canSelectAccounts:boolean;
  canSelectRoles:boolean;canViewPrivate:boolean;canManagePrivate:boolean;verificationOnly?:boolean;referenceLayout?:boolean;onAddStaff?:()=>void}){
 const [apps,setApps]=useState<Application[]>([]);
 const visibleApps=verificationOnly?apps.filter(app=>["SUBMITTED","IN_REVIEW","FINAL_APPROVED_PENDING_ACTIVATION"].includes(app.status)):apps;
 const [branches,setBranches]=useState<Choice[]>([]);
 const [departments,setDepartments]=useState<Choice[]>([]);
 const [managers,setManagers]=useState<Choice[]>([]);
 const [accounts,setAccounts]=useState<Choice[]>([]);
 const [roles,setRoles]=useState<RoleChoice[]>([]);
 const [form,setForm]=useState<Draft>(blank);
 const [selected,setSelected]=useState<Application|null>(null);
 const [status,setStatus]=useState<Result|null>(null);
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [offset,setOffset]=useState(0);
 const [hasMore,setHasMore]=useState(false);
 const [requestKey,setRequestKey]=useState(()=>crypto.randomUUID());
 const [attempt,setAttempt]=useState<string|null>(null);
 const [uncertain,setUncertain]=useState(false);
 const evidencePanel=useRef<HTMLElement>(null);
 const fileApplicationPending=useRef(false);
 useEffect(()=>{if(fileApplicationPending.current&&evidencePanel.current){fileApplicationPending.current=false;evidencePanel.current.scrollIntoView({block:"start",behavior:"auto"});}});
 const [fileApplication,setFileApplication]=useState<Application|null>(null);
 const enrollmentRead=useRef(0);const [enrollmentLoading,setEnrollmentLoading]=useState(false);
 const [caseStatus,setCaseStatus]=useState<{status:string;caseRef:string|null;reference:string|null}|null>(null);
 const [staff,setStaff]=useState<Array<{reference:string;name:string;designation:string;
  branch:string;status:string;department?:string|null;employmentType?:string;hireDate?:string;state?:string|null;district?:string|null;roleName?:string|null;roleAreaLevel?:string|null}>>([]);
 const [staffError,setStaffError]=useState("");
 const staffRead=useRef(0);const [staffLoading,setStaffLoading]=useState(false);
 const [employeeDetail,setEmployeeDetail]=useState<{reference:string;name:string;designation:string;
  employmentType:string;branch:string;department:string|null;manager:string|null;
  status:string;effectiveFrom:string;effectiveTo:string|null}|null>(null);
 const [detailBusy,setDetailBusy]=useState(false);
 const detailRead=useRef(0),summaryRead=useRef(0);const [summaryLoading,setSummaryLoading]=useState(false);
 const [headcounts,setHeadcounts]=useState<{total:number;statuses:Record<string,number>;newJoinersThisMonth:number;attendance:{onApprovedLeaveToday:number;employeesWithPendingLeave:number}|null}|null>(null);
 const [empBranches,setEmpBranches]=useState<Choice[]>([]);
 const [empDepartments,setEmpDepartments]=useState<Choice[]>([]);
 const emptyEmployeeFilter={q:"",status:"ALL",branch:"",department:"",state:"",district:"",role:"",employeeCode:"",designation:"",employmentType:"",joinedFrom:"",joinedTo:""};
 const [empFilter,setEmpFilter]=useState(emptyEmployeeFilter);
 const [appliedEmployeeFilter,setAppliedEmployeeFilter]=useState(emptyEmployeeFilter);
 const [empOffset,setEmpOffset]=useState(0);
 const [empMore,setEmpMore]=useState(false);
 const enrollmentKeys=useRef(new Map<string,string>());
 const load=useCallback(async(page=0)=>{
  if(!canViewApps){setLoading(false);setApps([]);return;}
  setLoading(true);
  try{
   const [records,opts]=await Promise.all([
    request("applications?offset="+page),
    request("branch-options")
   ]);
   if(!isApps(records)||!isChoices(opts))throw Error("Employee data format is unavailable.");
   setApps(records.items);setHasMore(records.hasMore);setBranches(opts.items);
   setOffset(page);setStatus(null);
  }catch(e){
   setApps([]);setHasMore(false);setBranches([]);
   setStatus({message:e instanceof Error?e.message:"Employee data cannot be loaded",error:true});
  }finally{setLoading(false);}
 },[canViewApps]);
 useEffect(()=>{if(canViewApps)void load(0);},[load,canViewApps]);
 useEffect(()=>{
  let active=true;
  setDepartments([]);setManagers([]);
  if(!canViewApps||!form.branchRef)return;
  void Promise.all([request("departments?branch="+encodeURIComponent(form.branchRef)),
    request("managers?branch="+encodeURIComponent(form.branchRef))])
   .then(([d,m])=>{if(active){if(isChoices(d))setDepartments(d.items);
     if(isChoices(m))setManagers(m.items);}})
   .catch(()=>{if(active)setStatus({message:"Department options are unavailable.",error:true});});
  return()=>{active=false;};
 },[form.branchRef,canViewApps]);
 useEffect(()=>{
  if(!canViewApps||!canSelectAccounts||!canManage)return;
  let live=true;
  void request("account-options?search=").then(v=>{
   if(live&&isChoices(v))setAccounts(v.items);
  }).catch(()=>{if(live)setAccounts([]);});
  return()=>{live=false;};
 },[canViewApps,canSelectAccounts,canManage]);
 useEffect(()=>{
  if(!canViewApps||!canManage||!canSelectRoles)return;
  let alive=true;
  void request("role-options?search=").then(v=>{
   if(alive&&v&&typeof v==="object"&&"options" in v&&Array.isArray(v.options))
    setRoles(v.options as RoleChoice[]);
  }).catch(()=>{if(alive)setRoles([]);});
  return()=>{alive=false;};
 },[canViewApps,canManage,canSelectRoles]);
 const review=useCallback(async(app:Application)=>{
  const read=++enrollmentRead.current;setEnrollmentLoading(true);fileApplicationPending.current=true;setFileApplication({...app,summary:undefined});setCaseStatus(null);setStatus(null);
  try{
   const [detail,current]=await Promise.all([request("applications/"+app.applicationRef),request("applications/"+app.applicationRef+"/review")]);
   if(read!==enrollmentRead.current)return;
   if(!detail||typeof detail!=="object"||!("applicationRef" in detail)||detail.applicationRef!==app.applicationRef||!("summary" in detail)||!detail.summary)throw Error("Enrollment summary cannot be confirmed.");
   setFileApplication(detail as Application);
   if(!current||typeof current!=="object"||!("status" in current)||
    typeof current.status!=="string")
    throw Error("Original enrollment status could not be confirmed.");
   setCaseStatus(current as {status:string;caseRef:string|null;reference:string|null});
  }catch(e){if(read===enrollmentRead.current)setStatus({error:true,message:e instanceof Error?e.message:
    "Original enrollment status is unavailable."});
  }finally{if(read===enrollmentRead.current)setEnrollmentLoading(false);}
 },[]);
 const submit=async(app:Application)=>{
  if(busy||!canManage)return;
  setBusy(true);setStatus(null);
  const key=enrollmentKeys.current.get(app.applicationRef)??crypto.randomUUID();
  enrollmentKeys.current.set(app.applicationRef,key);
  try{
   const list=await fetch("/api/hr-evidence/applications/"+app.applicationRef,{
    credentials:"same-origin",cache:"no-store"}).then(async r=>{
     if(!r.ok)throw Error("Original private evidence cannot be verified.");
     return r.json() as Promise<unknown>;
    });
   const items=list&&typeof list==="object"&&"files" in list&&Array.isArray(list.files)?
    list.files as Array<{fileRef:string;fileVersion:number;classification:string;
      sourceVersion:number;cleanVerified:boolean}>:[];
   const proof=items.filter(x=>x.cleanVerified&&x.sourceVersion===app.revision);
   if(proof.filter(x=>x.classification==="HR_IDENTITY_PROOF").length!==1)
    throw Error("Exactly one original clean identity proof is required.");
   const result=await request("applications/"+app.applicationRef+"/submit",{
    method:"POST",body:JSON.stringify({requestKey:key,expectedRevision:app.revision,
     files:proof.map(x=>({fileRef:x.fileRef,fileVersion:x.fileVersion,
       classification:x.classification}))})});
   if(!result||typeof result!=="object"||!("reference" in result)||
    typeof result.reference!=="string")
    throw Error("Enrollment submission could not be confirmed.");
   enrollmentKeys.current.delete(app.applicationRef);
   await load(0);
   setFileApplication(null);setCaseStatus(null);
   setStatus({error:false,message:"Original enrollment submitted for independent "+
    "Foundation approval — "+result.reference+". Not yet an active employee."});
  }catch(e){
   setStatus({error:true,message:e instanceof Error?e.message:
    "Submission result is uncertain. Refresh the original review before retrying."});
  }finally{setBusy(false);}
 };
 const finalize=async(app:Application)=>{
  if(busy||!canManage)return;
  setBusy(true);setStatus(null);
  try{
   const current=await request("applications/"+app.applicationRef+"/review");
   if(!current||typeof current!=="object"||!("status" in current)||
     current.status!=="PENDING_OWNER"||!("caseRef" in current)||
     typeof current.caseRef!=="string")
    throw Error("An independent final approval has not been confirmed.");
   const result=await request("applications/"+app.applicationRef+"/finalize",{
    method:"POST",body:JSON.stringify({caseRef:current.caseRef})});
   if(!result||typeof result!=="object"||!("reference" in result)||
    typeof result.reference!=="string")
    throw Error("Approved employee activation is not confirmed.");
   await load(0);setFileApplication(null);setCaseStatus(null);
   setStatus({error:false,message:"Employment confirmed — "+result.reference+
    ". Account access is separate and never auto-granted."});
  }catch(e){setStatus({error:true,message:e instanceof Error?e.message:
   "Employee activation result is uncertain. Check the original employee directory."});}
  finally{setBusy(false);}
 };
 const viewEmployee=async(reference:string)=>{
  const generation=++detailRead.current;
  setDetailBusy(true);setStaffError("");setEmployeeDetail(null);
  try{
   const value=await request("employees/"+encodeURIComponent(reference));
   if(!value||typeof value!=="object"||!("reference" in value)||
     typeof value.reference!=="string"||!("name" in value)||
     typeof value.name!=="string")
    throw Error("Original employee details cannot be verified.");
   if(generation!==detailRead.current||value.reference!==reference)return;
   setEmployeeDetail(value as NonNullable<typeof employeeDetail>);
  }catch(e){if(generation===detailRead.current)setStaffError(e instanceof Error?e.message:
    "Selected employee is outside your current permitted branches.");}
  finally{if(generation===detailRead.current)setDetailBusy(false);}
 };
 const loadHeadcounts=async()=>{
  if(!canViewEmployees)return;
  const generation=++summaryRead.current;setSummaryLoading(true);setHeadcounts(null);
  try{
   const value=await request("summary");
   if(!value||typeof value!=="object"||!("statuses" in value)||
    !("total" in value)||typeof value.total!=="number"||!("newJoinersThisMonth" in value)||typeof value.newJoinersThisMonth!=="number"||!("attendance" in value))
    throw Error("Approved staff summary unavailable.");
   if(generation===summaryRead.current)setHeadcounts(value as {total:number;statuses:Record<string,number>;newJoinersThisMonth:number;attendance:{onApprovedLeaveToday:number;employeesWithPendingLeave:number}|null});
  }catch(e){if(generation===summaryRead.current){setHeadcounts(null);
    setStaffError(e instanceof Error?e.message:
      "Approved employee headcounts cannot be confirmed.");}}
  finally{if(generation===summaryRead.current)setSummaryLoading(false);}
 };
 const loadEmployees=async(page=0,filters=appliedEmployeeFilter)=>{
  if(!canViewEmployees)return;
  const seq=++staffRead.current;++detailRead.current;setDetailBusy(false);setStaffError("");setStaffLoading(true);setStaff([]);setEmpMore(false);setEmployeeDetail(null);
  try{
   const opts=new URLSearchParams({offset:String(page),status:filters.status,q:filters.q.trim()});
   for(const key of ["branch","department","state","district","employeeCode","designation","employmentType","joinedFrom","joinedTo"] as const){
    if(filters[key].trim())opts.set(key,filters[key].trim());
   }
   if(canSelectRoles&&filters.role.trim())opts.set("role",filters.role.trim());
   const res=await request("employees?"+opts.toString());
   if(!res||typeof res!=="object"||!("items" in res)||!Array.isArray(res.items))
    throw Error("The approved employee directory is unavailable");
   if(seq!==staffRead.current)return;
   setStaff(res.items as typeof staff);
   setAppliedEmployeeFilter(filters);
   setEmpMore("hasMore" in res&&res.hasMore===true);setEmpOffset(page);
  }catch(e){if(seq!==staffRead.current)return;
   setStaff([]);setEmpMore(false);setStaffError(e instanceof Error?e.message:
    "Employee directory cannot be verified.");
  }
  finally{if(seq===staffRead.current)setStaffLoading(false);}
 };

 useEffect(()=>{
  if(!canViewEmployees)return;
  void loadEmployees(0,emptyEmployeeFilter);
  void loadHeadcounts();
  return()=>{++staffRead.current;++detailRead.current;++summaryRead.current;};
 },[canViewEmployees,canSelectRoles]);
 useEffect(()=>{
  if(!canViewEmployees)return;
  let active=true;
  void request("employee-branches").then(v=>{
   if(active&&isChoices(v))setEmpBranches(v.items);
  }).catch(()=>{if(active)setEmpBranches([]);});
  return()=>{active=false;};
 },[canViewEmployees]);
 useEffect(()=>{
  if(!canViewEmployees||!empFilter.branch){setEmpDepartments([]);return;}
  let active=true;
  void request("employee-departments?branch="+encodeURIComponent(empFilter.branch))
   .then(v=>{if(active&&isChoices(v))setEmpDepartments(v.items);})
   .catch(()=>{if(active)setEmpDepartments([]);});
  return()=>{active=false;};
 },[canViewEmployees,empFilter.branch]);

 const change=(field:keyof Draft,value:string)=>{
  if(busy||uncertain)return;
  setForm(v=>({...v,[field]:value,
   ...(field==="branchRef"?{departmentRef:"",managerRef:""}:{})}));
  setAttempt(null);setRequestKey(crypto.randomUUID());
 };
 const beginEdit=(app:Application)=>{
  if(!canManage||busy||uncertain||!["DRAFT","RETURNED"].includes(app.status))return;
  setSelected(app);
  setForm({name:app.name,designation:app.designation,
   employmentType:app.employmentType,branchRef:app.branchRef,
   departmentRef:app.departmentRef??"",managerRef:app.managerRef??"",
   accountRef:app.accountRef??"",roleRef:app.roleRef??"",hireDate:app.hireDate});
  setAttempt(null);setRequestKey(crypto.randomUUID());setStatus(null);
 };
 const reset=()=>{setSelected(null);setForm(blank());setRequestKey(crypto.randomUUID());setAttempt(null);setUncertain(false);};
 const save=async(e:FormEvent)=>{
  e.preventDefault();if(!canManage||busy)return;
  if(!form.branchRef||!form.hireDate){
   setStatus({message:"Choose an active branch and joining date.",error:true});return;
  }
  setBusy(true);
  const key=requestKey;
  const payload={requestKey:key,name:form.name,designation:form.designation,
   employmentType:form.employmentType,branchRef:form.branchRef,
   departmentRef:form.departmentRef||null,managerRef:form.managerRef||null,
   hireDate:form.hireDate,accountRef:form.accountRef||null,roleRef:form.roleRef||null,
   ...(selected?{expectedRevision:selected.revision}:{})};
  setAttempt(key);
  try{
   const result=await request(selected?"applications/"+selected.applicationRef:"applications",{
    method:selected?"PATCH":"POST",body:JSON.stringify(payload)});
   if(!result||typeof result!=="object"||!("applicationRef" in result))
    throw Error("The save confirmation is not available.");
   const ref="reference" in result&&typeof result.reference==="string"?
    result.reference:selected?.reference??"";
   const applicationRef=String(result.applicationRef);
   // Confirm the original write before opening its current revision. A failed detail read must not repeat a confirmed create.
   reset();await load(0);
   try{
    const current=await request("applications/"+encodeURIComponent(applicationRef)) as Application;
    if(current.applicationRef!==applicationRef||!Number.isInteger(current.revision)||!current.reference)throw Error("Current draft cannot be confirmed.");
    await review(current);
    setStatus({message:"Saved "+current.reference+". Complete private details and evidence below, then submit for approval.",error:false});
   }catch{setStatus({message:"Saved "+ref+". Refresh applications and open this record to continue.",error:false});}
  }catch(e){
   // Do NOT rotate the original key automatically after an unknown write.
   // Same payload+key is safe to retry after list reconciliation.
   const known=!uncertain&&e&&typeof e==="object"&&"status" in e&&typeof e.status==="number"&&e.status>=400&&e.status<500;
   setUncertain(!known);if(known)setAttempt(null);
   setStatus({message:e instanceof Error?e.message:"Save status cannot be confirmed.",error:true});
  }finally{setBusy(false);}
 };
 return <div style={{display:"grid",gap:"1.3rem"}}>
  {canViewApps&&<div style={{padding:"1rem 1.2rem",background:"#F1F5F9",borderRadius:12,color:"var(--cg-text)"}}>
   <strong>Employee applications</strong>
   <p style={{margin:".35rem 0 0"}}>
    Saving a draft does not create a staff account, grant permissions or activate employment.
    Submission requires original scanned evidence and an independent Foundation review. An approved application must still be finalized before employment becomes active.
   </p>
  </div>}
  {status&&<p role={status.error?"alert":"status"} style={{borderRadius:10,
   background:status.error?"#FEF2F2":"#ECFDF5",
   color:status.error?"#991B1B":"#166534",padding:".85rem 1rem",margin:0}}>
   {status.message}{status.error&&attempt?" Retry the original save before changing details if its result is uncertain.":""}
  </p>}
  {canViewApps&&canManage&&!verificationOnly&&<form onSubmit={e=>void save(e)} style={{border:"1px solid var(--cg-border)",
   borderRadius:16,padding:"1.1rem",display:"grid",gap:15,background:"#fff"}}>
   <header><h2 style={{margin:0,fontSize:"1.15rem"}}>{selected?"Edit employee registration":"Employee Registration"}</h2>
    <p style={{color:"var(--cg-muted)",margin:"5px 0 0"}}>Registration → Protected details and documents → Independent approval → Activation. Actual review stages are governed by the configured approval process.</p></header>
   <fieldset disabled={busy||uncertain} style={{border:0,padding:0,margin:0,minWidth:0,display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,215px),1fr))",gap:13}}>
    <h3 style={{gridColumn:"1 / -1",margin:0,color:"var(--cg-accent)"}}>Personal information</h3>
    <label style={fieldStyle}>Employee name
     <input style={inputStyle} value={form.name} maxLength={160} required
      autoComplete="name" onChange={e=>change("name",e.target.value)}/></label>
    <h3 style={{gridColumn:"1 / -1",margin:"8px 0 0",borderTop:"1px solid var(--cg-border)",paddingTop:12,color:"var(--cg-accent)"}}>Employment details</h3>
    <label style={fieldStyle}>Designation
     <input style={inputStyle} value={form.designation} maxLength={120} required
      onChange={e=>change("designation",e.target.value)}/></label>
    <label style={fieldStyle}>Employment type
     <select style={inputStyle} value={form.employmentType}
      onChange={e=>change("employmentType",e.target.value)}>
      {["FULL_TIME","PART_TIME","CONTRACT","VOLUNTEER_STAFF"].map(v=>
       <option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}
     </select></label>
    <label style={fieldStyle}>Active Foundation branch
     <select style={inputStyle} required value={form.branchRef}
      onChange={e=>change("branchRef",e.target.value)}>
      <option value="">Choose branch</option>
      {branches.map(v=><option key={v.branchRef} value={v.branchRef}>{v.label}</option>)}
     </select>
     {form.branchRef&&<span style={{fontSize:12,color:"var(--cg-muted)",fontWeight:400}}>
      Verified location: {branches.find(b=>b.branchRef===form.branchRef)?.geography||
       "Location unavailable from current Foundation branch"}
     </span>}</label>
    <label style={fieldStyle}>Department (optional)
     <select style={inputStyle} value={form.departmentRef}
      onChange={e=>change("departmentRef",e.target.value)}>
      <option value="">Not assigned</option>
      {departments.map(v=><option key={v.departmentRef} value={v.departmentRef}>{v.label}</option>)}
     </select></label>
    <label style={fieldStyle}>Reporting manager (optional)
     <select style={inputStyle} value={form.managerRef}
      onChange={e=>change("managerRef",e.target.value)}>
      <option value="">No reporting manager assigned</option>
      {managers.map(x=><option value={x.managerRef} key={x.managerRef}>{x.label}</option>)}
     </select></label>
    <label style={fieldStyle}>Joining date
     <input type="date" style={inputStyle} required value={form.hireDate}
      onChange={e=>change("hireDate",e.target.value)}/></label>
    {(canSelectAccounts||canSelectRoles)&&<h3 style={{gridColumn:"1 / -1",margin:"8px 0 0",borderTop:"1px solid var(--cg-border)",paddingTop:12,color:"var(--cg-accent)"}}>Account and role proposal</h3>}
    {canSelectAccounts&&<label style={fieldStyle}>Existing staff login (optional)
     <select style={inputStyle} value={form.accountRef}
      onChange={e=>change("accountRef",e.target.value)}>
      <option value="">No login linked — employment only</option>
      {accounts.map(x=><option value={x.accountRef} key={x.accountRef}>{x.label}</option>)}
     </select></label>}
    {canSelectRoles&&<label style={fieldStyle}>Proposed staff role (no login grant)
     <select style={inputStyle} value={form.roleRef}
      onChange={e=>change("roleRef",e.target.value)}>
      <option value="">No system role proposed</option>
      {roles.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}
     </select></label>}
   </fieldset>
   <div style={{display:"flex",gap:10,flexWrap:"wrap"}}>
    <button type="submit" style={buttonStyle} disabled={busy}>
     {busy?"Saving draft…":uncertain?"Retry original save":selected?"Save corrected draft":"Save & continue"}</button>
    {selected&&<button type="button" disabled={busy||uncertain} onClick={reset}
     style={{...buttonStyle,background:"var(--cg-border)",color:"var(--cg-text)"}}>Cancel edit</button>}
   </div>
  </form>}
  {canViewApps&&<section aria-label="Employee draft list" style={{background:"#fff",
   border:"1px solid var(--cg-border)",borderRadius:16,padding:"1rem"}}>
   <header style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:8}}>
    <h2 style={{margin:0,fontSize:"1.15rem"}}>{verificationOnly?"Applications awaiting verification or activation":"Current applications"}</h2>
    <button type="button" onClick={()=>void load(offset)} disabled={loading}
     style={{...buttonStyle,background:"var(--cg-border)",color:"var(--cg-text)"}}>Refresh</button>
   </header>
   {loading?<p role="status">Checking current HR records…</p>:
    visibleApps.length===0?<p>{verificationOnly?"No applications awaiting verification on this page. Use Next if more records are available.":"No applications found in your permitted branches."}</p>:
    <ul style={{padding:0,listStyle:"none",display:"grid",gap:9}}>
     {visibleApps.map(app=><li key={app.applicationRef}
      style={{border:"1px solid var(--cg-border)",padding:13,borderRadius:10}}>
      <div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap"}}>
       <span><strong>{app.name}</strong> · {app.designation}
        <small style={{display:"block",color:"var(--cg-muted)"}}>{app.reference}</small></span>
       <span style={{fontWeight:600,color:"var(--cg-muted)"}}>{app.status.replaceAll("_"," ")}</span>
      </div>
      {canManage&&<button type="button" onClick={()=>void review(app)}
       style={{marginTop:8,marginRight:8,...buttonStyle,padding:".45rem .7rem",
        background:"#EEF4FF",color:"var(--cg-accent)"}}>
        {["DRAFT","RETURNED"].includes(app.status)?"Manage private evidence":"Review status"}
       </button>}
      {canManage&&!verificationOnly&&["DRAFT","RETURNED"].includes(app.status)&&
       <button type="button" disabled={busy||uncertain} onClick={()=>beginEdit(app)}
        style={{marginTop:8,...buttonStyle,padding:".45rem .7rem"}}>Edit draft</button>}
     </li>)}
    </ul>}
   <div style={{display:"flex",gap:8}}>
    {offset>0&&<button type="button" style={{...buttonStyle,background:"var(--cg-border)",color:"var(--cg-text)"}}
      onClick={()=>void load(Math.max(0,offset-25))}>Previous</button>}
    {hasMore&&<button type="button" style={{...buttonStyle,background:"var(--cg-border)",color:"var(--cg-text)"}}
      onClick={()=>void load(offset+25)}>Next</button>}
   </div>
  </section>}
  {canViewApps&&fileApplication&&canManage&&<section ref={evidencePanel} style={{border:"1px solid var(--cg-border)",
   padding:16,borderRadius:14,background:"#fff",display:"grid",gap:14}}>
   <header style={{display:"flex",justifyContent:"space-between",gap:8}}>
    <h2 style={{margin:0,fontSize:"1.1rem"}}>Original enrollment — {fileApplication.name}</h2>
    <button type="button" disabled={busy} onClick={()=>{enrollmentRead.current++;setEnrollmentLoading(false);setFileApplication(null);setCaseStatus(null);}}
     style={{...buttonStyle,background:"var(--cg-border)",color:"var(--cg-text)"}}>Close</button>
   </header>
   {enrollmentLoading&&<p role="status">Confirming current registration details…</p>}
   {fileApplication.summary&&<section aria-label="Employee registration summary" style={{border:"1px solid var(--cg-border)",borderRadius:10,padding:12}}><h3 style={{marginTop:0}}>Registration summary</h3><dl style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",gap:12,margin:0}}>{[["Application",fileApplication.reference],["Employee",fileApplication.name],["Designation",fileApplication.designation],["Employment type",fileApplication.employmentType.replaceAll("_"," ")],["Foundation branch",fileApplication.summary.branch],["Department",fileApplication.summary.department??"Not assigned"],["Reporting manager",fileApplication.summary.manager??"Not assigned"],["Joining date",fileApplication.hireDate],["Application status",fileApplication.status.replaceAll("_"," ")]].map(([label,value])=><div key={label}><dt style={{color:"var(--cg-muted)",fontSize:13}}>{label}</dt><dd style={{margin:0,fontWeight:600}}>{value}</dd></div>)}</dl></section>}
   {canViewPrivate&&<HrPrivateDetails key={fileApplication.applicationRef}
     applicationRef={fileApplication.applicationRef} canView={canViewPrivate}
     canManage={canManagePrivate&&["DRAFT","RETURNED"].includes(fileApplication.status)}/>}
   {caseStatus&&<p role="status">Review state: {caseStatus.status.replaceAll("_"," ")}
    {caseStatus.reference?" · "+caseStatus.reference:""}</p>}
   {!verificationOnly&&["DRAFT","RETURNED"].includes(fileApplication.status)&&<>
    <HrEvidenceUploader applicationRef={fileApplication.applicationRef}
      revision={fileApplication.revision} canManage={canManage}/>
    <button type="button" onClick={()=>void submit(fileApplication)} disabled={busy||enrollmentLoading||!fileApplication.summary||!caseStatus}
      style={buttonStyle}>Submit original verified enrollment</button>
   </>}
   {fileApplication.status==="FINAL_APPROVED_PENDING_ACTIVATION"&&
    <button type="button" onClick={()=>void finalize(fileApplication)} disabled={busy||enrollmentLoading||!fileApplication.summary||!caseStatus}
      style={buttonStyle}>Complete approved enrollment</button>}
   <p style={{color:"var(--cg-muted)",fontSize:13,margin:0}}>
    Only an original CG-03 independent decision and current CG-19 clean scan can activate employment.
   </p>
  </section>}
  {canViewEmployees&&<section className={referenceLayout?"cg-um-hr-reference":undefined} style={{padding:16,border:"1px solid var(--cg-border)",
    borderRadius:14,background:"#fff"}}>
    <div style={{display:"flex",justifyContent:"space-between",gap:10,flexWrap:"wrap",alignItems:"center"}}>
      <h2 style={{margin:0,fontSize:"1.1rem"}}>{referenceLayout?"Advanced Digital Search":"Employee Directory"}</h2>
      {onAddStaff&&<button type="button" className="cg-um-btn cg-um-btn-primary" onClick={onAddStaff}>+ Add Staff</button>}
      <button type="button" onClick={()=>void loadHeadcounts()}
        style={{...buttonStyle,background:"var(--cg-border)",color:"var(--cg-text)"}}>
        Refresh actual headcount</button>
      <button type="button" onClick={()=>void loadEmployees()}
       style={{...buttonStyle,background:"var(--cg-border)",color:"var(--cg-text)"}}>Refresh directory</button>
    </div>
    {!referenceLayout&&headcounts&&<div role="status" style={{display:"flex",gap:10,flexWrap:"wrap",
     color:"var(--cg-text)",fontSize:13}}>
     {Object.entries(headcounts.statuses).map(([key,count])=>
      <span key={key} style={{padding:9,borderRadius:9,background:"#F1F5F9"}}>
       <strong>{count}</strong> {key.replaceAll("_"," ").toLowerCase()}
      </span>)}
     <strong style={{padding:9}}>Total {headcounts.total}</strong>
     <span style={{padding:9}}>New joiners this month: <strong>{headcounts.newJoinersThisMonth}</strong></span>
     {headcounts.attendance&&<><span style={{padding:9}}>On approved leave today: <strong>{headcounts.attendance.onApprovedLeaveToday}</strong></span>
      <span style={{padding:9}}>Employees with pending leave: <strong>{headcounts.attendance.employeesWithPendingLeave}</strong></span></>}
    </div>}
    <div className={referenceLayout?"cg-um-filter-grid":undefined} style={referenceLayout?undefined:{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(min(100%,175px),1fr))",gap:10,margin:"12px 0"}}>
      <label style={fieldStyle}>Search employees
       <input style={inputStyle} value={empFilter.q} maxLength={80}
        placeholder="Name, employee ID or designation"
        onChange={e=>setEmpFilter(x=>({...x,q:e.target.value}))}/></label>
      <label style={fieldStyle}>Employee ID<input style={inputStyle} value={empFilter.employeeCode} maxLength={100}
       onChange={e=>setEmpFilter(x=>({...x,employeeCode:e.target.value}))}/></label>
      <label style={fieldStyle}>Designation<input style={inputStyle} value={empFilter.designation} maxLength={100}
       onChange={e=>setEmpFilter(x=>({...x,designation:e.target.value}))}/></label>
      <label style={fieldStyle}>Employment Type<select style={inputStyle} value={empFilter.employmentType}
       onChange={e=>setEmpFilter(x=>({...x,employmentType:e.target.value}))}>
       <option value="">All Employment Types</option>
       {["FULL_TIME","PART_TIME","CONTRACT","VOLUNTEER_STAFF"].map(v=><option key={v} value={v}>{v.replaceAll("_"," ")}</option>)}
      </select></label>
      <label style={fieldStyle}>Joined From<input style={inputStyle} type="date" value={empFilter.joinedFrom}
       onChange={e=>setEmpFilter(x=>({...x,joinedFrom:e.target.value}))}/></label>
      <label style={fieldStyle}>Joined To<input style={inputStyle} type="date" value={empFilter.joinedTo}
       onChange={e=>setEmpFilter(x=>({...x,joinedTo:e.target.value}))}/></label>
      <label style={fieldStyle}>Status
       <select style={inputStyle} value={empFilter.status}
        onChange={e=>setEmpFilter(x=>({...x,status:e.target.value}))}>
        {["ALL","ACTIVE","PROBATION","ON_HOLD","PENDING_ACCESS","EXITED"].map(v=>
         <option value={v} key={v}>{v.replaceAll("_"," ")}</option>)}
       </select></label>
      <label style={fieldStyle}>State<select style={inputStyle} value={empFilter.state} onChange={e=>setEmpFilter(x=>({...x,state:e.target.value,district:"",branch:"",department:""}))}><option value="">All permitted states</option>{Array.from(new Set(empBranches.flatMap(v=>v.state?[v.state]:[]))).sort().map(v=><option key={v}>{v}</option>)}</select></label>
      <label style={fieldStyle}>District<select style={inputStyle} value={empFilter.district} onChange={e=>setEmpFilter(x=>({...x,district:e.target.value,branch:"",department:""}))}><option value="">All permitted districts</option>{Array.from(new Set(empBranches.filter(v=>!empFilter.state||v.state===empFilter.state).flatMap(v=>v.district?[v.district]:[]))).sort().map(v=><option key={v}>{v}</option>)}</select></label>
      {canSelectRoles&&<label style={fieldStyle}>Current assigned role<input style={inputStyle} maxLength={100} value={empFilter.role} onChange={e=>setEmpFilter(x=>({...x,role:e.target.value}))} placeholder="Role name"/></label>}
      <label style={fieldStyle}>Branch
       <select style={inputStyle} value={empFilter.branch}
        onChange={e=>setEmpFilter(x=>({...x,branch:e.target.value,department:""}))}>
        <option value="">My permitted branches</option>
        {empBranches.filter(v=>(!empFilter.state||v.state===empFilter.state)&&(!empFilter.district||v.district===empFilter.district)).map(v=><option key={v.branchRef} value={v.branchRef}>{v.label}</option>)}
       </select></label>
      {empFilter.branch&&<label style={fieldStyle}>Department
       <select style={inputStyle} value={empFilter.department}
        onChange={e=>setEmpFilter(x=>({...x,department:e.target.value}))}>
        <option value="">All departments</option>
        {empDepartments.map(v=><option key={v.departmentRef} value={v.departmentRef}>
         {v.label}</option>)}
       </select></label>}
    </div>
    <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
     <button type="button" disabled={staffLoading} onClick={()=>void loadEmployees(0,empFilter)}
      style={{...buttonStyle,background:"var(--cg-accent)"}}>Apply directory filters</button>
     <button type="button" disabled={staffLoading} onClick={()=>{setEmpFilter(emptyEmployeeFilter);void loadEmployees(0,emptyEmployeeFilter);}}
      style={{...buttonStyle,background:"var(--cg-border)",color:"var(--cg-text)"}}>Clear All</button>
    </div>
    {referenceLayout&&<><EmployeeStatsCards employmentSummary={headcounts??undefined} employment loading={summaryLoading}/><h2 style={{margin:"1rem 0 .5rem",fontSize:"1.1rem"}}>Employee List</h2></>}
    {staffError&&<p role="alert" style={{color:"#991B1B"}}>{staffError}</p>}
    {staffLoading&&<p role="status">Loading employee directory…</p>}{!staffLoading&&!staffError&&staff.length===0&&<p>No employees match the filters.</p>}<div className={referenceLayout?"cg-um-table-wrapper":undefined} style={{overflowX:"auto"}}><table className={referenceLayout?"cg-um-table":undefined} style={{width:"100%",textAlign:"left",borderCollapse:"collapse",minWidth:referenceLayout?1100:680}}><thead><tr>{(referenceLayout?["Employee","Designation / Department","State / District / Branch","Assigned role","Employment type","Joining date","Status","Current level","Actions"]:["Employee","Designation","Department","Branch","Joining date","Status","Actions"]).map(h=><th key={h} style={{padding:10,background:"#F8FAFC"}} scope="col">{h}</th>)}</tr></thead><tbody>
     {staff.map(row=><tr key={row.reference} style={{borderTop:"1px solid var(--cg-border)"}}><td style={{padding:"10px 8px"}}>
       <strong>{row.name}</strong><small style={{display:"block",color:"var(--cg-muted)"}}>{row.reference}</small></td>{referenceLayout?<><td>{row.designation}<small style={{display:"block"}}>{row.department??"Not assigned"}</small></td><td>{row.branch}<small style={{display:"block"}}>{[row.district,row.state].filter(Boolean).join(", ")||"Not recorded"}</small></td><td>{row.roleName??"—"}</td><td>{row.employmentType?.replaceAll("_"," ")??"—"}</td></>:<><td>{row.designation}</td><td>{row.department??"Not assigned"}</td><td>{row.branch}</td></>}<td>{row.hireDate??"Not available"}</td><td><span style={{padding:5,borderRadius:6,background:row.status==="ACTIVE"?"#DCFCE7":"#F1F5F9"}}>{row.status.replaceAll("_"," ")}</span></td>{referenceLayout&&<td>{row.roleAreaLevel?.replaceAll("_"," ")??"—"}</td>}<td>
       <button type="button" onClick={()=>void viewEmployee(row.reference)}
         disabled={detailBusy}
         style={{...buttonStyle,background:"var(--cg-border)",color:"var(--cg-text)",
           padding:".4rem .7rem",marginTop:7}}>View employment</button>
      </td></tr>)}
    </tbody></table></div>
    {employeeDetail&&<section aria-label="Current approved employee detail"
      style={{border:"1px solid var(--cg-border)",borderRadius:12,padding:14,
       display:"grid",gap:9,marginTop:12}}>
      <div style={{display:"flex",justifyContent:"space-between",gap:10}}>
       <h3 style={{margin:0}}>{employeeDetail.name}</h3>
       <button type="button" onClick={()=>setEmployeeDetail(null)}
        style={{...buttonStyle,background:"var(--cg-border)",color:"var(--cg-text)"}}>
        Close</button>
      </div>
      <p style={{margin:0}}>{employeeDetail.reference} · {employeeDetail.status.replaceAll("_"," ")}</p>
      <dl style={{display:"grid",gridTemplateColumns:"repeat(auto-fit,minmax(150px,1fr))",
        gap:10}}>
       {([["Designation",employeeDetail.designation],
         ["Branch",employeeDetail.branch],["Department",employeeDetail.department??"Not assigned"],
         ["Reporting manager",employeeDetail.manager??"Not assigned"],
         ["Employment type",employeeDetail.employmentType.replaceAll("_"," ")],
         ["Effective from",employeeDetail.effectiveFrom],
         ["Effective to",employeeDetail.effectiveTo??"Current"]] as const).map(([label,value])=>
         <div key={label}><dt style={{color:"var(--cg-muted)",fontSize:12}}>{label}</dt>
          <dd style={{margin:0}}>{value}</dd></div>)}
      </dl>
      <p style={{margin:0,color:"var(--cg-muted)",fontSize:13}}>
       Employment edits require an authorized personnel change review.
       Sensitive personal and bank data are never included in this directory.
      </p>
     </section>}
    <div style={{display:"flex",gap:8}}>
     {empOffset>0&&<button type="button" onClick={()=>void loadEmployees(Math.max(0,empOffset-25))}
       style={{...buttonStyle,background:"var(--cg-border)",color:"var(--cg-text)"}}>Previous employees</button>}
     {empMore&&<button type="button" onClick={()=>void loadEmployees(empOffset+25)}
       style={{...buttonStyle,background:"var(--cg-border)",color:"var(--cg-text)"}}>Next employees</button>}
    </div>
  </section>}
 </div>;
}
