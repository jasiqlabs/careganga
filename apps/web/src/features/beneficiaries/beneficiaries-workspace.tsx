"use client";
import {useRouter} from "next/navigation";
import {ClassificationSelect} from "../projects/classification-select";

import {BeneficiaryReportPanel} from "./beneficiary-report-panel";
import {AssistancePanel} from "./assistance-panel";
import {ProjectCoverPanel} from "../projects/project-cover-panel";
import {useEffect,useRef,useState,type CSSProperties,type FormEvent} from "react";

type Item={identityProofType?:string|null;identityProofLastFour?:string|null;registeredBy?:string|null;lastSubmittedBy?:string|null;dateOfBirth?:string|null;age?:number|null;alternateMobile?:string|null;email?:string|null;village?:string|null;address?:string|null;motherName?:string|null;guardianOccupation?:string|null;annualFamilyIncome?:string|null;incomeGroup?:string|null;ref:string;reference:string;name:string;contactMobile:string|null;representativeName:string|null;
 representativeContact:string|null;branchRef:string|null;stateRef:string;districtRef:string|null;blockRef:string|null;beneficiaryCategory:string|null;
 beneficiaryType:string;gender:string;ageGroup:string;consentKind:string;consentPurpose:string|null;
 consentRevoked:boolean;verification:string;lifecycle:string;revision:number;createdAt:string;
 projectLinks?:{ref:string;projectRef:string;projectName:string}[]};
type Summary={total:number;male:number;female:number;children:number;active:number;verified:number};
const metrics:[keyof Summary,string][]=[["total","Total Beneficiaries"],["male","Male"],["female","Female"],["children","Children"],["active","Active"],["verified","Verified"]];
const agePreview=(dob:string)=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(dob)||dob.startsWith("0000"))return null;const d=new Date(dob+"T00:00:00Z"),today=new Date(Date.now()+19800000).toISOString().slice(0,10);if(!Number.isFinite(d.getTime())||d.toISOString().slice(0,10)!==dob||dob>today)return null;const age=Number(today.slice(0,4))-Number(dob.slice(0,4))-(today.slice(5)<dob.slice(5)?1:0);return age>=0&&age<=130?age:null;};
function validateIntake(v:Form):string{
 if(!!v.identityProofType.trim()!==!!v.identityProofLastFour.trim()||v.identityProofLastFour&&!/^[A-Za-z0-9]{4}$/.test(v.identityProofLastFour.trim())||v.identityProofType.trim().toLowerCase()==="aadhaar"&&!/^\d{4}$/.test(v.identityProofLastFour.trim()))return "Enter the proof type and last four characters only, or leave both blank.";
 if(v.dateOfBirth&&agePreview(v.dateOfBirth)===null)return "Enter a valid date of birth, or leave it blank.";
 if(v.dateOfBirth&&(agePreview(v.dateOfBirth)??18)<18&&v.consentKind!=="GUARDIAN")return "A child requires guardian consent.";
 if(v.name.trim().length<2)return "Enter the beneficiary name (at least 2 characters).";
 if(v.beneficiaryType.trim().length<2)return "Enter the beneficiary type.";
 if(!v.stateRef)return "Select the beneficiary state.";
 if(v.blockRef&&!v.districtRef)return "Select a district before choosing a block.";
 if(v.contactMobile.trim()&&!/^\+[1-9][0-9]{7,14}$/.test(v.contactMobile.trim()))return "Enter the contact mobile with country code, or leave it blank.";
 if(v.alternateMobile.trim()&&!/^\+[1-9][0-9]{7,14}$/.test(v.alternateMobile.trim()))return "Enter alternate mobile with country code, or leave it blank.";
 if(v.email.trim()&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim()))return "Enter a valid email, or leave it blank.";
 if(v.annualFamilyIncome.trim()&&!/^\d{1,12}(?:\.\d{1,2})?$/.test(v.annualFamilyIncome.trim()))return "Enter a valid annual family income, or leave it blank.";
 if(v.representativeContact.trim()&&!/^\+[1-9][0-9]{7,14}$/.test(v.representativeContact.trim()))return "Enter the representative mobile with country code, or leave it blank.";
 if(!v.dateOfBirth&&v.ageGroup==="CHILD"&&v.consentKind!=="GUARDIAN")return "A child requires guardian consent.";
 if(v.consentKind!=="SELF"&&!v.representativeName.trim())return "Enter the guardian or representative name.";
 if(v.consentPurpose.trim().length<5)return "Enter the consent purpose (at least 5 characters).";
 if(!v.consentAcknowledged)return "Confirm consent acknowledgement.";
 return "";
}
type Page={summary:Summary;items:Item[];hasMore:boolean;nextCursor:string|null};
type DuplicateSuggestion={reference:string;maskedName:string;beneficiaryType:string;contactMatches:boolean};
type DuplicateResponse={advisory:boolean;items:DuplicateSuggestion[];hasMore:boolean};
type ActionHistory={action:string;revision:number;reason:string|null;at:string};
type VerificationHistory={decision:string;sourceRevision:number;at:string};
type ReviewInfo={status:string;caseNumber:string|null;revision?:number;canReview:boolean;caseRef:string|null;
 sourceRevision:number;sourceVerification:string;allowedDecisions?:string[];requiresCurrentPassword?:boolean;
 decisions?:{action:string;remarks:string;at:string}[]};
type Option={value:string;label:string};
type Options={canManageFoundation:boolean;canFilterProjects:boolean;branches:Option[];states:Option[];districts:Option[];blocks:Option[]};
type Form={identityProofType:string;identityProofLastFour:string;dateOfBirth:string;alternateMobile:string;email:string;village:string;address:string;motherName:string;guardianOccupation:string;annualFamilyIncome:string;incomeGroup:string;branchRef:string;name:string;contactMobile:string;representativeName:string;representativeContact:string;
 stateRef:string;districtRef:string;blockRef:string;beneficiaryCategory:string;beneficiaryType:string;gender:string;ageGroup:string;
 consentKind:string;consentPurpose:string;consentAcknowledged:boolean};
const empty=():Form=>({identityProofType:"",identityProofLastFour:"",dateOfBirth:"",alternateMobile:"",email:"",village:"",address:"",motherName:"",guardianOccupation:"",annualFamilyIncome:"",incomeGroup:"",branchRef:"",name:"",contactMobile:"",representativeName:"",representativeContact:"",
 stateRef:"",districtRef:"",blockRef:"",beneficiaryCategory:"",beneficiaryType:"",gender:"NOT_SPECIFIED",ageGroup:"NOT_SPECIFIED",
 consentKind:"SELF",consentPurpose:"Foundation beneficiary assistance",consentAcknowledged:false});
const card:CSSProperties={background:"var(--cg-surface,#fff)",border:"1px solid var(--cg-border)",borderRadius:12,padding:16};
const field:CSSProperties={display:"grid",gap:5,fontSize:13};
const input:CSSProperties={padding:"10px 12px",border:"1px solid var(--cg-border)",borderRadius:8,width:"100%",minWidth:0,font:"inherit"};
const primary:CSSProperties={padding:"10px 15px",borderRadius:8,border:0,color:"#fff",background:"var(--cg-accent,#2563eb)",cursor:"pointer",fontWeight:650};
const secondary:CSSProperties={padding:"10px 14px",borderRadius:8,border:"1px solid var(--cg-border)",background:"var(--cg-surface,#fff)",cursor:"pointer"};
const nice=(s:string)=>s.toLowerCase().replaceAll("_"," ").replace(/^./,x=>x.toUpperCase());
async function api<T>(p:string,method="GET",body?:Record<string,unknown>):Promise<T>{
 const r=await fetch("/api/beneficiaries"+p,{method,cache:"no-store",
  ...(body?{headers:{"Content-Type":"application/json"},body:JSON.stringify(body)}:{})});
 const v=await r.json().catch(()=>null);
 if(!r.ok||v===null)throw Object.assign(Error(v?.message??"Beneficiary information unavailable"),{status:r.status||503});
 return v as T;
}
function fromItem(x:Item):Form{
 return {branchRef:x.branchRef??"",name:x.name,contactMobile:x.contactMobile??"",dateOfBirth:x.dateOfBirth??"",identityProofType:x.identityProofType??"",identityProofLastFour:x.identityProofLastFour??"",alternateMobile:x.alternateMobile??"",email:x.email??"",village:x.village??"",address:x.address??"",motherName:x.motherName??"",guardianOccupation:x.guardianOccupation??"",annualFamilyIncome:x.annualFamilyIncome??"",incomeGroup:x.incomeGroup??"",
  representativeName:x.representativeName??"",representativeContact:x.representativeContact??"",
  stateRef:x.stateRef,districtRef:x.districtRef??"",blockRef:x.blockRef??"",beneficiaryCategory:x.beneficiaryCategory??"",beneficiaryType:x.beneficiaryType,
  gender:x.gender,ageGroup:x.ageGroup,consentKind:x.consentKind,
  consentPurpose:x.consentPurpose??"",consentAcknowledged:true};
}
const tabs=[["ALL","All"],["ACTIVE","Active"],["INACTIVE","Inactive"],["VERIFIED","Verified"],["PENDING","Pending verification"],["DRAFT","Drafts"],["SUBMITTED","Submitted"],["UNDER_REVIEW","Under review"],["RETURNED","Returned"],["REJECTED","Rejected"]] as const;
export function BeneficiariesWorkspace({initialRef,canManage,canLinkProjects,canManageLifecycle,canRevoke,canSubmitVerification,canReviewVerification,canReadEvidence,canUploadEvidence,canViewAssistance,canManageAssistance,canReviewAssistance,canDeliverAssistance,canIssueStock,canPreparePayment,canExportReports}:{
 initialRef?:string;canManage:boolean;canLinkProjects:boolean;canManageLifecycle:boolean;canRevoke:boolean;
 canSubmitVerification:boolean;canReviewVerification:boolean;canReadEvidence:boolean;canUploadEvidence:boolean;
 canViewAssistance:boolean;canManageAssistance:boolean;canReviewAssistance:boolean;canDeliverAssistance:boolean;canIssueStock:boolean;canPreparePayment:boolean;canExportReports:boolean;
}){
 const [page,setPage]=useState<Page|null>(null),[busyList,setBusyList]=useState(true),[error,setError]=useState(""),[notice,setNotice]=useState("");
 const [q,setQ]=useState(""),[search,setSearch]=useState(""),[tab,setTab]=useState("ALL"),[showFilters,setShowFilters]=useState(true),
  [branch,setBranch]=useState(""),[cursor,setCursor]=useState(""),[seen,setSeen]=useState<string[]>([]);
 const [genderFilter,setGenderFilter]=useState(""),[ageFilter,setAgeFilter]=useState(""),[typeFilter,setTypeFilter]=useState("");
 const [projectFilter,setProjectFilter]=useState(""),[projectSearch,setProjectSearch]=useState(""),[filterProjects,setFilterProjects]=useState<Option[]>([]);
 const [stateFilter,setStateFilter]=useState(""),[districtFilter,setDistrictFilter]=useState("");
 const [fromFilter,setFromFilter]=useState(""),[toFilter,setToFilter]=useState("");
 const [filterDistricts,setFilterDistricts]=useState<Option[]>([]),[filterBlocks,setFilterBlocks]=useState<Option[]>([]),[blocks,setBlocks]=useState<Option[]>([]);
 const [blockFilter,setBlockFilter]=useState(""),[categoryFilter,setCategoryFilter]=useState("");
 const [campaignFilter,setCampaignFilter]=useState(""),[filterCampaigns,setFilterCampaigns]=useState<Option[]>([]);
 const [appliedFilters,setAppliedFilters]=useState({gender:"",ageGroup:"",type:"",stateRef:"",districtRef:"",blockRef:"",category:"",registeredFrom:"",registeredTo:"",projectRef:"",campaignRef:""});
 const [epoch,setEpoch]=useState(0),[selected,setSelected]=useState<Item|null>(null),[detailLoading,setDetailLoading]=useState(false);
 const [opts,setOpts]=useState<Options|null>(null),[districts,setDistricts]=useState<Option[]>([]),
  [form,setForm]=useState<Form>(empty),[mode,setMode]=useState<"create"|"edit"|null>(null),
  [requestKey,setRequestKey]=useState(""),[saving,setSaving]=useState(false),[formError,setFormError]=useState("");
 const [projects,setProjects]=useState<Option[]>([]),[projectRef,setProjectRef]=useState(""),
  [linkKey,setLinkKey]=useState(""),[linking,setLinking]=useState(false);
 const [intakeProjects,setIntakeProjects]=useState<Option[]>([]),[intakeSelected,setIntakeSelected]=useState<Option[]>([]),[intakeQuery,setIntakeQuery]=useState(""),[intakeProjectIssue,setIntakeProjectIssue]=useState(""),[intakeProjectLoading,setIntakeProjectLoading]=useState(false);
 const [reason,setReason]=useState(""),[acting,setActing]=useState(false);
 const [duplicates,setDuplicates]=useState<DuplicateResponse|null>(null),
  [checkingDuplicates,setCheckingDuplicates]=useState(false);
 const [actionHistory,setActionHistory]=useState<ActionHistory[]>([]),[verificationHistory,setVerificationHistory]=useState<VerificationHistory[]>([]);
 const [review,setReview]=useState<ReviewInfo|null>(null),[reviewAction,setReviewAction]=useState("APPROVE");
 const [reviewRemarks,setReviewRemarks]=useState(""),[reviewPassword,setReviewPassword]=useState("");
 const [verificationBusy,setVerificationBusy]=useState(false);
 const submitKey=useRef(crypto.randomUUID()),decisionKey=useRef(crypto.randomUUID());
 const detailSeq=useRef(0),detailTarget=useRef(""),seq=useRef(0),drawer=useRef<HTMLElement|null>(null),focus=useRef<HTMLElement|null>(null);
 const update=(k:keyof Form,v:string|boolean)=>{setForm(x=>({...x,[k]:v}));setDuplicates(null);};
 useEffect(()=>{let live=true;void api<Options>("/options").then(v=>{if(live)setOpts(v);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[]);
 useEffect(()=>{if(initialRef)return;const id=++seq.current;setBusyList(true);setError("");
  const params=new URLSearchParams();if(search)params.set("q",search);if(branch)params.set("branchRef",branch);
  if(tab==="ACTIVE"||tab==="INACTIVE")params.set("lifecycle",tab);
  if(["VERIFIED","PENDING","DRAFT","SUBMITTED","UNDER_REVIEW","RETURNED","REJECTED"].includes(tab))params.set("verification",tab);
  for(const [k,v] of Object.entries(appliedFilters))if(v.trim())params.set(k,v.trim());
  if(cursor)params.set("cursor",cursor);
  void api<Page>("?"+params).then(v=>{if(seq.current===id)setPage(v);})
   .catch(e=>{if(seq.current===id){setPage(null);setError(e.message);}})
   .finally(()=>{if(seq.current===id)setBusyList(false);});
  return()=>{seq.current++;};
 },[initialRef,search,tab,branch,cursor,epoch,appliedFilters]);
 useEffect(()=>{let live=true;setFilterDistricts([]);if(stateFilter)void api<Options>("/options?"+new URLSearchParams({stateRef:stateFilter})).then(v=>{if(live)setFilterDistricts(v.districts);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[stateFilter]);
 useEffect(()=>{let live=true;setFilterBlocks([]);if(stateFilter&&districtFilter)void api<Options>("/options?"+new URLSearchParams({stateRef:stateFilter,districtRef:districtFilter})).then(v=>{if(live)setFilterBlocks(v.blocks);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[stateFilter,districtFilter]);
 useEffect(()=>{let live=true;setBlocks([]);if(form.stateRef&&form.districtRef)void api<Options>("/options?"+new URLSearchParams({stateRef:form.stateRef,districtRef:form.districtRef})).then(v=>{if(live)setBlocks(v.blocks);}).catch(e=>{if(live)setFormError(e.message);});return()=>{live=false;};},[form.stateRef,form.districtRef]);
 useEffect(()=>{let live=true;setDistricts([]);if(!form.stateRef)return;
  void api<Options>("/options?"+new URLSearchParams({stateRef:form.stateRef}))
   .then(v=>{if(live)setDistricts(v.districts);}).catch(e=>{if(live)setFormError(e.message);});
  return()=>{live=false;};
 },[form.stateRef]);
 useEffect(()=>{if(!mode||!drawer.current)return;const previous=document.activeElement;
  focus.current=previous instanceof HTMLElement?previous:null;drawer.current.focus();
  return()=>{if(focus.current?.isConnected)focus.current.focus();};
 },[mode]);
 useEffect(()=>{if(!selected||!canLinkProjects){setProjects([]);return;}
  let live=true;
  const params=new URLSearchParams({branchRef:selected.branchRef??""});
  void api<Option[]>("/eligible-projects?"+params).then(v=>{if(live)setProjects(v);})
   .catch(()=>{if(live)setProjects([]);});
  return()=>{live=false;};
 },[selected?.ref,selected?.branchRef,canLinkProjects,epoch]);
 useEffect(()=>{if(mode!=="create"||!canLinkProjects)return;let live=true;setIntakeProjectLoading(true);setIntakeProjectIssue("");setIntakeProjects([]);
  void api<Option[]>("/eligible-projects?"+new URLSearchParams({branchRef:form.branchRef,q:intakeQuery.trim()})).then(v=>{if(live)setIntakeProjects(v);}).catch(e=>{if(live)setIntakeProjectIssue(e instanceof Error?e.message:"Projects unavailable");}).finally(()=>{if(live)setIntakeProjectLoading(false);});return()=>{live=false;};
 },[mode,canLinkProjects,form.branchRef,intakeQuery]);
 const resetIntakeProjects=()=>{setIntakeProjects([]);setIntakeSelected([]);setIntakeQuery("");};
 const refresh=()=>{setEpoch(x=>x+1);};
 const loadCampaignFilters=async()=>{try{const v=await api<{items:Option[]}>("/campaign-report-options?"+new URLSearchParams({branchRef:branch,projectRef:projectFilter}));setFilterCampaigns(v.items);if(!v.items.some(x=>x.value===campaignFilter))setCampaignFilter("");}catch(e){setFilterCampaigns([]);setCampaignFilter("");setError(e instanceof Error?e.message:"Campaigns unavailable");}};
 const loadProjectFilters=async()=>{try{setFilterProjects(await api<Option[]>("/project-filter-options?"+new URLSearchParams({branchRef:branch,q:projectSearch.trim()})));}catch(e){setFilterProjects([]);setError(e instanceof Error?e.message:"Projects unavailable");}};
 const open= (kind:"create"|"edit")=>{
  setMode(kind);setFormError("");setNotice("");setDuplicates(null);resetIntakeProjects();setRequestKey(crypto.randomUUID());
  setForm(kind==="edit"&&selected?fromItem(selected):{...empty(),branchRef:opts&&!opts.canManageFoundation?opts.branches[0]?.value??"":""});
 };
 const choose=async(id:string)=>{
  const n=++detailSeq.current;
  if(detailTarget.current!==id){detailTarget.current=id;submitKey.current=crypto.randomUUID();decisionKey.current=crypto.randomUUID();}
  setDetailLoading(true);setSelected(null);setReview(null);setNotice("");
  try{
    const [detail,actions,verification,reviewState]=await Promise.all([
     api<Item>("/"+id),
     api<{items:ActionHistory[]}>("/"+id+"/history"),
     api<{items:VerificationHistory[]}>("/"+id+"/verification-history"),
      api<ReviewInfo>("/"+id+"/verification-review").catch(()=>null)
    ]);
    if(n!==detailSeq.current)return;
    setSelected(detail);setActionHistory(actions.items);setVerificationHistory(verification.items);
     setReview(reviewState);setReviewPassword("");setReviewRemarks("");
     if(!reviewState)setError("Independent verification service unavailable. Private intake is available; review actions are disabled until refresh.");
    setProjectRef("");setLinkKey(crypto.randomUUID());
   }
  catch(e){if(n===detailSeq.current)setError(e instanceof Error?e.message:"Beneficiary unavailable");}
  finally{if(n===detailSeq.current)setDetailLoading(false);}
 };
 const submitVerification=async()=>{
  if(!selected||verificationBusy||!canSubmitVerification)return;
  setVerificationBusy(true);setError("");
  try{
   const outcome=await api<{caseNumber:string;status:string}>("/"+selected.ref+"/submit-verification","POST",{
    requestKey:submitKey.current,expectedRevision:selected.revision});
   submitKey.current=crypto.randomUUID();
   await choose(selected.ref);refresh();
   setNotice("Submitted to independent CG-03 review: "+outcome.caseNumber);
  }catch(e){setError(e instanceof Error?e.message:"Cannot confirm verification submission. Reuse this request to retry.");}
  finally{setVerificationBusy(false);}
 };
 const decideVerification=async()=>{
  if(!selected||!review?.canReview||!review.caseRef||!review.revision||
    !canReviewVerification||verificationBusy)return;
  setVerificationBusy(true);setError("");
  try{
   const outcome=await api<{status:string}>("/verification-cases/"+review.caseRef+"/decide","POST",{
    requestKey:decisionKey.current,expectedRevision:review.revision,
    action:reviewAction,remarks:reviewRemarks,currentPassword:reviewPassword});
   decisionKey.current=crypto.randomUUID();
   setReviewPassword("");setReviewRemarks("");
   await choose(selected.ref);refresh();
   setNotice("Original CG-03 review outcome: "+nice(outcome.status));
  }catch(e){setError(e instanceof Error?e.message:"Review not confirmed. Check the current case before retrying.");}
  finally{setVerificationBusy(false);}
 };
 const checkDuplicates=async()=>{
  if(checkingDuplicates)return;
  if(form.name.trim().length<3&&!form.contactMobile.trim())return;
  setCheckingDuplicates(true);setFormError("");
  try{
   const params=new URLSearchParams({branchRef:form.branchRef,name:form.name.trim(),
    contactMobile:form.contactMobile.trim()});
   if(mode==="edit"&&selected)params.set("excludeRef",selected.ref);
   setDuplicates(await api<DuplicateResponse>("/duplicate-suggestions?"+params));
  }catch(e){setFormError(e instanceof Error?e.message:"Could not check possible matches");}
  finally{setCheckingDuplicates(false);}
 };
 const save=async(e:FormEvent|null,submitAfterSave=false)=>{
  e?.preventDefault();if(!canManage||saving||submitAfterSave&&!canSubmitVerification)return;setSaving(true);setFormError("");
  if(!form.consentAcknowledged){setFormError("Confirm that the person or guardian acknowledged this purpose.");setSaving(false);return;}
  const fieldIssue=validateIntake(form);if(fieldIssue){setFormError(fieldIssue);setSaving(false);return;}
  const body:Record<string,unknown>={...form,requestKey,
   branchRef:form.branchRef||null,stateRef:form.stateRef,districtRef:form.districtRef||null,
   contactMobile:form.contactMobile||null,representativeName:form.representativeName||null,
   representativeContact:form.representativeContact||null};
  if(mode==="edit"){delete body.branchRef;body.expectedRevision=selected?.revision;}
   else if(canLinkProjects&&intakeSelected.length)body.initialProjectRefs=intakeSelected.map(x=>x.value);
  try{
   const outcome=await api<{ref:string;revision:number}>(
    mode==="edit"?"/"+selected?.ref:"",mode==="edit"?"PATCH":"POST",body);
   setMode(null);refresh();
   if(submitAfterSave){const key=crypto.randomUUID();let message="",issue="";
    try{const result=await api<{caseNumber:string}>("/"+outcome.ref+"/submit-verification","POST",{requestKey:key,expectedRevision:outcome.revision});message="Saved and submitted for independent verification: "+result.caseNumber;}
    catch(e){issue=e instanceof Error?e.message:"Verification submission not confirmed.";message="Profile saved. Check its verification status before retrying.";}
    if(!initialRef&&!issue){router.push("/admin/beneficiaries/"+outcome.ref);}else{await choose(outcome.ref);if(issue){submitKey.current=key;setError(issue);}setNotice(message);refresh();}
   }else if(!initialRef){router.push("/admin/beneficiaries/"+outcome.ref);}else{await choose(outcome.ref);setNotice("Beneficiary saved as draft. Add required project links or evidence, then submit for verification.");}
  }catch(e){setFormError(e instanceof Error?e.message:"Result unknown. Refresh before retrying this request.");}
  finally{setSaving(false);}
 };
 const link=async()=>{
  if(!selected||!projectRef||linking)return;setLinking(true);setFormError("");
  try{
   await api("/"+selected.ref+"/project-links","POST",
    {requestKey:linkKey,expectedRevision:selected.revision,projectRef});
   setLinkKey(crypto.randomUUID());setProjectRef("");await choose(selected.ref);refresh();
   setNotice("Eligible project linked.");
  }catch(e){setError(e instanceof Error?e.message:"Project link not confirmed. Refresh before retrying.");}
  finally{setLinking(false);}
 };
 const unlink=async(linkRef:string)=>{
  if(!selected||acting)return;setActing(true);setError("");
  try{
   await api("/"+selected.ref+"/project-links","DELETE",
    {requestKey:crypto.randomUUID(),expectedRevision:selected.revision,linkRef});
   await choose(selected.ref);refresh();setNotice("Project link ended; historical association retained.");
  }catch(e){setError(e instanceof Error?e.message:"Could not end project link");}
  finally{setActing(false);}
 };
 const changeLifecycle=async()=>{
  if(!selected||acting||reason.trim().length<3)return;setActing(true);setError("");
  try{
   await api("/"+selected.ref+"/lifecycle","PATCH",{requestKey:crypto.randomUUID(),
    expectedRevision:selected.revision,lifecycle:selected.lifecycle==="ACTIVE"?"INACTIVE":"ACTIVE",reason});
   await choose(selected.ref);refresh();setReason("");setNotice("Beneficiary lifecycle updated.");
  }catch(e){setError(e instanceof Error?e.message:"Could not confirm lifecycle change");}
  finally{setActing(false);}
 };
 const revoke=async()=>{
  if(!selected||acting||reason.trim().length<3)return;setActing(true);setError("");
  try{
   await api("/"+selected.ref+"/revoke-consent","POST",
    {requestKey:crypto.randomUUID(),expectedRevision:selected.revision,reason});
   await choose(selected.ref);refresh();setReason("");setNotice("Consent withdrawn. Contact details are restricted.");
  }catch(e){setError(e instanceof Error?e.message:"Could not confirm consent withdrawal");}
  finally{setActing(false);}
 };
 const router=useRouter();
 useEffect(()=>{if(!initialRef)return;void choose(initialRef);return()=>{detailSeq.current++;};},[initialRef]);

 return <section className="cg06-reference" aria-label="Private beneficiaries"><div hidden={!!mode}>{!initialRef&&!selected&&!detailLoading&&<>


<div className="cg06-reference-kpis">{metrics.map(([key,label],i)=><section key={key} className="cg06-reference-kpi" style={card}><span aria-hidden="true" className="cg05-reference-kpi-icon" style={{background:["#5143a4","#1266c9","#db2777","#e66d2e","#079b27","#169c75"][i]}}>{["♙","♂","♀","◉","✓","✓"][i]}</span><div><small>{key==="male"?"Male Beneficiaries":key==="female"?"Female Beneficiaries":key==="children"?"Children (Under 18)":key==="active"?"Active Beneficiaries":key==="verified"?"Verified Beneficiaries":label}</small><strong>{busyList?"…":page?.summary?.[key]??"—"}</strong></div></section>)}</div><p className="cg06-reference-note">Counts reflect authorized scope and applied filters. Withdrawn consent is excluded from demographic, active and verified counts.</p>
  <div className="cg06-reference-dashboard"><div className="cg06-reference-main"><section style={card}><div className="cg06-reference-toolbar"><h2>Advanced Search &amp; Filters</h2><button type="button" style={secondary} aria-expanded={showFilters} onClick={()=>setShowFilters(v=>!v)}>{showFilters?"Hide Filters":"Show Filters"}</button></div>{showFilters&&<div className="cg06-reference-filters">
   <label style={{...field,flex:"2 1 220px"}}>Search Keyword
    <input style={input} value={q} onChange={e=>setQ(e.target.value)} maxLength={80} placeholder="Search permitted records"/></label>
   <label style={{...field,minWidth:180}}>Branch
    <select style={input} value={branch} onChange={e=>{detailSeq.current++;setDetailLoading(false);setSelected(null);setReview(null);setBranch(e.target.value);setProjectFilter("");setFilterProjects([]);setCampaignFilter("");setFilterCampaigns([]);setAppliedFilters(f=>({...f,projectRef:"",campaignRef:""}));setCursor("");setSeen([]);}}>
     <option value="">Current authorized scope</option>{opts?.branches.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>
   <ClassificationSelect kind="beneficiaryType" label="Beneficiary type" value={typeFilter} onChange={setTypeFilter} filter />
    <label style={field}>Gender<select style={input} value={genderFilter} onChange={e=>setGenderFilter(e.target.value)}><option value="">All</option>{["MALE","FEMALE","OTHER","NOT_SPECIFIED"].map(x=><option key={x} value={x}>{nice(x)}</option>)}</select></label>
    <label style={field}>Age group<select style={input} value={ageFilter} onChange={e=>setAgeFilter(e.target.value)}><option value="">All</option>{["CHILD","ADULT","SENIOR","NOT_SPECIFIED"].map(x=><option key={x} value={x}>{nice(x)}</option>)}</select></label>
    {opts?.canFilterProjects&&<div className="cg-ops-project-picker"><label style={field}>Find project<input style={input} maxLength={80} value={projectSearch} onChange={e=>setProjectSearch(e.target.value)} placeholder="Project name or code"/></label><button type="button" style={secondary} onClick={()=>void loadProjectFilters()}>Find</button><label className="cg-ops-project-select" style={field}>Project<select style={input} value={projectFilter} onChange={e=>{setProjectFilter(e.target.value);setCampaignFilter("");setFilterCampaigns([]);}}><option value="">All projects</option>{filterProjects.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label></div>}
    <label style={field}>State<select style={input} value={stateFilter} onChange={e=>{setStateFilter(e.target.value);setDistrictFilter("");setBlockFilter("");}}><option value="">All states</option>{opts?.states.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>
    <label style={field}>District<select style={input} disabled={!stateFilter} value={districtFilter} onChange={e=>{setDistrictFilter(e.target.value);setBlockFilter("");}}><option value="">All districts</option>{filterDistricts.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>
    <label style={field}>Block / location<select style={input} disabled={!districtFilter} value={blockFilter} onChange={e=>setBlockFilter(e.target.value)}><option value="">All blocks</option>{filterBlocks.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>
    <ClassificationSelect kind="beneficiaryCategory" label="Category" value={categoryFilter} onChange={setCategoryFilter} filter />
    <label style={field}>Registered from<input type="date" style={input} value={fromFilter} max={toFilter||undefined} onChange={e=>setFromFilter(e.target.value)}/></label>
    <label style={field}>Registered to<input type="date" style={input} value={toFilter} min={fromFilter||undefined} onChange={e=>setToFilter(e.target.value)}/></label>
    {canViewAssistance&&<div className="cg-ops-campaign-picker" style={field}><button type="button" style={secondary} onClick={()=>void loadCampaignFilters()}>Find permitted campaigns</button>{filterCampaigns.length>0&&<label style={field}>Campaign<select style={input} value={campaignFilter} onChange={e=>setCampaignFilter(e.target.value)}><option value="">All campaigns</option>{filterCampaigns.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>}</div>}
    <button type="button" style={primary} onClick={()=>{setSearch(q.trim());setAppliedFilters({gender:genderFilter,ageGroup:ageFilter,type:typeFilter,stateRef:stateFilter,districtRef:districtFilter,blockRef:blockFilter,category:categoryFilter,registeredFrom:fromFilter,registeredTo:toFilter,projectRef:projectFilter,campaignRef:campaignFilter});setCursor("");setSeen([]);}}>Apply Filters</button>
   <button type="button" style={secondary} onClick={()=>{setQ("");setSearch("");setBranch("");setTab("ALL");setGenderFilter("");setAgeFilter("");setTypeFilter("");setStateFilter("");setDistrictFilter("");setBlockFilter("");setCategoryFilter("");setFromFilter("");setToFilter("");setCampaignFilter("");setFilterCampaigns([]);setProjectFilter("");setProjectSearch("");setFilterProjects([]);setAppliedFilters({gender:"",ageGroup:"",type:"",stateRef:"",districtRef:"",blockRef:"",category:"",registeredFrom:"",registeredTo:"",projectRef:"",campaignRef:""});setCursor("");setSeen([]);}}>Reset</button>
  </div>}</section>
  {notice&&<p role="status" style={{color:"var(--cg-success,#166534)"}}>{notice}</p>}
  {error&&<p role="alert" style={{color:"var(--cg-danger,#b91c1c)"}}>{error}</p>}
   <section style={card}><div className="cg06-reference-toolbar">   <div className="cg05-task-tabs" role="tablist" aria-label="Beneficiary status">
    {tabs.map(([key,label])=><button type="button" role="tab" aria-selected={tab===key} key={key}
     onClick={()=>{setTab(key);setCursor("");setSeen([]);}}
     className={tab===key?"current":""}>
     {key==="ALL"?"All Beneficiaries":label}</button>)}
   </div>
{canManage&&<button type="button" style={primary} onClick={()=>open("create")}>＋ Add Beneficiary</button>}</div>
    {busyList?<p>Loading authorized beneficiaries…</p>:!page?<p>Beneficiary records unavailable. <button type="button" style={secondary} onClick={refresh}>Retry</button></p>:!page.items.length?<p className="cg05-reference-empty">No beneficiaries match the current filters.</p>:
<div className="cg05-task-table"><table className="cg06-reference-table"><thead><tr>{["Beneficiary ID","Full Name","Category","Beneficiary Type","Gender","Verification","Status","Actions"].map(x=><th key={x}>{x}</th>)}</tr></thead><tbody>{page.items.map(x=><tr key={x.ref} aria-selected={selected?.ref===x.ref}><td>{x.reference}</td><td><strong>{x.name}</strong></td><td>{x.beneficiaryCategory??"—"}</td><td>{x.beneficiaryType}</td><td>{nice(x.gender)}</td><td>{nice(x.verification)}</td><td>{nice(x.lifecycle)}</td><td><a className="cg-record-view-link" href={"/admin/beneficiaries/"+x.ref}>View</a></td></tr>)}</tbody></table></div>}
    <div style={{display:"flex",gap:8,marginTop:14}}>
     {seen.length>0&&<button type="button" style={secondary} onClick={()=>{
      setCursor(seen[seen.length-1]);setSeen(x=>x.slice(0,-1));}}>Previous</button>}
     {page?.hasMore&&page.nextCursor&&<button type="button" style={secondary} onClick={()=>{
      setSeen(x=>[...x,cursor]);setCursor(page.nextCursor!);}}>Next</button>}
    </div>
   </section><section style={card}><h2>Recent Beneficiary Activities</h2>{selected?<><small>Selected beneficiary: {selected.reference}</small>{actionHistory.length?actionHistory.slice(0,5).map((x,i)=><p key={i}>{nice(x.action)} · {new Date(x.at).toLocaleString("en-IN")}</p>):<p>No activity recorded for this beneficiary.</p>}</>:<p className="cg05-reference-empty">Select a beneficiary to view their recorded activities.</p>}</section></div><div className="cg06-reference-aside"><section style={card}><h2>Beneficiaries Overview</h2>{page?.summary?<div className="cg06-reference-summary">{metrics.map(([key,label])=><p key={key}><span>{label}</span><strong>{page.summary[key]}</strong></p>)}</div>:<p className="cg05-reference-empty">Current scope data unavailable.</p>}</section>{(canViewAssistance||canExportReports)&&<details style={card}><summary>Beneficiaries by Project &amp; Reports</summary><BeneficiaryReportPanel key={JSON.stringify([search,branch,tab,appliedFilters])} filters={{...appliedFilters,q:search,branchRef:branch,lifecycle:tab==="ACTIVE"||tab==="INACTIVE"?tab:"",verification:["VERIFIED","PENDING","DRAFT","SUBMITTED","UNDER_REVIEW","RETURNED","REJECTED"].includes(tab)?tab:""}} canView={canViewAssistance} canExport={canExportReports} onProject={(ref,label)=>{setProjectFilter(ref);setFilterProjects(xs=>xs.some(x=>x.value===ref)?xs:[...xs,{value:ref,label}]);setCampaignFilter("");setFilterCampaigns([]);setAppliedFilters(f=>({...f,projectRef:ref,campaignRef:""}));setCursor("");setSeen([]);}}/></details>}</div></div></>}{(initialRef||selected||detailLoading)&&<section className="cg-beneficiary-detail">
    <div className="cg-record-header"><div><small>Beneficiaries / Details</small><h1>Beneficiary Details</h1></div><a className="cg-record-back" href="/admin/beneficiaries">← Back to Beneficiaries</a></div>{error&&<p role="alert" className="cg-record-alert">{error}</p>}{notice&&<p role="status" className="cg-record-notice">{notice}</p>}
    {detailLoading?<p role="status" className="cg-record-state">Loading protected details…</p>:!selected?<div className="cg-record-state"><p>Beneficiary details could not be confirmed.</p>{initialRef&&<button className="cg-record-view-link" onClick={()=>void choose(initialRef)}>Retry</button>}</div>:
     <div className="cg-beneficiary-sections"><div className="cg-record-hero"><span className="cg-record-avatar" aria-hidden="true">{selected.name.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]?.toUpperCase()).join("")||"B"}</span><div><small>{selected.reference}</small><h2>{selected.name}</h2><div className="cg-record-badges"><span className="cg-record-badge">Verification: {nice(selected.verification)}</span><span className="cg-record-badge">Lifecycle: {nice(selected.lifecycle)}</span></div></div>{canManage&&!selected.consentRevoked&&selected.lifecycle==="ACTIVE"&&<button type="button" className="cg-record-view-link" onClick={()=>open("edit")}>Edit beneficiary</button>}</div><section className="cg-record-card"><h3>Profile information</h3><div className="cg-record-profile">
      <div>Contact: {selected.contactMobile??"Not recorded / restricted"}</div>{!selected.consentRevoked&&<details open><summary>Additional private profile details</summary><p>Identity proof: {selected.identityProofType??"Not recorded"} {selected.identityProofLastFour?"•••• "+selected.identityProofLastFour:""}</p><p>Registered by: {selected.registeredBy??"—"} · Last submitted by: {selected.lastSubmittedBy??"Not submitted"}</p><p>Date of birth: {selected.dateOfBirth??"Not recorded"} · Age: {selected.age??"Not recorded"}</p><p>Alternate mobile (with country code): {selected.alternateMobile??"Not recorded"}</p><p>Email: {selected.email??"Not recorded"}</p><p>Village / Area: {selected.village??"Not recorded"}</p><p>Full address: {selected.address??"Not recorded"}</p><p>Mother's name (optional): {selected.motherName??"Not recorded"}</p><p>Guardian occupation: {selected.guardianOccupation??"Not recorded"}</p><p>Annual family income (₹): {selected.annualFamilyIncome??"Not recorded"}</p><p>Income group (optional): {selected.incomeGroup??"Not recorded"}</p></details>}
      <div>Beneficiary type: {selected.beneficiaryType}</div><div>Category: {selected.beneficiaryCategory??"Not specified"}</div>
      <div>Consent: {selected.consentRevoked?"Withdrawn":nice(selected.consentKind)}</div></div></section><section className="cg-record-card"><h3>Evidence &amp; documents</h3>
      {canReadEvidence&&!selected.consentRevoked&&selected.lifecycle==="ACTIVE"&&<ProjectCoverPanel key={selected.ref+":"+selected.revision} projectRef={selected.ref} version={selected.revision} sourceKind="beneficiary" canUpload={canUploadEvidence&&(canManage||canDeliverAssistance)}/>}
      {(!canReadEvidence||selected.consentRevoked||selected.lifecycle!=="ACTIVE")&&<p>Evidence is not available for the current record or permissions.</p>}</section>{canViewAssistance&&!selected.consentRevoked&&<section className="cg-record-card"><h3>Assistance &amp; delivery</h3><AssistancePanel key={selected.ref+":"+selected.revision} beneficiary={selected} canManage={canManageAssistance} canReview={canReviewAssistance} canDeliver={canDeliverAssistance} canStock={canIssueStock} canFinance={canPreparePayment} canEvidence={canReadEvidence}/></section>}<section className="cg-record-card"><h3>Verification &amp; approval</h3>

      {selected.verification!=="VERIFIED"&&<p style={{fontSize:12,color:"var(--cg-muted)"}}>
       Independent verification requires the CG-03 reviewer workflow. This screen never self-approves.</p>}
      {!review&&<div role="status">Independent verification unavailable. <button type="button" style={secondary} onClick={()=>void choose(selected.ref)}>Refresh details</button></div>}
       {review&&<div style={{...card,display:"grid",gap:8}}>
        <strong>CG-03 independent verification &amp; approval</strong>
        <div>Case: {review.caseNumber??"Not submitted"} · {nice(review.status)}</div>
        {canSubmitVerification&&!selected.consentRevoked&&selected.lifecycle==="ACTIVE"&&
         ["DRAFT","RETURNED","REJECTED"].includes(selected.verification)&&
         <button type="button" style={primary} disabled={verificationBusy}
          onClick={()=>void submitVerification()}>
          {verificationBusy?"Submitting…":"Submit for independent verification"}</button>}
        {canReviewVerification&&review.canReview&&review.caseRef&&
         <div style={{display:"grid",gap:8}}>
          <label style={field}>Review decision
           <select style={input} value={reviewAction} onChange={e=>{
            setReviewAction(e.target.value);decisionKey.current=crypto.randomUUID();}}>
            {["APPROVE","RETURN","REJECT"].map(x=><option key={x} value={x}>{nice(x)}</option>)}</select></label>
          <label style={field}>Review remarks
           <textarea style={input} rows={2} maxLength={500} value={reviewRemarks}
            onChange={e=>setReviewRemarks(e.target.value)}/></label>
          <label style={field}>Current Foundation password
           <input type="password" autoComplete="off" style={input} value={reviewPassword}
            onChange={e=>setReviewPassword(e.target.value)}/></label>
          <button type="button" style={primary} disabled={verificationBusy||reviewPassword.length<8||
           (reviewAction!=="APPROVE"&&reviewRemarks.trim().length<3)}
           onClick={()=>void decideVerification()}>Confirm independent decision</button>
         </div>}
       </div>}
       </section>
      <section className="cg-record-card"><h3>Linked projects</h3>
      {selected.projectLinks?.length?selected.projectLinks.map(x=><div key={x.ref} style={{display:"flex",gap:8,justifyContent:"space-between",alignItems:"center"}}>
       <span>{x.projectName}</span>
       {canLinkProjects&&!selected.consentRevoked&&<button type="button" style={secondary} disabled={acting}
        onClick={()=>void unlink(x.ref)}>Unlink</button>}</div>):<p style={{color:"var(--cg-muted)"}}>No eligible project linked. A project is optional.</p>}
      {canLinkProjects&&!selected.consentRevoked&&selected.lifecycle==="ACTIVE"&&
       <div style={{display:"flex",gap:8,flexWrap:"wrap"}}>
        <select aria-label="Eligible active project" value={projectRef} style={{...input,flex:1}}
         onChange={e=>{setProjectRef(e.target.value);setLinkKey(crypto.randomUUID());}}>
         <option value="">Choose an eligible project</option>{projects.filter(x=>!selected.projectLinks?.some(y=>y.projectRef===x.value)).map(x=>
          <option key={x.value} value={x.value}>{x.label}</option>)}</select>
        <button type="button" style={secondary} disabled={!projectRef||linking} onClick={()=>void link()}>Link</button>
       </div>}
      </section><section className="cg-record-card"><h3>Source history</h3>
       {actionHistory.length?<div style={{display:"grid",gap:6}}>
        {actionHistory.map((entry,i)=><div key={i} style={{fontSize:12,padding:8,border:"1px solid var(--cg-border)",borderRadius:6}}>
         <strong>{nice(entry.action)}</strong> · Revision {entry.revision} · {new Date(entry.at).toLocaleString("en-IN")}
         {entry.reason&&<p style={{marginBottom:0}}>{entry.reason}</p>}
        </div>)}
       </div>:<p>No action history is available.</p>}
       </section><section className="cg-record-card"><h3>Verification history</h3>
       {verificationHistory.length?<div style={{display:"grid",gap:5}}>
        {verificationHistory.map((entry,i)=><div key={i} style={{fontSize:12}}>
         {nice(entry.decision)} · Revision {entry.sourceRevision} · {new Date(entry.at).toLocaleString("en-IN")}
        </div>)}</div>:<p>Not submitted for independent verification yet.</p>}
       </section>{(canManageLifecycle||canRevoke)&&<section className="cg-record-card"><h3>Status &amp; consent</h3><div style={{borderTop:"1px solid var(--cg-border)",paddingTop:12,display:"grid",gap:8}}>
       <label style={field}>Reason for a status or consent change
        <input style={input} value={reason} onChange={e=>setReason(e.target.value)} maxLength={300}/></label>
       {canManageLifecycle&&<button type="button" style={secondary} disabled={acting||reason.trim().length<3}
        onClick={()=>void changeLifecycle()}>{selected.lifecycle==="ACTIVE"?"Mark inactive":"Reactivate"}</button>}
       {canRevoke&&!selected.consentRevoked&&<button type="button" style={secondary}
        disabled={acting||reason.trim().length<3} onClick={()=>void revoke()}>Record consent withdrawal</button>}
      </div></section>}
     </div>}
   </section>}</div>
  {mode&&<section className="cg06-reference-submission cg06-reference-intake-page" aria-labelledby="beneficiary-form-title" tabIndex={-1} ref={drawer}>
    <div style={{display:"flex",justifyContent:"space-between",alignItems:"center",gap:12}}>
     <h2 id="beneficiary-form-title">{mode==="create"?"Add New Beneficiary – Submission Form":"Edit Beneficiary"}</h2>
     <button type="button" style={secondary} disabled={saving} onClick={()=>setMode(null)}>Close</button></div>
    <p className="cg06-reference-intake-banner">Register a new beneficiary privately and save the completed profile before independent verification.</p>
    <form onSubmit={e=>void save(e)} className="cg06-reference-intake"><div className="cg06-intake-sections" aria-label="Registration sections"><a href="#cg06-intake-basic">1. Basic Details</a>{mode==="create"&&canLinkProjects&&<a href="#cg06-intake-project">2. Project Association</a>}<a href="#cg06-intake-review">Review &amp; Submit</a></div><div className="cg06-reference-intake-grid"><div className="cg06-reference-main" id="cg06-intake-basic"><section className="cg06-reference-intake-card" style={card}><h3>1. Basic Information</h3><div className="cg06-reference-intake-fields"><label style={field}>Full name<input required style={input} value={form.name} maxLength={160}
      onChange={e=>update("name",e.target.value)}/></label><label style={field}>Gender (optional)
      <select style={input} value={form.gender} onChange={e=>update("gender",e.target.value)}>
       {["NOT_SPECIFIED","FEMALE","MALE","OTHER"].map(x=><option key={x} value={x}>{nice(x)}</option>)}</select></label><label style={field}>Date of Birth (optional)<input type="date" style={input} value={form.dateOfBirth} onChange={e=>update("dateOfBirth",e.target.value)}/></label><label style={field}>Age (automatic)<output>{agePreview(form.dateOfBirth)??"Not recorded"}</output></label><label style={field}>Age group (when DOB not recorded)
      <select style={input} disabled={!!form.dateOfBirth} value={agePreview(form.dateOfBirth)===null?form.ageGroup:(agePreview(form.dateOfBirth)??0)<18?"CHILD":(agePreview(form.dateOfBirth)??0)>=60?"SENIOR":"ADULT"} onChange={e=>update("ageGroup",e.target.value)}>
       {["NOT_SPECIFIED","CHILD","ADULT","SENIOR"].map(x=><option key={x} value={x}>{nice(x)}</option>)}</select></label><ClassificationSelect kind="beneficiaryType" label="Beneficiary type" value={form.beneficiaryType} onChange={v=>update("beneficiaryType",v)} required disabled={saving}/><ClassificationSelect kind="beneficiaryCategory" label="Category (optional)" value={form.beneficiaryCategory} onChange={v=>update("beneficiaryCategory",v)} disabled={saving}/></div></section><section className="cg06-reference-intake-card" style={card}><h3>2. Contact Information</h3><div className="cg06-reference-intake-fields"><label style={field}>Contact (optional, with country code)
      <input style={input} inputMode="tel" value={form.contactMobile} maxLength={16}
       placeholder="+919876543210" onChange={e=>update("contactMobile",e.target.value)}/></label><label style={field}>Alternate mobile (with country code)<input style={input} value={form.alternateMobile} maxLength={16} onChange={e=>update("alternateMobile",e.target.value)}/></label><label style={field}>Email<input style={input} value={form.email} maxLength={254} onChange={e=>update("email",e.target.value)}/></label></div></section><section className="cg06-reference-intake-card" style={card}><h3>3. Address Details</h3><div className="cg06-reference-intake-fields"><label style={field}>Village / Area<input style={input} value={form.village} maxLength={160} onChange={e=>update("village",e.target.value)}/></label><label style={field}>Full address<input style={input} value={form.address} maxLength={500} onChange={e=>update("address",e.target.value)}/></label>{mode==="create"&&<label style={field}>Operating branch
      <select style={input} value={form.branchRef} disabled={saving} onChange={e=>{resetIntakeProjects();update("branchRef",e.target.value);}}>
       {opts?.canManageFoundation?<option value="">Foundation-wide</option>:<option value="" disabled>Choose an operating branch</option>}{opts?.branches.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>}<label style={field}>State<select required style={input} value={form.stateRef}
      onChange={e=>setForm(x=>({...x,stateRef:e.target.value,districtRef:"",blockRef:""}))}>
      <option value="">Select a current state</option>{opts?.states.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>
     <label style={field}>District (optional)<select style={input} value={form.districtRef}
      onChange={e=>setForm(x=>({...x,districtRef:e.target.value,blockRef:""}))}>
      <option value="">Not selected</option>{districts.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label>
      <label style={field}>Block / location (optional)<select style={input} value={form.blockRef} disabled={!form.districtRef} onChange={e=>update("blockRef",e.target.value)}><option value="">Not selected</option>{blocks.map(x=><option key={x.value} value={x.value}>{x.label}</option>)}</select></label></div></section><section className="cg06-reference-intake-card" style={card}><h3>4. Additional Details &amp; Consent</h3><div className="cg06-reference-intake-fields"><label style={field}>Identity proof type (optional)<input style={input} maxLength={40} value={form.identityProofType} onChange={e=>update("identityProofType",e.target.value)} placeholder="Aadhaar or other permitted proof"/></label><label style={field}>Last four characters only<input style={input} maxLength={4} value={form.identityProofLastFour} onChange={e=>update("identityProofLastFour",e.target.value)}/><small>Do not enter a full identity number.</small></label><label style={field}>Mother's name (optional)<input style={input} value={form.motherName} maxLength={160} onChange={e=>update("motherName",e.target.value)}/></label><ClassificationSelect kind="guardianOccupation" label="Guardian occupation" value={form.guardianOccupation} onChange={v=>update("guardianOccupation",v)} disabled={saving}/><label style={field}>Annual family income (₹)<input style={input} value={form.annualFamilyIncome} maxLength={15} onChange={e=>update("annualFamilyIncome",e.target.value)}/></label><ClassificationSelect kind="incomeGroup" label="Income group (optional)" value={form.incomeGroup} onChange={v=>update("incomeGroup",v)} disabled={saving}/><label style={field}>Consent given by<select style={input} value={form.consentKind}
      onChange={e=>update("consentKind",e.target.value)}>
      {["SELF","GUARDIAN","REPRESENTATIVE"].map(x=><option key={x} value={x}>{nice(x)}</option>)}</select></label>
     {form.consentKind!=="SELF"&&<>
      <label style={field}>Guardian / representative name<input required style={input}
       value={form.representativeName} maxLength={160} onChange={e=>update("representativeName",e.target.value)}/></label>
      <label style={field}>Guardian contact (optional)<input style={input} inputMode="tel"
       value={form.representativeContact} onChange={e=>update("representativeContact",e.target.value)}/></label>
     </>}
     <label style={field}>Purpose of registration<input required style={input}
      value={form.consentPurpose} maxLength={240} onChange={e=>update("consentPurpose",e.target.value)}/></label>
     <label style={{display:"flex",gap:8,alignItems:"start",fontSize:13}}>
      <input type="checkbox" required checked={form.consentAcknowledged}
       onChange={e=>update("consentAcknowledged",e.target.checked)}/>
      I confirm that the beneficiary or authorized representative acknowledged this stated purpose.</label></div></section></div><div className="cg06-reference-main cg06-reference-benefits" id="cg06-intake-project">{mode==="create"&&canLinkProjects&&<section className="cg06-reference-intake-card" style={card}><h3>5. Project Association (optional)</h3><p>Choose active projects in the operating branch. Associations are saved together with the beneficiary.</p><label style={field}>Search projects<input style={input} value={intakeQuery} maxLength={80} disabled={saving} onChange={e=>setIntakeQuery(e.target.value)}/></label>{intakeProjectLoading?<p role="status">Loading projects…</p>:intakeProjectIssue?<p role="alert">{intakeProjectIssue}</p>:!intakeProjects.length?<p>No eligible projects found.</p>:<div style={{maxHeight:220,overflowY:"auto",display:"grid",gap:8}}>{intakeProjects.map(x=><label key={x.value}><input type="checkbox" checked={intakeSelected.some(y=>y.value===x.value)} disabled={saving||intakeSelected.length>=20&&!intakeSelected.some(y=>y.value===x.value)} onChange={e=>{const checked=e.target.checked;setIntakeSelected(xs=>checked?[...xs,x]:xs.filter(y=>y.value!==x.value));}}/> {x.label}</label>)}</div>}<p>{intakeSelected.length} selected (maximum 20)</p>{intakeSelected.map(x=><button key={x.value} type="button" style={secondary} disabled={saving} onClick={()=>setIntakeSelected(xs=>xs.filter(y=>y.value!==x.value))}>Remove {x.label}</button>)}</section>}<section style={card}><h3>Possible Existing Records</h3><div style={{...card,display:"grid",gap:8}}>
       <strong style={{fontSize:13}}>Possible existing records (optional check)</strong>
       <p style={{margin:0,fontSize:12,color:"var(--cg-muted)"}}>
        A family may share a phone or name. Matches are suggestions only; two people may have separate profiles.</p>
       <button type="button" style={secondary} disabled={checkingDuplicates}
        onClick={()=>void checkDuplicates()}>
        {checkingDuplicates?"Checking permitted records…":"Check possible matches"}</button>
       {duplicates&&<div aria-live="polite" style={{fontSize:12}}>
        {!duplicates.items.length?<span>No possible matches in this branch.</span>:
         <div style={{display:"grid",gap:5}}>{duplicates.items.map(x=><div key={x.reference}>
          {x.maskedName} · {x.beneficiaryType} · {x.reference}
          {x.contactMatches?" · Same contact":""}</div>)}
         {duplicates.hasMore&&<p>Other possible matches exist. Narrow the search.</p>}</div>}
        <p>Do not merge or overwrite records automatically.</p></div>}
      </div></section></div><aside id="cg06-intake-review" className="cg06-reference-aside"><section style={card}><h3>Beneficiary Summary</h3><div className="cg06-reference-summary"><p><span>Name</span><strong>{form.name||"—"}</strong></p><p><span>Type</span><strong>{form.beneficiaryType||"—"}</strong></p><p><span>Category</span><strong>{form.beneficiaryCategory||"—"}</strong></p><p><span>Project</span><strong>{mode==="create"?(intakeSelected.map(x=>x.label).join(", ")||"—"):(selected?.projectLinks?.map(x=>x.projectName).join(", ")||"—")}</strong></p><p><span>Consent</span><strong>{form.consentAcknowledged?"Acknowledged":"Not acknowledged"}</strong></p><p><span>Status</span><strong>{mode==="create"?"Not yet saved":nice(selected?.verification??"DRAFT")}</strong></p></div></section><section style={card}><h3>Verification &amp; Approval</h3><ol><li>Save the private beneficiary profile with acknowledged consent.</li><li>Choose optional permitted projects during registration and attach protected documents after saving.</li><li>Submit for independent verification from the beneficiary details.</li></ol><small>Assistance is recorded using the existing authorized assistance workflow.</small></section></aside></div>
     {formError&&<p role="alert" style={{color:"var(--cg-danger,#b91c1c)"}}>{formError}</p>}
     <div className="cg06-reference-intake-footer"><button type="button" style={secondary} disabled={saving} onClick={()=>setMode(null)}>← Back to Beneficiaries</button><div style={{flex:1}}/><button type="button" style={secondary} disabled={saving||!!formError} onClick={()=>open(mode)}>Reset Form</button>
      <button type="submit" style={secondary} disabled={saving}>{saving?"Saving…":mode==="create"?"Save as Draft":"Save Changes as Draft"}</button>{canSubmitVerification&&<button type="button" style={primary} disabled={saving} onClick={()=>void save(null,true)}>Save &amp; Submit</button>}
     </div>
    </form>
   </section>}
 </section>;
}
