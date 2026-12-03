import {NativeClassificationSelect} from "../projects/native-classification-select";
import {NativeBeneficiaryReportPanel} from "./native-beneficiary-report-panel";
import {NativeAssistancePanel} from "./native-assistance-panel";
import {NativeProjectCoverPanel} from "../projects/native-project-cover-panel";
import React,{useCallback,useEffect,useRef,useState} from "react";
import {ActivityIndicator,Modal,Pressable,ScrollView,Text,TextInput,View} from "react-native";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {careGangaTheme as theme} from "../../../../../packages/design-tokens/src/index";
type Option={value:string;label:string};
type Options={canManageFoundation:boolean;canFilterProjects:boolean;branches:Option[];states:Option[];districts:Option[];blocks:Option[]};
type Item={identityProofType?:string|null;identityProofLastFour?:string|null;registeredBy?:string|null;lastSubmittedBy?:string|null;dateOfBirth?:string|null;age?:number|null;alternateMobile?:string|null;email?:string|null;village?:string|null;address?:string|null;motherName?:string|null;guardianOccupation?:string|null;annualFamilyIncome?:string|null;incomeGroup?:string|null;ref:string;reference:string;name:string;contactMobile:string|null;representativeName:string|null;
 representativeContact:string|null;branchRef:string|null;stateRef:string;districtRef:string|null;blockRef:string|null;beneficiaryCategory:string|null;beneficiaryType:string;
 gender:string;ageGroup:string;consentKind:string;consentPurpose:string|null;consentRevoked:boolean;
 verification:string;lifecycle:string;revision:number;projectLinks?:{ref:string;projectRef:string;projectName:string}[]};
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
type Page={summary:Summary;items:Item[];nextCursor:string|null;hasMore:boolean};
type DuplicateSuggestion={reference:string;maskedName:string;beneficiaryType:string;contactMatches:boolean};
type DuplicateResponse={advisory:boolean;items:DuplicateSuggestion[];hasMore:boolean};
type ActionHistory={action:string;revision:number;reason:string|null;at:string};
type VerificationHistory={decision:string;sourceRevision:number;at:string};
type ReviewInfo={status:string;caseNumber:string|null;revision?:number;canReview:boolean;caseRef:string|null;
 sourceRevision:number;sourceVerification:string;allowedDecisions?:string[];requiresCurrentPassword?:boolean;
 decisions?:{action:string;remarks:string;at:string}[]};
type Form={identityProofType:string;identityProofLastFour:string;dateOfBirth:string;alternateMobile:string;email:string;village:string;address:string;motherName:string;guardianOccupation:string;annualFamilyIncome:string;incomeGroup:string;branchRef:string;name:string;contactMobile:string;representativeName:string;representativeContact:string;
 stateRef:string;districtRef:string;blockRef:string;beneficiaryCategory:string;beneficiaryType:string;gender:string;ageGroup:string;consentKind:string;
 consentPurpose:string;consentAcknowledged:boolean};
const blank=():Form=>({identityProofType:"",identityProofLastFour:"",dateOfBirth:"",alternateMobile:"",email:"",village:"",address:"",motherName:"",guardianOccupation:"",annualFamilyIncome:"",incomeGroup:"",branchRef:"",name:"",contactMobile:"",representativeName:"",representativeContact:"",
 stateRef:"",districtRef:"",blockRef:"",beneficiaryCategory:"",beneficiaryType:"",gender:"NOT_SPECIFIED",ageGroup:"NOT_SPECIFIED",consentKind:"SELF",
 consentPurpose:"Foundation beneficiary assistance",consentAcknowledged:false});
const fromItem=(x:Item):Form=>({...blank(),branchRef:x.branchRef??"",name:x.name,contactMobile:x.contactMobile??"",dateOfBirth:x.dateOfBirth??"",identityProofType:x.identityProofType??"",identityProofLastFour:x.identityProofLastFour??"",alternateMobile:x.alternateMobile??"",email:x.email??"",village:x.village??"",address:x.address??"",motherName:x.motherName??"",guardianOccupation:x.guardianOccupation??"",annualFamilyIncome:x.annualFamilyIncome??"",incomeGroup:x.incomeGroup??"",
 representativeName:x.representativeName??"",representativeContact:x.representativeContact??"",stateRef:x.stateRef,
 districtRef:x.districtRef??"",blockRef:x.blockRef??"",beneficiaryCategory:x.beneficiaryCategory??"",beneficiaryType:x.beneficiaryType,gender:x.gender,ageGroup:x.ageGroup,
 consentKind:x.consentKind,consentPurpose:x.consentPurpose??"",consentAcknowledged:true});
const capitalize=(s:string)=>s.toLowerCase().replaceAll("_"," ").replace(/^./,x=>x.toUpperCase());
const actionStyle={padding:12,borderRadius:10,backgroundColor:"#1D4ED8",marginTop:8} as const;
const textStyle={fontSize:14,color:"#0F172A"} as const;
const labelStyle={fontSize:12,fontWeight:"600",color:"#334155",marginBottom:4} as const;
function Button({label,onPress,disabled=false,outline=false}:{label:string;onPress:()=>void;disabled?:boolean;outline?:boolean}){
 return <Pressable accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled}
  onPress={onPress} style={{...actionStyle,backgroundColor:outline?"#EFF6FF":disabled?"#94A3B8":"#1D4ED8",
   borderColor:"#BFDBFE",borderWidth:outline?1:0}}>
  <Text style={{color:outline?"#1D4ED8":"white",fontWeight:"700",textAlign:"center"}}>{label}</Text>
 </Pressable>;
}
function Select({title,selected,items,onSelect}:{title:string;selected:string;items:Option[];onSelect:(x:string)=>void}){
 return <View style={{marginBottom:10}}>
  <Text style={labelStyle}>{title}</Text>
  <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{maxHeight:46}}
   contentContainerStyle={{gap:7}}>
   {items.map(x=><Pressable key={x.value} onPress={()=>onSelect(x.value)} accessibilityRole="button"
    accessibilityState={{selected:selected===x.value}}
    style={{padding:10,borderRadius:9,borderWidth:1,
     borderColor:selected===x.value?"#1D4ED8":"#CBD5E1",
     backgroundColor:selected===x.value?"#DBEAFE":"white"}}>
    <Text style={{fontSize:12,color:"#0F172A"}}>{x.label}</Text></Pressable>)}
  </ScrollView>
 </View>;
}
const enumOptions=(items:string[]):Option[]=>items.map(x=>({value:x,label:capitalize(x)}));
export function NativeBeneficiariesWorkspace({token,onExpired,canManage,canLinkProjects,canManageLifecycle,canRevoke,canSubmitVerification,canReviewVerification,canReadEvidence,canUploadEvidence,canViewAssistance,canManageAssistance,canReviewAssistance,canDeliverAssistance,canIssueStock,canPreparePayment,canExportReports}:{
 token:string;onExpired:()=>void;canManage:boolean;canLinkProjects:boolean;canManageLifecycle:boolean;canRevoke:boolean;
 canSubmitVerification:boolean;canReviewVerification:boolean;canReadEvidence:boolean;canUploadEvidence:boolean;
 canViewAssistance:boolean;canManageAssistance:boolean;canReviewAssistance:boolean;canDeliverAssistance:boolean;canIssueStock:boolean;canPreparePayment:boolean;canExportReports:boolean;
}){
 const [page,setPage]=useState<Page|null>(null),[selected,setSelected]=useState<Item|null>(null);
 const [opts,setOpts]=useState<Options|null>(null),[districts,setDistricts]=useState<Option[]>([]);
 const [q,setQ]=useState(""),[search,setSearch]=useState(""),[tab,setTab]=useState("ALL"),[showFilters,setShowFilters]=useState(false),[branch,setBranch]=useState("");
 const [genderFilter,setGenderFilter]=useState(""),[ageFilter,setAgeFilter]=useState(""),[typeFilter,setTypeFilter]=useState("");
 const [projectFilter,setProjectFilter]=useState(""),[projectSearch,setProjectSearch]=useState(""),[filterProjects,setFilterProjects]=useState<Option[]>([]);
 const [stateFilter,setStateFilter]=useState(""),[districtFilter,setDistrictFilter]=useState("");
 const [fromFilter,setFromFilter]=useState(""),[toFilter,setToFilter]=useState("");
 const [filterDistricts,setFilterDistricts]=useState<Option[]>([]),[filterBlocks,setFilterBlocks]=useState<Option[]>([]),[blocks,setBlocks]=useState<Option[]>([]);
 const [blockFilter,setBlockFilter]=useState(""),[categoryFilter,setCategoryFilter]=useState("");
 const [campaignFilter,setCampaignFilter]=useState(""),[filterCampaigns,setFilterCampaigns]=useState<Option[]>([]);
 const [appliedFilters,setAppliedFilters]=useState({gender:"",ageGroup:"",type:"",stateRef:"",districtRef:"",blockRef:"",category:"",registeredFrom:"",registeredTo:"",projectRef:"",campaignRef:""});
 const [cursor,setCursor]=useState(""),[history,setHistory]=useState<string[]>([]);
 const [auditHistory,setAuditHistory]=useState<ActionHistory[]>([]),[verificationHistory,setVerificationHistory]=useState<VerificationHistory[]>([]);
 const [review,setReview]=useState<ReviewInfo|null>(null),[reviewAction,setReviewAction]=useState("APPROVE");
 const [reviewRemarks,setReviewRemarks]=useState(""),[reviewPassword,setReviewPassword]=useState("");
 const [verificationBusy,setVerificationBusy]=useState(false);
 const [submitKey,setSubmitKey]=useState(Crypto.randomUUID),[decisionKey,setDecisionKey]=useState(Crypto.randomUUID);
 const [refreshKey,setRefreshKey]=useState(0),[loading,setLoading]=useState(false),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [mode,setMode]=useState<"create"|"edit"|null>(null),[draft,setDraft]=useState(blank);
 const [commandKey,setCommandKey]=useState(""),[projects,setProjects]=useState<Option[]>([]);
 const [projectRef,setProjectRef]=useState(""),[linkKey,setLinkKey]=useState(""),[reason,setReason]=useState("");
 const [intakeProjects,setIntakeProjects]=useState<Option[]>([]),[intakeSelected,setIntakeSelected]=useState<Option[]>([]),[intakeQuery,setIntakeQuery]=useState(""),[intakeProjectIssue,setIntakeProjectIssue]=useState(""),[intakeProjectLoading,setIntakeProjectLoading]=useState(false);
 const [duplicates,setDuplicates]=useState<DuplicateResponse|null>(null),
  [checkingDuplicates,setCheckingDuplicates]=useState(false);
 const change=(key:keyof Form,value:string|boolean)=>{setDraft(f=>({...f,[key]:value}));setDuplicates(null);};
 const api=useCallback(async<T,>(path:string,method="GET",body?:Record<string,unknown>):Promise<T>=>{
  const r=await identityRequest("/api/v1/beneficiaries"+path,{cache:"no-store",method,
   headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},
   ...(body?{body:JSON.stringify(body)}:{})});
  if(r.status===401){onExpired();throw Error("Sign in again.");}
  const v=await r.json().catch(()=>null);
  if(!r.ok||v===null)throw Error(r.status===403?"Your current role or branch cannot perform this action.":
   r.status===404?"Beneficiary unavailable.":r.status===409?"The record changed. Refresh to continue.":
   r.status===400?"Check the beneficiary details.":"Outcome unavailable. Refresh before retrying.");
  return v as T;
 },[token,onExpired]);
 useEffect(()=>{let active=true;void api<Options>("/options")
  .then(x=>{if(active)setOpts(x);}).catch(e=>{if(active)setError(String(e.message));});
  return()=>{active=false;};},[api]);
 useEffect(()=>{let active=true;setDistricts([]);
  if(draft.stateRef)void api<Options>("/options?"+new URLSearchParams({stateRef:draft.stateRef}))
   .then(x=>{if(active)setDistricts(x.districts);})
   .catch(e=>{if(active)setError(String(e.message));});
  return()=>{active=false;};},[draft.stateRef,api]);
 useEffect(()=>{let live=true;setLoading(true);
  const p=new URLSearchParams();
  if(search)p.set("q",search);if(branch)p.set("branchRef",branch);if(tab==="ACTIVE"||tab==="INACTIVE")p.set("lifecycle",tab);
  if(["VERIFIED","PENDING","DRAFT","SUBMITTED","UNDER_REVIEW","RETURNED","REJECTED"].includes(tab))p.set("verification",tab);
  for(const [k,v] of Object.entries(appliedFilters))if(v.trim())p.set(k,v.trim());
   if(cursor)p.set("cursor",cursor);
  void api<Page>("?"+p).then(x=>{if(live)setPage(x);})
   .catch(e=>{if(live){setPage(null);setError(e.message);}})
   .finally(()=>{if(live)setLoading(false);});
  return()=>{live=false;};
 },[search,tab,branch,cursor,refreshKey,api,appliedFilters]);
 useEffect(()=>{let live=true;setFilterDistricts([]);if(stateFilter)void api<Options>("/options?"+new URLSearchParams({stateRef:stateFilter})).then(v=>{if(live)setFilterDistricts(v.districts);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[stateFilter,api]);
 useEffect(()=>{let live=true;setFilterBlocks([]);if(stateFilter&&districtFilter)void api<Options>("/options?"+new URLSearchParams({stateRef:stateFilter,districtRef:districtFilter})).then(v=>{if(live)setFilterBlocks(v.blocks);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[stateFilter,districtFilter,api]);
 useEffect(()=>{let live=true;setBlocks([]);if(draft.stateRef&&draft.districtRef)void api<Options>("/options?"+new URLSearchParams({stateRef:draft.stateRef,districtRef:draft.districtRef})).then(v=>{if(live)setBlocks(v.blocks);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[draft.stateRef,draft.districtRef,api]);
 const detailSeq=useRef(0),detailTarget=useRef("");
 const [detailOpen,setDetailOpen]=useState(false);
 const closeDetails=()=>{if(busy||verificationBusy)return;detailSeq.current++;setDetailOpen(false);setSelected(null);setReview(null);setReviewPassword("");setReviewRemarks("");setReason("");};
 const select=async(id:string)=>{setDetailOpen(true);const n=++detailSeq.current;if(detailTarget.current!==id){detailTarget.current=id;setSubmitKey(Crypto.randomUUID());setDecisionKey(Crypto.randomUUID());}setBusy(true);setSelected(null);setReview(null);setError("");
  try{
   const [x,audit,verification,reviewInfo]=await Promise.all([
    api<Item>("/"+id),api<{items:ActionHistory[]}>("/"+id+"/history"),
    api<{items:VerificationHistory[]}>("/"+id+"/verification-history"),
    api<ReviewInfo>("/"+id+"/verification-review").catch(()=>null)
   ]);
   if(n!==detailSeq.current)return;
   setSelected(x);setAuditHistory(audit.items);setVerificationHistory(verification.items);
   setReview(reviewInfo);setReviewPassword("");setReviewRemarks("");
   if(!reviewInfo)setError("Independent verification unavailable. Review actions are disabled until refresh.");
   setLinkKey(Crypto.randomUUID());setProjectRef("");
   if(canLinkProjects){const p=new URLSearchParams({branchRef:x.branchRef??""});
    const options=await api<Option[]>("/eligible-projects?"+p).catch(()=>[]);if(n===detailSeq.current)setProjects(options);}
  }catch(e){if(n===detailSeq.current){setSelected(null);setError(e instanceof Error?e.message:"Cannot open beneficiary");}}
  finally{if(n===detailSeq.current)setBusy(false);}
 };
 useEffect(()=>{if(mode!=="create"||!canLinkProjects)return;let live=true;setIntakeProjectLoading(true);setIntakeProjectIssue("");setIntakeProjects([]);
  void api<Option[]>("/eligible-projects?"+new URLSearchParams({branchRef:draft.branchRef,q:intakeQuery.trim()})).then(v=>{if(live)setIntakeProjects(v);}).catch(e=>{if(live)setIntakeProjectIssue(e instanceof Error?e.message:"Projects unavailable");}).finally(()=>{if(live)setIntakeProjectLoading(false);});return()=>{live=false;};
 },[mode,canLinkProjects,draft.branchRef,intakeQuery,api]);
 const resetIntakeProjects=()=>{setIntakeProjects([]);setIntakeSelected([]);setIntakeQuery("");};
 const reload=()=>setRefreshKey(x=>x+1);
 const loadCampaignFilters=async()=>{try{const v=await api<{items:Option[]}>("/campaign-report-options?"+new URLSearchParams({branchRef:branch,projectRef:projectFilter}));setFilterCampaigns(v.items);if(!v.items.some(x=>x.value===campaignFilter))setCampaignFilter("");}catch(e){setFilterCampaigns([]);setCampaignFilter("");setError(e instanceof Error?e.message:"Campaigns unavailable");}};
 const loadProjectFilters=async()=>{try{setFilterProjects(await api<Option[]>("/project-filter-options?"+new URLSearchParams({branchRef:branch,q:projectSearch.trim()})));}catch(e){setFilterProjects([]);setError(e instanceof Error?e.message:"Projects unavailable");}};
 const open=(m:"create"|"edit")=>{setMode(m);setError("");setDuplicates(null);resetIntakeProjects();setDraft(m==="create"?{...blank(),branchRef:opts&&!opts.canManageFoundation?opts.branches[0]?.value??"":""}:selected?fromItem(selected):blank());setCommandKey(Crypto.randomUUID());};
 const submitVerification=async()=>{
  if(!selected||verificationBusy||!canSubmitVerification)return;
  setVerificationBusy(true);setError("");
  try{
   const outcome=await api<{caseNumber:string;status:string}>("/"+selected.ref+"/submit-verification","POST",{
    requestKey:submitKey,expectedRevision:selected.revision});
   setSubmitKey(Crypto.randomUUID());
   await select(selected.ref);reload();
   setNotice("Submitted to independent CG-03 review: "+outcome.caseNumber);
  }catch(e){setError(e instanceof Error?e.message:"Submission unknown. Retry using the same request.");}
  finally{setVerificationBusy(false);}
 };
 const decideVerification=async()=>{
  if(!selected||!review?.canReview||!review.caseRef||!review.revision||!canReviewVerification||verificationBusy)return;
  setVerificationBusy(true);setError("");
  try{
   const outcome=await api<{status:string}>("/verification-cases/"+review.caseRef+"/decide","POST",{
    requestKey:decisionKey,expectedRevision:review.revision,action:reviewAction,
    remarks:reviewRemarks,currentPassword:reviewPassword});
   setDecisionKey(Crypto.randomUUID());setReviewPassword("");setReviewRemarks("");
   await select(selected.ref);reload();
   setNotice("Original CG-03 review: "+capitalize(outcome.status));
  }catch(e){setError(e instanceof Error?e.message:"Decision not confirmed. Refresh before retrying.");}
  finally{setVerificationBusy(false);}
 };
 const checkDuplicates=async()=>{
  if(checkingDuplicates)return;
  if(draft.name.trim().length<3&&!draft.contactMobile.trim())return;
  setCheckingDuplicates(true);setError("");
  try{
   const p=new URLSearchParams({branchRef:draft.branchRef,name:draft.name.trim(),
    contactMobile:draft.contactMobile.trim()});
   if(mode==="edit"&&selected)p.set("excludeRef",selected.ref);
   setDuplicates(await api<DuplicateResponse>("/duplicate-suggestions?"+p));
  }catch(e){setError(e instanceof Error?e.message:"Could not check possible matches");}
  finally{setCheckingDuplicates(false);}
 };
 const save=async(submitAfterSave=false)=>{if(busy||!mode||!draft.consentAcknowledged||!canManage||submitAfterSave&&!canSubmitVerification)return;setBusy(true);setError("");
  const fieldIssue=validateIntake(draft);if(fieldIssue){setError(fieldIssue);setBusy(false);return;}
  const body:Record<string,unknown>={...draft,requestKey:commandKey,branchRef:draft.branchRef||null,
   contactMobile:draft.contactMobile||null,representativeName:draft.representativeName||null,
   representativeContact:draft.representativeContact||null,districtRef:draft.districtRef||null};
  if(mode==="edit"){delete body.branchRef;body.expectedRevision=selected?.revision;}
   else if(canLinkProjects&&intakeSelected.length)body.initialProjectRefs=intakeSelected.map(x=>x.value);
  try{
   const x=await api<{ref:string;revision:number}>(mode==="edit"?"/"+selected?.ref:"",mode==="edit"?"PATCH":"POST",body);
   setMode(null);reload();
   if(submitAfterSave){const key=Crypto.randomUUID();let message="",issue="";
    try{const result=await api<{caseNumber:string}>("/"+x.ref+"/submit-verification","POST",{requestKey:key,expectedRevision:x.revision});message="Saved and submitted for independent verification: "+result.caseNumber;}
    catch(e){issue=e instanceof Error?e.message:"Verification submission not confirmed.";message="Profile saved. Check its verification status before retrying.";}
    await select(x.ref);if(issue){setSubmitKey(key);setError(issue);}setNotice(message);reload();
   }else{await select(x.ref);setNotice("Beneficiary saved as draft. Add required project links or evidence, then submit for verification.");}
  }catch(e){setError(e instanceof Error?e.message:"Could not confirm save. Recheck before retrying.");}
  finally{setBusy(false);}
 };
 const link=async()=>{
  if(!selected||!projectRef||busy)return;setBusy(true);setError("");
  try{await api("/"+selected.ref+"/project-links","POST",{requestKey:linkKey,
   expectedRevision:selected.revision,projectRef});reload();await select(selected.ref);setNotice("Project linked.");}
  catch(e){setError(e instanceof Error?e.message:"Could not confirm project link");}
  finally{setBusy(false);}
 };
 const unlink=async(id:string)=>{
  if(!selected||busy)return;setBusy(true);setError("");
  try{await api("/"+selected.ref+"/project-links","DELETE",
   {requestKey:Crypto.randomUUID(),expectedRevision:selected.revision,linkRef:id});
   reload();await select(selected.ref);setNotice("Project unlinked. History retained.");}
  catch(e){setError(e instanceof Error?e.message:"Could not unlink project");}
  finally{setBusy(false);}
 };
 const lifecycle=async()=>{
  if(!selected||busy||reason.trim().length<3)return;setBusy(true);setError("");
  try{await api("/"+selected.ref+"/lifecycle","PATCH",{requestKey:Crypto.randomUUID(),
   expectedRevision:selected.revision,lifecycle:selected.lifecycle==="ACTIVE"?"INACTIVE":"ACTIVE",reason});
   await select(selected.ref);reload();setReason("");setNotice("Lifecycle updated.");}
  catch(e){setError(e instanceof Error?e.message:"Change not confirmed");}
  finally{setBusy(false);}
 };
 const revoke=async()=>{
  if(!selected||busy||reason.trim().length<3)return;setBusy(true);setError("");
  try{await api("/"+selected.ref+"/revoke-consent","POST",{requestKey:Crypto.randomUUID(),
   expectedRevision:selected.revision,reason});await select(selected.ref);reload();setReason("");
   setNotice("Consent withdrawal recorded. Private details restricted.");}
  catch(e){setError(e instanceof Error?e.message:"Withdrawal not confirmed");}
  finally{setBusy(false);}
 };
 return <View style={{flex:1,backgroundColor:"#F8FAFC"}}>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:18,paddingBottom:100,gap:12}}>
   <Text style={{fontSize:23,fontWeight:"800",color:theme.text}}>Beneficiaries</Text>
   <Text style={{color:"#64748B"}}>Private Foundation records · current branch and role only</Text>
   <View style={{flexDirection:"row",flexWrap:"wrap",gap:8}}>
    {metrics.map(([key,label])=><View key={key} style={{flexBasis:150,minWidth:0,flexGrow:1,backgroundColor:"white",padding:12,borderRadius:12,borderWidth:1,borderColor:"#E2E8F0"}}>
     <Text style={{fontSize:12,color:"#64748B"}}>{label}</Text>
     <Text style={{fontSize:22,fontWeight:"800",color:theme.text}}>{loading?"…":page?.summary?.[key]??"—"}</Text>
    </View>)}
   </View>
   <Text style={{fontSize:12,color:"#64748B"}}>Current authorized scope and applied filters. Withdrawn consent is excluded from demographic, active and verified counts.</Text>
   {canManage&&<Button label="Add New Beneficiary" onPress={()=>open("create")}/>}
   <View style={{backgroundColor:theme.surface,borderRadius:12,padding:12,borderWidth:1,borderColor:theme.border,gap:10}}><View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center",flexWrap:"wrap"}}><Text style={{fontWeight:"700",color:theme.text}}>Advanced Search &amp; Filters</Text><Button label={showFilters?"Hide Filters":"Show Filters"} outline onPress={()=>setShowFilters(v=>!v)}/></View>{showFilters&&<><TextInput accessibilityLabel="Search beneficiary" value={q} onChangeText={setQ}
    style={{backgroundColor:"white",borderWidth:1,borderColor:"#CBD5E1",padding:12,borderRadius:10}}
    placeholder="Name or beneficiary reference"/>
   <NativeClassificationSelect token={token} onExpired={onExpired} kind="beneficiaryType" label="Beneficiary type" value={typeFilter} onChange={setTypeFilter} filter />
   <Select title="Gender" selected={genderFilter} items={[{value:"",label:"All"},...enumOptions(["MALE","FEMALE","OTHER","NOT_SPECIFIED"])]} onSelect={setGenderFilter}/>
   <Select title="Age group" selected={ageFilter} items={[{value:"",label:"All"},...enumOptions(["CHILD","ADULT","SENIOR","NOT_SPECIFIED"])]} onSelect={setAgeFilter}/>
   {opts?.canFilterProjects&&<View><Text style={labelStyle}>Find project</Text><TextInput accessibilityLabel="Find project" maxLength={80} value={projectSearch} onChangeText={setProjectSearch} placeholder="Project name or code" style={{backgroundColor:"white",borderWidth:1,borderColor:"#CBD5E1",padding:12,borderRadius:10}}/><Button label="Find projects" outline onPress={()=>void loadProjectFilters()}/><Select title="Project" selected={projectFilter} items={[{value:"",label:"All projects"},...filterProjects]} onSelect={x=>{setProjectFilter(x);setCampaignFilter("");setFilterCampaigns([]);}}/></View>}
   <Select title="State" selected={stateFilter} items={[{value:"",label:"All states"},...(opts?.states??[])]} onSelect={x=>{setStateFilter(x);setDistrictFilter("");setBlockFilter("");}}/>
   {stateFilter!==""&&<Select title="District" selected={districtFilter} items={[{value:"",label:"All districts"},...filterDistricts]} onSelect={x=>{setDistrictFilter(x);setBlockFilter("");}}/>}
   {districtFilter!==""&&<Select title="Block / location" selected={blockFilter} items={[{value:"",label:"All blocks"},...filterBlocks]} onSelect={setBlockFilter}/>}
   <NativeClassificationSelect token={token} onExpired={onExpired} kind="beneficiaryCategory" label="Category" value={categoryFilter} onChange={setCategoryFilter} filter />
   <Text style={labelStyle}>Registered from (YYYY-MM-DD)</Text>
   <TextInput accessibilityLabel="Registered from" value={fromFilter} onChangeText={setFromFilter} maxLength={10} placeholder="YYYY-MM-DD" style={{backgroundColor:"white",borderWidth:1,borderColor:"#CBD5E1",padding:12,borderRadius:10}}/>
   <Text style={labelStyle}>Registered to (YYYY-MM-DD)</Text>
   <TextInput accessibilityLabel="Registered to" value={toFilter} onChangeText={setToFilter} maxLength={10} placeholder="YYYY-MM-DD" style={{backgroundColor:"white",borderWidth:1,borderColor:"#CBD5E1",padding:12,borderRadius:10}}/>
   {canViewAssistance&&<View><Button label="Find permitted campaigns" outline onPress={()=>void loadCampaignFilters()}/>{filterCampaigns.length>0&&<Select title="Campaign" selected={campaignFilter} items={[{value:"",label:"All campaigns"},...filterCampaigns]} onSelect={setCampaignFilter}/>}</View>}
   <Button label="Apply Filters" outline onPress={()=>{setSearch(q.trim());setAppliedFilters({gender:genderFilter,ageGroup:ageFilter,type:typeFilter,stateRef:stateFilter,districtRef:districtFilter,blockRef:blockFilter,category:categoryFilter,registeredFrom:fromFilter,registeredTo:toFilter,projectRef:projectFilter,campaignRef:campaignFilter});setCursor("");setHistory([]);}}/>
   <Button label="Reset filters" outline onPress={()=>{setQ("");setSearch("");setBranch("");setTab("ALL");setGenderFilter("");setAgeFilter("");setTypeFilter("");setStateFilter("");setDistrictFilter("");setBlockFilter("");setCategoryFilter("");setFromFilter("");setToFilter("");setCampaignFilter("");setFilterCampaigns([]);setProjectFilter("");setProjectSearch("");setFilterProjects([]);setAppliedFilters({gender:"",ageGroup:"",type:"",stateRef:"",districtRef:"",blockRef:"",category:"",registeredFrom:"",registeredTo:"",projectRef:"",campaignRef:""});setCursor("");setHistory([]);}}/>
   <Select title="Operating branch" selected={branch}
    items={[{value:"",label:"All permitted branches"},...(opts?.branches??[])]}
    onSelect={x=>{detailSeq.current++;setBusy(false);setSelected(null);setReview(null);setBranch(x);setProjectFilter("");setFilterProjects([]);setCampaignFilter("");setFilterCampaigns([]);setAppliedFilters(f=>({...f,projectRef:"",campaignRef:""}));setCursor("");setHistory([]);}}/>
   </>}</View>
   {(canViewAssistance||canExportReports)&&<NativeBeneficiaryReportPanel key={JSON.stringify([search,branch,tab,appliedFilters])} token={token} onExpired={onExpired} filters={{...appliedFilters,q:search,branchRef:branch,lifecycle:tab==="ACTIVE"||tab==="INACTIVE"?tab:"",verification:["VERIFIED","PENDING","DRAFT","SUBMITTED","UNDER_REVIEW","RETURNED","REJECTED"].includes(tab)?tab:""}} canView={canViewAssistance} canExport={canExportReports} onProject={(ref,label)=>{setProjectFilter(ref);setFilterProjects(xs=>xs.some(x=>x.value===ref)?xs:[...xs,{value:ref,label}]);setCampaignFilter("");setFilterCampaigns([]);setAppliedFilters(f=>({...f,projectRef:ref,campaignRef:""}));setCursor("");setHistory([]);}}/>}
   <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{gap:8}}>{[["ALL","All Beneficiaries"],["ACTIVE","Active"],["INACTIVE","Inactive"],["VERIFIED","Verified"],["PENDING","Pending verification"],["DRAFT","Drafts"],["SUBMITTED","Submitted"],["UNDER_REVIEW","Under review"],["RETURNED","Returned"],["REJECTED","Rejected"]].map(([value,label])=><Button key={value} label={label} outline={tab!==value} onPress={()=>{setTab(value);setCursor("");setHistory([]);}}/>)}</ScrollView>
   {!!notice&&<Text accessibilityRole="alert" style={{color:"#166534"}}>{notice}</Text>}
   {!!error&&<Text accessibilityRole="alert" style={{color:"#B91C1C"}}>{error}</Text>}
   {loading?<ActivityIndicator/>:!page?<View><Text style={textStyle}>Beneficiary records unavailable.</Text><Button label="Retry" outline onPress={reload}/></View>:!page.items.length?<Text style={textStyle}>No beneficiaries found for your current access.</Text>:
    page.items.map(x=><Pressable key={x.ref} accessibilityRole="button" onPress={()=>void select(x.ref)}
     style={{padding:14,borderWidth:1,borderColor:"#E2E8F0",borderRadius:12,backgroundColor:"white"}}>
     <Text style={{fontWeight:"700",color:"#0F172A"}}>{x.name}</Text>
     <Text style={{fontSize:12,color:"#64748B"}}>{x.reference} · {capitalize(x.verification)} · {capitalize(x.lifecycle)}</Text>
     <Text style={{fontSize:12,color:"#64748B"}}>{x.beneficiaryType}</Text></Pressable>)}
   <View style={{flexDirection:"row",gap:8}}>
    {history.length>0&&<Button label="Previous" outline onPress={()=>{
     setCursor(history[history.length-1]);setHistory(x=>x.slice(0,-1));}}/>}
    {page?.hasMore&&page.nextCursor&&<Button label="Next" outline onPress={()=>{
     setHistory(x=>[...x,cursor]);setCursor(page.nextCursor!);}}/>}
   </View>
   </ScrollView>
  <Modal visible={detailOpen&&!mode} animationType="slide" onRequestClose={closeDetails}><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,paddingBottom:80,gap:12,backgroundColor:theme.adminCanvas}}><Button label="← Back to Beneficiaries" outline disabled={busy||verificationBusy} onPress={closeDetails}/><Text style={{fontSize:23,fontWeight:"700",color:theme.text}}>Beneficiary Details</Text>{!!error&&<Text accessibilityRole="alert" style={{color:"#B91C1C"}}>{error}</Text>}{!!notice&&<Text style={{color:"#166534"}}>{notice}</Text>}{busy&&!selected&&<ActivityIndicator/>}{!busy&&!selected&&<Button label="Retry details" outline onPress={()=>{if(detailTarget.current)void select(detailTarget.current);}}/>}
   {selected&&<View style={{padding:16,borderRadius:12,backgroundColor:theme.surface,gap:10,borderColor:theme.border,borderWidth:1}}>
    <View style={{flexDirection:"row",alignItems:"center",gap:12}}><View style={{width:50,height:50,borderRadius:12,backgroundColor:"#e0e7ff",alignItems:"center",justifyContent:"center"}}><Text style={{color:"#4338ca",fontSize:20,fontWeight:"700"}}>{selected.name.split(/\s+/).filter(Boolean).slice(0,2).map(x=>x[0]?.toUpperCase()).join("")||"B"}</Text></View><View style={{flex:1}}><Text style={{fontSize:20,fontWeight:"700",color:theme.text}}>{selected.name}</Text><Text style={{color:theme.mutedText}}>{selected.reference}</Text></View></View><View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}>{["Verification: "+capitalize(selected.verification),"Lifecycle: "+capitalize(selected.lifecycle)].map(x=><Text key={x} style={{backgroundColor:"#eef2ff",color:"#3730a3",padding:8,borderRadius:8,fontWeight:"600"}}>{x}</Text>)}</View><Text style={{fontWeight:"700",fontSize:16,color:theme.text}}>Profile information</Text>
    <Text>Contact: {selected.contactMobile??"Not recorded / restricted"}</Text>{!selected.consentRevoked&&<><Text>Identity proof: {selected.identityProofType??"Not recorded"} {selected.identityProofLastFour?"•••• "+selected.identityProofLastFour:""}</Text><Text>Registered by: {selected.registeredBy??"—"} · Last submitted by: {selected.lastSubmittedBy??"Not submitted"}</Text></>}{!selected.consentRevoked&&<Text>Date of birth: {selected.dateOfBirth??"Not recorded"} · Age: {selected.age??"Not recorded"}</Text>}{!selected.consentRevoked&&<View><Text>Alternate mobile (with country code): {selected.alternateMobile??"Not recorded"}</Text><Text>Email: {selected.email??"Not recorded"}</Text><Text>Village / Area: {selected.village??"Not recorded"}</Text><Text>Full address: {selected.address??"Not recorded"}</Text><Text>Mother's name (optional): {selected.motherName??"Not recorded"}</Text><Text>Guardian occupation: {selected.guardianOccupation??"Not recorded"}</Text><Text>Annual family income (₹): {selected.annualFamilyIncome??"Not recorded"}</Text><Text>Income group (optional): {selected.incomeGroup??"Not recorded"}</Text></View>}
    <Text>Beneficiary type: {selected.beneficiaryType}</Text><Text>Category: {selected.beneficiaryCategory??"Not specified"}</Text>
    <Text>Consent: {selected.consentRevoked?"Withdrawn":capitalize(selected.consentKind)}</Text>
    {canReadEvidence&&!selected.consentRevoked&&selected.lifecycle==="ACTIVE"&&<NativeProjectCoverPanel key={selected.ref+":"+selected.revision} projectRef={selected.ref} version={selected.revision} sourceKind="beneficiary" token={token} onExpired={onExpired} canUpload={canUploadEvidence&&(canManage||canDeliverAssistance)}/>}
    {canViewAssistance&&!selected.consentRevoked&&<NativeAssistancePanel key={selected.ref+":"+selected.revision} beneficiary={selected} token={token} onExpired={onExpired} canManage={canManageAssistance} canReview={canReviewAssistance} canDeliver={canDeliverAssistance} canStock={canIssueStock} canFinance={canPreparePayment} canEvidence={canReadEvidence}/>}

    <Text style={{fontSize:12,color:"#64748B"}}>Verified status requires independent CG-03 review. This screen cannot approve it.</Text>
    {!review&&<View><Text>Independent verification unavailable.</Text><Button label="Refresh details" outline onPress={()=>void select(selected.ref)}/></View>}
    {review&&<View style={{borderWidth:1,borderColor:"#E0E5ED",borderRadius:10,padding:12,gap:8}}>
     <Text style={{fontWeight:"700"}}>CG-03 independent verification & approval</Text>
     <Text>Case: {review.caseNumber??"Not submitted"} · {capitalize(review.status)}</Text>
     {canSubmitVerification&&!selected.consentRevoked&&selected.lifecycle==="ACTIVE"&&
       ["DRAFT","RETURNED","REJECTED"].includes(selected.verification)&&
       <Button label={verificationBusy?"Submitting…":"Submit for independent verification"}
        disabled={verificationBusy} onPress={()=>void submitVerification()}/>}
     {canReviewVerification&&review.canReview&&review.caseRef&&<>
      <Select title="Review decision" selected={reviewAction}
       items={enumOptions(["APPROVE","RETURN","REJECT"])}
       onSelect={x=>{setReviewAction(x);setDecisionKey(Crypto.randomUUID());}}/>
      <Text style={labelStyle}>Review remarks</Text>
      <TextInput value={reviewRemarks} onChangeText={setReviewRemarks} maxLength={500}
       multiline style={{backgroundColor:"white",borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,padding:10}}/>
      <Text style={labelStyle}>Current Foundation password</Text>
      <TextInput value={reviewPassword} onChangeText={setReviewPassword}
       secureTextEntry autoCapitalize="none" autoCorrect={false}
       style={{backgroundColor:"white",borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,padding:10}}/>
      <Button label="Confirm independent review" disabled={verificationBusy||reviewPassword.length<8||
       (reviewAction!=="APPROVE"&&reviewRemarks.trim().length<3)}
       onPress={()=>void decideVerification()}/>
     </>}
    </View>}
    {canManage&&!selected.consentRevoked&&selected.lifecycle==="ACTIVE"&&
     <Button label="Edit beneficiary" outline onPress={()=>open("edit")}/>}
    <Text style={{fontWeight:"700",marginTop:10}}>Linked projects</Text>
    {!selected.projectLinks?.length&&<Text>No project linked. Optional for intake.</Text>}
    {selected.projectLinks?.map(x=><View key={x.ref} style={{marginBottom:6}}>
     <Text>{x.projectName}</Text>
     {canLinkProjects&&!selected.consentRevoked&&<Button label="Unlink project" outline onPress={()=>void unlink(x.ref)} disabled={busy}/>}</View>)}
    {canLinkProjects&&!selected.consentRevoked&&selected.lifecycle==="ACTIVE"&&<>
     <Select title="Eligible active project" selected={projectRef}
      items={[{value:"",label:"Not selected"},...projects.filter(x=>!selected.projectLinks?.some(y=>y.projectRef===x.value))]}
      onSelect={x=>{setProjectRef(x);setLinkKey(Crypto.randomUUID());}}/>
     <Button label="Link project" onPress={()=>void link()} disabled={busy||!projectRef}/>
    </>}
    <Text style={{fontWeight:"700",marginTop:10}}>Source history</Text>
    {auditHistory.length?auditHistory.map((entry,i)=><Text key={i} style={{fontSize:12,color:"#475569"}}>
     {capitalize(entry.action)} · Revision {entry.revision} · {new Date(entry.at).toLocaleString("en-IN")}
     {entry.reason?" · "+entry.reason:""}
    </Text>):<Text>No action history available.</Text>}
    <Text style={{fontWeight:"700",marginTop:10}}>Verification history</Text>
    {verificationHistory.length?verificationHistory.map((entry,i)=><Text key={i} style={{fontSize:12,color:"#475569"}}>
     {capitalize(entry.decision)} · Revision {entry.sourceRevision} · {new Date(entry.at).toLocaleString("en-IN")}
    </Text>):<Text>Not submitted for independent verification yet.</Text>}
    {(canManageLifecycle||canRevoke)&&<>
     <Text style={labelStyle}>Reason for status or consent change</Text>
     <TextInput value={reason} onChangeText={setReason} maxLength={300}
      style={{backgroundColor:"#F8FAFC",borderColor:"#CBD5E1",borderWidth:1,borderRadius:8,padding:12,minHeight:44,backgroundColor:theme.surface}}/>
     {canManageLifecycle&&!selected.consentRevoked&&<Button label={selected.lifecycle==="ACTIVE"?"Mark inactive":"Reactivate"}
      disabled={busy||reason.trim().length<3} outline onPress={()=>void lifecycle()}/>}
     {canRevoke&&!selected.consentRevoked&&<Button label="Record consent withdrawal"
      disabled={busy||reason.trim().length<3} outline onPress={()=>void revoke()}/>}
    </>}
   </View>}
  </ScrollView></Modal>
  <Modal visible={mode!==null} animationType="slide" onRequestClose={()=>{if(!busy)setMode(null);}}>
   <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{padding:16,gap:11,paddingBottom:70,backgroundColor:theme.adminCanvas}}>
    
    <Button outline label="Back to Beneficiaries" disabled={busy} onPress={()=>setMode(null)}/><Text style={{fontSize:23,fontWeight:"700",color:theme.text}}>{mode==="edit"?"Edit Beneficiary":"Add New Beneficiary – Submission Form"}</Text><Text style={{fontSize:13,color:theme.mutedText}}>Complete the private profile before submitting for independent verification.</Text><Text style={{fontWeight:"700",color:theme.text,backgroundColor:theme.selectedSurface,padding:10,borderRadius:8}}>1. Basic Information</Text>
    {mode==="create"&&<Select title="Operating branch" selected={draft.branchRef}
     items={[...(opts?.canManageFoundation?[{value:"",label:"Foundation wide"}]:[]),...(opts?.branches??[])]}
     onSelect={x=>{if(!busy){resetIntakeProjects();change("branchRef",x);}}}/>}
    {([["name","Full name"]] as const).map(([k,title])=>
     <View key={k}><Text style={labelStyle}>{title}</Text>
      <TextInput value={draft[k]} onChangeText={x=>change(k,x)} style={{...textStyle,borderWidth:1,
       borderColor:"#CBD5E1",borderRadius:8,padding:12,minHeight:44,backgroundColor:theme.surface}}/></View>)}
    <Select title="Gender (optional)" selected={draft.gender}
     items={enumOptions(["NOT_SPECIFIED","FEMALE","MALE","OTHER"])} onSelect={x=>change("gender",x)}/>
    <Text style={labelStyle}>Date of Birth (YYYY-MM-DD, optional)</Text><TextInput accessibilityLabel="Date of Birth" value={draft.dateOfBirth} maxLength={10} onChangeText={v=>change("dateOfBirth",v)} style={{...textStyle,borderWidth:1,borderColor:theme.border,borderRadius:8,padding:12,minHeight:44,backgroundColor:theme.surface}}/><Text>Age (automatic): {agePreview(draft.dateOfBirth)??"Not recorded"}</Text><Select title="Age group (when DOB not recorded)" selected={draft.ageGroup}
     items={enumOptions(["NOT_SPECIFIED","CHILD","ADULT","SENIOR"])} onSelect={x=>change("ageGroup",x)}/>
    <NativeClassificationSelect token={token} onExpired={onExpired} kind="beneficiaryType" label="Beneficiary type" value={draft.beneficiaryType} onChange={v=>change("beneficiaryType",v)} disabled={busy}/><NativeClassificationSelect token={token} onExpired={onExpired} kind="beneficiaryCategory" label="Category (optional)" value={draft.beneficiaryCategory} onChange={v=>change("beneficiaryCategory",v)} disabled={busy}/><Text style={{fontWeight:"700",color:theme.text,backgroundColor:theme.selectedSurface,padding:10,borderRadius:8}}>2. Contact Information</Text><Text style={labelStyle}>Mobile number (optional, with country code)</Text><TextInput accessibilityLabel="Mobile number" value={draft.contactMobile} onChangeText={x=>change("contactMobile",x)} keyboardType="phone-pad" style={{...textStyle,borderWidth:1,borderColor:theme.border,borderRadius:8,padding:12,minHeight:44,backgroundColor:theme.surface}}/><Text style={labelStyle}>Alternate mobile (with country code)</Text><TextInput accessibilityLabel="Alternate mobile (with country code)" value={draft.alternateMobile} maxLength={16} onChangeText={v=>change("alternateMobile",v)} style={{...textStyle,borderWidth:1,borderColor:theme.border,borderRadius:8,padding:12,minHeight:44,backgroundColor:theme.surface}}/><Text style={labelStyle}>Email</Text><TextInput accessibilityLabel="Email" value={draft.email} maxLength={254} onChangeText={v=>change("email",v)} style={{...textStyle,borderWidth:1,borderColor:theme.border,borderRadius:8,padding:12,minHeight:44,backgroundColor:theme.surface}}/>
    <View style={{borderWidth:1,borderColor:"#E0E5ED",padding:12,borderRadius:10,backgroundColor:"white",gap:5}}>
     <Text style={{fontWeight:"700"}}>Possible existing records</Text>
     <Text style={{fontSize:12,color:"#64748B"}}>Suggestions only; family members may share a phone. Never merge records automatically.</Text>
     <Button outline label={checkingDuplicates?"Checking…":"Check possible matches"}
      disabled={checkingDuplicates} onPress={()=>void checkDuplicates()}/>
     {duplicates&&(duplicates.items.length===0?<Text>No matches in the selected branch.</Text>:
      duplicates.items.map(x=><Text key={x.reference} style={{fontSize:12}}>
       {x.maskedName} · {x.beneficiaryType} · {x.reference}{x.contactMatches?" · Shared contact":""}
      </Text>))}
     {duplicates?.hasMore&&<Text>Other possible matches exist.</Text>}
    </View>
    <Text style={{fontWeight:"700",color:theme.text,backgroundColor:theme.selectedSurface,padding:10,borderRadius:8}}>3. Address Details</Text><Text style={labelStyle}>Village / Area</Text><TextInput accessibilityLabel="Village / Area" value={draft.village} maxLength={160} onChangeText={v=>change("village",v)} style={{...textStyle,borderWidth:1,borderColor:theme.border,borderRadius:8,padding:12,minHeight:44,backgroundColor:theme.surface}}/><Text style={labelStyle}>Full address</Text><TextInput accessibilityLabel="Full address" value={draft.address} maxLength={500} onChangeText={v=>change("address",v)} style={{...textStyle,borderWidth:1,borderColor:theme.border,borderRadius:8,padding:12,minHeight:44,backgroundColor:theme.surface}}/><Select title="State" selected={draft.stateRef} items={opts?.states??[]}
     onSelect={x=>setDraft(v=>({...v,stateRef:x,districtRef:"",blockRef:""}))}/>
    <Select title="District (optional)" selected={draft.districtRef}
     items={[{value:"",label:"Not selected"},...districts]} onSelect={x=>setDraft(v=>({...v,districtRef:x,blockRef:""}))}/>
     {draft.districtRef!==""&&<Select title="Block / location (optional)" selected={draft.blockRef} items={[{value:"",label:"Not selected"},...blocks]} onSelect={x=>change("blockRef",x)}/>}
    <Text style={{fontWeight:"700",color:theme.text,backgroundColor:theme.selectedSurface,padding:10,borderRadius:8}}>4. Additional Details &amp; Consent</Text><Text style={labelStyle}>Identity proof type (optional)</Text><TextInput accessibilityLabel="Identity proof type" maxLength={40} value={draft.identityProofType} onChangeText={v=>change("identityProofType",v)} style={{...textStyle,borderWidth:1,borderColor:theme.border,borderRadius:8,padding:12,minHeight:44,backgroundColor:theme.surface}}/><Text style={labelStyle}>Last four characters only</Text><TextInput accessibilityLabel="Last four identity proof characters" maxLength={4} value={draft.identityProofLastFour} onChangeText={v=>change("identityProofLastFour",v)} style={{...textStyle,borderWidth:1,borderColor:theme.border,borderRadius:8,padding:12,minHeight:44,backgroundColor:theme.surface}}/><Text>Do not enter a full identity number.</Text><Text style={labelStyle}>Mother's name (optional)</Text><TextInput accessibilityLabel="Mother's name (optional)" value={draft.motherName} maxLength={160} onChangeText={v=>change("motherName",v)} style={{...textStyle,borderWidth:1,borderColor:theme.border,borderRadius:8,padding:12,minHeight:44,backgroundColor:theme.surface}}/><NativeClassificationSelect token={token} onExpired={onExpired} kind="guardianOccupation" label="Guardian occupation" value={draft.guardianOccupation} onChange={v=>change("guardianOccupation",v)} disabled={busy}/><Text style={labelStyle}>Annual family income (₹)</Text><TextInput accessibilityLabel="Annual family income (₹)" value={draft.annualFamilyIncome} maxLength={15} onChangeText={v=>change("annualFamilyIncome",v)} style={{...textStyle,borderWidth:1,borderColor:theme.border,borderRadius:8,padding:12,minHeight:44,backgroundColor:theme.surface}}/><NativeClassificationSelect token={token} onExpired={onExpired} kind="incomeGroup" label="Income group (optional)" value={draft.incomeGroup} onChange={v=>change("incomeGroup",v)} disabled={busy}/>
    <Select title="Consent given by" selected={draft.consentKind}
     items={enumOptions(["SELF","GUARDIAN","REPRESENTATIVE"])} onSelect={x=>change("consentKind",x)}/>
    {draft.consentKind!=="SELF"&&<>
     {([["representativeName","Guardian or representative name"],["representativeContact","Representative contact"]] as const).map(([k,title])=>
      <View key={k}><Text style={labelStyle}>{title}</Text><TextInput value={draft[k]} onChangeText={x=>change(k,x)}
       style={{...textStyle,borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,padding:12,minHeight:44,backgroundColor:theme.surface}}/></View>)}
    </>}
    <Text style={labelStyle}>Purpose of registration</Text>
    <TextInput value={draft.consentPurpose} onChangeText={x=>change("consentPurpose",x)}
     style={{...textStyle,borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,padding:12,minHeight:44,backgroundColor:theme.surface}}/>
    <Pressable accessibilityRole="checkbox" accessibilityState={{checked:draft.consentAcknowledged}}
     onPress={()=>change("consentAcknowledged",!draft.consentAcknowledged)}
     style={{padding:12,borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,backgroundColor:draft.consentAcknowledged?"#DBEAFE":"white"}}>
     <Text>{draft.consentAcknowledged?"☑":"☐"} Beneficiary or authorized guardian acknowledged the stated purpose.</Text>
    </Pressable>
    {!!error&&<Text style={{color:"#B91C1C"}}>{error}</Text>}
    {mode==="create"&&canLinkProjects&&<View style={{gap:8,padding:12,borderRadius:10,borderWidth:1,borderColor:theme.border,backgroundColor:theme.surface}}><Text style={{fontWeight:"700"}}>5. Project Association (optional)</Text><Text>Choose active projects within the operating branch.</Text><TextInput accessibilityLabel="Search projects" value={intakeQuery} maxLength={80} editable={!busy} onChangeText={setIntakeQuery} style={{...textStyle,borderWidth:1,borderColor:theme.border,borderRadius:8,padding:12}}/>{intakeProjectLoading?<ActivityIndicator/>:intakeProjectIssue?<Text accessibilityRole="alert">{intakeProjectIssue}</Text>:!intakeProjects.length?<Text>No eligible projects found.</Text>:intakeProjects.map(x=>{const checked=intakeSelected.some(y=>y.value===x.value);return <Pressable key={x.value} accessibilityRole="checkbox" accessibilityState={{checked,disabled:busy||!checked&&intakeSelected.length>=20}} disabled={busy||!checked&&intakeSelected.length>=20} onPress={()=>setIntakeSelected(xs=>checked?xs.filter(y=>y.value!==x.value):[...xs,x])} style={{padding:10,borderWidth:1,borderColor:theme.border,borderRadius:8}}><Text>{checked?"☑":"☐"} {x.label}</Text></Pressable>;})}<Text>{intakeSelected.length} selected (maximum 20)</Text>{intakeSelected.map(x=><Button key={x.value} outline disabled={busy} label={"Remove "+x.label} onPress={()=>setIntakeSelected(xs=>xs.filter(y=>y.value!==x.value))}/>)}</View>}
     <View style={{padding:12,borderRadius:10,borderWidth:1,borderColor:theme.border,backgroundColor:theme.surface,gap:6}}><Text style={{fontWeight:"700"}}>Beneficiary Summary</Text><Text>{draft.name||"Name not entered"} · {draft.beneficiaryType||"Type not entered"}</Text><Text>Projects: {mode==="create"?(intakeSelected.map(x=>x.label).join(", ")||"Not selected"):(selected?.projectLinks?.map(x=>x.projectName).join(", ")||"Not linked")}</Text><Text>Consent: {draft.consentAcknowledged?"Acknowledged":"Not acknowledged"}</Text><Text>Optional selected projects are saved with the profile. Attach documents and manage assistance after saving.</Text></View>{busy?<ActivityIndicator/>:<><Button label={mode==="edit"?"Save Changes as Draft":"Save as Draft"} disabled={!draft.consentAcknowledged||!draft.stateRef||!draft.name} onPress={()=>void save()}/>{canSubmitVerification&&<Button label="Save & Submit" disabled={!draft.consentAcknowledged||!draft.stateRef||!draft.name} onPress={()=>void save(true)}/>}</>}
   </ScrollView>
  </Modal>
 </View>;
}
