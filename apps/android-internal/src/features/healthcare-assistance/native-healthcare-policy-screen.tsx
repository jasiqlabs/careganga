import {useCallback,useEffect,useRef,useState} from "react";
import {ActivityIndicator,Alert,Pressable,ScrollView,StyleSheet,
 Text,TextInput,View} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import * as Crypto from "expo-crypto";
import {careGangaTheme as t} from "../../../../../packages/design-tokens/src/index";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";
import {IconBuilding,IconCheckCircle,IconClock,IconRefresh,IconSliders,IconUsers} from "../dashboard/dashboard-icons";
import {
 CG_HEALTH_COLORS,HealthButton,HealthHeroHeader,HealthKpiGrid,
 HealthNotice,HealthSectionCard,HealthStatusBadge,cgHealthSharedStyles
} from "../health-network/native-health-theme";
import {NativeHealthcarePolicyApproval} from "./native-healthcare-policy-approval";

type Center={centerRef:string;name:string};
type Doctor={doctorRef:string;name:string};
type Kind="CONSULTATION"|"LAB"|"PHARMACY"|"NURSING"|"OT";
const KINDS:readonly Kind[]=["CONSULTATION","LAB","PHARMACY","NURSING","OT"];
type Policy={policyRef:string;revisionRef:string;centerRef:string;
 doctorRef:string|null;serviceKind:Kind;revision:number;
 validFrom:string;validUntil:string;mode:"PERCENT"|"FIXED";
 percentBasisPoints:number|null;fixedMinor:string|null;capMinor:string;
 status:string;current:boolean;reviewCaseRef:string|null;reviewStatus:string|null};
type Props={token:string;canView:boolean;canManage:boolean;canReview:boolean;onExit:()=>void;onExpired:()=>void};
type Attempt={parts:string;body:Record<string,unknown>;success:string};
type ServiceEstimate={state:"NO_APPROVED_SERVICE_POLICY"|"POLICY_ESTIMATE_ONLY";
 grossMinor:string;estimatedSupportMinor:string;estimatedPatientDueMinor:string;
 serviceKind:Kind;centerName:string;estimateOnly:true;caution:string};
type Estimate={state:string;grossMinor?:string;estimatedSupportMinor?:string;
 estimatedPatientDueMinor?:string;actualFeeVersion?:number;
 eligiblePatientVerified:false;caution?:string};
const money=(s:string|null)=>s&&/^\d+$/.test(s)?
 "₹"+(Number(s)/100).toFixed(2):"Not configured";
function paise(v:string){
 if(!/^(0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(v))
  throw Error("Enter a valid amount, up to two decimal places.");
 const [major,minor=""]=v.split(".");
 const n=BigInt(major)*100n+BigInt((minor+"00").slice(0,2));
 if(n<1n||n>10000000000n)throw Error("The amount is outside approved policy limits.");
 return n.toString();
}
function basis(v:string){
 if(!/^(?:[0-9]{1,2}(?:\.\d{1,2})?|100(?:\.0{1,2})?)$/.test(v))
  throw Error("Enter a percentage from 0.01 to 100.00.");
 const [whole,part=""]=v.split(".");
 const n=Number(whole)*100+Number((part+"00").slice(0,2));
 if(n<1||n>10000)throw Error("Percentage outside permitted range.");
 return n;
}
const localInput=(value:string)=>{
 const d=new Date(value);
 if(!Number.isFinite(d.getTime()))return "";
 const two=(n:number)=>String(n).padStart(2,"0");
 return String(d.getFullYear())+"-"+two(d.getMonth()+1)+"-"+
  two(d.getDate())+"T"+two(d.getHours())+":"+two(d.getMinutes());
};
function instant(v:string){
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v))
  throw Error("Use local YYYY-MM-DDTHH:mm for start and end.");
 const d=new Date(v);
 if(!Number.isFinite(d.getTime())||localInput(d.toISOString())!==v)
  throw Error("Enter a genuine local date and time.");
 return d.toISOString();
}
async function api<T>(token:string,parts:string,
 method:"GET"|"POST"="GET",body?:object){
 const result=await identityRequest(
  "/api/v1/healthcare-assistance/policies/"+parts,{
   method,cache:"no-store",headers:{Authorization:"Bearer "+token,
    ...(body?{"Content-Type":"application/json"}:{})},
   body:body?JSON.stringify(body):undefined});
 if(!result.ok){
  const body:unknown=await result.json().catch(()=>null);
  const safe=body&&typeof body==="object"&&!Array.isArray(body)?
   body as Record<string,unknown>:null;
  const codes=new Set(["CG14_CENTER_SERVICE_NOT_VERIFIED",
   "ASSISTANCE_POLICY_INVALID","ASSISTANCE_POLICY_DATES_INVALID",
   "ASSISTANCE_POLICY_CAP_INVALID","ASSISTANCE_POLICY_PERCENT_INVALID",
   "ASSISTANCE_POLICY_SOURCE_CHANGED","ASSISTANCE_POLICY_REVISION_CHANGED",
   "ASSISTANCE_POLICY_OVERLAP_OR_REPLAY","ASSISTANCE_APPROVAL_NOT_READY",
   "ASSISTANCE_REVIEW_CHANGED","ASSISTANCE_INDEPENDENT_REVIEW_REQUIRED"]);
  const message=safe&&typeof safe.code==="string"&&codes.has(safe.code)&&
   typeof safe.message==="string"&&safe.message.length>=16&&
   safe.message.length<=220&&!/[<>\r\n]/.test(safe.message)?
   safe.message:null;
  throw Object.assign(new Error(message??
   (result.status===401?"Session expired. Sign in again.":
   result.status===403?"Your role cannot manage healthcare policies.":
   result.status===404?"Current center, doctor or policy is unavailable.":
   result.status===409?"Original policy changed. Refresh the revision before editing.":
   result.status===400?"Check current approved center, dates and support cap.":
   "Policy result is uncertain. Retry the exact original request.")),
   {status:result.status});
 }
 return result.json() as Promise<T>;
}
export function NativeHealthcarePolicyScreen({token,canView,canManage,canReview,
 onExit,onExpired}:Props){
 const [centers,setCenters]=useState<Center[]>([]),[center,setCenter]=useState("");
 const [doctors,setDoctors]=useState<Doctor[]>([]),[doctor,setDoctor]=useState("");
 const [policies,setPolicies]=useState<Policy[]>([]);
 const [estimate,setEstimate]=useState<Estimate|null>(null);
 const [quotedGross,setQuotedGross]=useState(""),
  [serviceEstimate,setServiceEstimate]=useState<ServiceEstimate|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [message,setMessage]=useState(""),[uncertain,setUncertain]=useState(false);
 const [revision,setRevision]=useState<Policy|null>(null);
 const [service,setService]=useState<Kind>("CONSULTATION");
 const [mode,setMode]=useState<"PERCENT"|"FIXED">("PERCENT");
 const [percent,setPercent]=useState("50"),[fixed,setFixed]=useState("");
 const [cap,setCap]=useState("500");
 const [from,setFrom]=useState(""),[until,setUntil]=useState("");
 const last=useRef<Attempt|null>(null),seq=useRef(0),centerSeq=useRef(0);
 useEffect(()=>{setEstimate(null)},[center,doctor]);
 useEffect(()=>{setServiceEstimate(null)},[center,service,quotedGross]);
 const error=useCallback((e:unknown)=>{
  if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
  setMessage(e instanceof Error?e.message:"Original healthcare support data unavailable.");
 },[onExpired]);
 const refresh=useCallback(async(c:string)=>{
  const key=++seq.current;
  const result=await api<{policies:Policy[]}>(token,"centers/"+c);
  if(key!==seq.current)return;
  if(!Array.isArray(result.policies)||result.policies.length>100)
   throw Error("Original policy list cannot be verified.");
  setPolicies(result.policies);
 },[token]);
 useEffect(()=>{
  let active=true;setLoading(true);
  if(!canView){setLoading(false);return()=>{active=false};}
  void api<{centers:Center[]}>(token,"centers/eligible").then(v=>{
   if(!active)return;
   if(!Array.isArray(v.centers)||v.centers.length>100)
    throw Error("Verified center list unavailable.");
   setCenters(v.centers);
   if(v.centers.length===1)setCenter(v.centers[0].centerRef);
  }).catch(e=>{if(active)error(e)}).finally(()=>{if(active)setLoading(false)});
  return()=>{active=false;++seq.current;++centerSeq.current};
 },[token,error,canView]);
 useEffect(()=>{
  const scope=++centerSeq.current;++seq.current;setPolicies([]);setDoctors([]);setDoctor("");
  setRevision(null);setUncertain(false);last.current=null;setMessage("");
  if(!center){setLoading(false);return;}
  setLoading(true);
  void Promise.all([
   refresh(center),
   api<{doctors:Doctor[]}>(token,"centers/"+center+"/doctors")
    .then(x=>{if(scope===centerSeq.current)setDoctors(x.doctors);})
  ]).catch(e=>{if(scope===centerSeq.current)error(e);}).finally(()=>{if(scope===centerSeq.current)setLoading(false);});
  return()=>{++centerSeq.current;++seq.current;};
 },[center,token,refresh,error]);
 const button=(label:string,press:()=>void,disabled=false,active=false)=>
  <Pressable accessibilityRole="button" accessibilityState={{disabled,selected:active}}
   disabled={disabled} onPress={press}
   style={[s.button,active&&s.active,disabled&&s.disabled]}>
   <Text style={s.buttonLabel}>{label}</Text>
  </Pressable>;
 const input=(label:string,value:string,change:(next:string)=>void)=>
  <View style={s.field}><Text style={s.fieldLabel}>{label}</Text>
   <TextInput accessibilityLabel={label} value={value} onChangeText={change}
    editable={!busy&&!uncertain} style={s.input} placeholderTextColor={t.mutedText}
    autoCapitalize="none"/></View>;
 async function previewPartnerService(){
  if(!center||service==="CONSULTATION"||busy||uncertain)return;
  setBusy(true);setMessage("");setServiceEstimate(null);
  try{
   const grossMinor=paise(quotedGross);
   const result=await api<ServiceEstimate>(token,
    "centers/"+center+"/services/"+service+"/estimate?grossMinor="+grossMinor);
   if(result.estimateOnly!==true||result.serviceKind!==service)
    throw Error("The original partner estimate could not be verified.");
   setServiceEstimate(result);
  }catch(e){error(e);}
  finally{setBusy(false);}
 }
 function reset(){
  setRevision(null);setService("CONSULTATION");setMode("PERCENT");
  setPercent("50");setFixed("");setCap("500");setFrom("");setUntil("");
 }
 function edit(v:Policy){
  if(v.status!=="ACTIVE"||!canManage)return;
  setRevision(v);setService(v.serviceKind);setDoctor(v.doctorRef??"");
  setMode(v.mode);setPercent(v.percentBasisPoints===null?"50":
   (v.percentBasisPoints/100).toFixed(2));
  setFixed(v.fixedMinor?String(Number(v.fixedMinor)/100):"");
  setCap(String(Number(v.capMinor)/100));
  setFrom(localInput(v.validFrom));setUntil(localInput(v.validUntil));
  setMessage("New revision only. Previously accepted amounts stay unchanged.");
 }
 async function preview(){
  if(!center||!doctor||busy||uncertain)return;
  setBusy(true);setEstimate(null);
  try{
   setEstimate(await api<Estimate>(token,
    "centers/"+center+"/doctors/"+doctor+"/estimate"));
  }catch(e){error(e)}finally{setBusy(false);}
 }
 async function submitOriginal(attempt:Attempt,retry=false){
  if(busy||uncertain&&!retry)return;
  setBusy(true);setMessage("");
  try{
   const output=await api<{status:string;warning?:string;replayed?:boolean}>(
    token,attempt.parts,"POST",attempt.body);
   setUncertain(false);last.current=null;
   setMessage(output.status==="PENDING_APPROVAL"?
    output.warning??"Awaiting genuine approval/source. No patient support is effective.":
    attempt.success+(output.replayed?" Original request recovered.":""));
   try{await refresh(center)}catch{setMessage(
    "Policy response recorded, but the current list could not be refreshed.");}
   if(attempt.parts==="submit")reset();
  }catch(e){
   const code=e&&typeof e==="object"&&"status" in e&&
    typeof e.status==="number"?e.status:503;
   setUncertain(code>=500);last.current=code>=500?attempt:null;
   error(e);
  }finally{setBusy(false);}
 }
 function submit(){
  if(!canManage||!center||busy||uncertain)return;
  try{
   const validFrom=instant(from),validUntil=instant(until);
   if(validUntil<=validFrom)throw Error("End time must follow the start time.");
   const body:Record<string,unknown>={
    requestKey:Crypto.randomUUID(),...(revision?{policyRef:revision.policyRef}:{}),
    expectedRevision:revision?.revision??0,centerRef:center,
    doctorRef:doctor||null,serviceKind:service,validFrom,validUntil,
    mode,...(mode==="PERCENT"?{percentBasisPoints:basis(percent)}:
     {fixedMinor:paise(fixed)}),capMinor:paise(cap)
   };
   const attempt={parts:"submit",body,success:"Original policy revision saved."};
   last.current=attempt;void submitOriginal(attempt);
  }catch(e){error(e);}
 }
 function withdraw(v:Policy){
  if(!canManage||v.status!=="ACTIVE"||uncertain)return;
  Alert.alert("Withdraw contribution policy?",
   "This will stop new assistance from this policy. Historical accepted amounts remain.",
   [{text:"Cancel",style:"cancel"},{text:"Withdraw",style:"destructive",onPress:()=>{
    const attempt={parts:v.policyRef+"/withdraw",
     body:{expectedRevision:v.revision},
     success:"Policy withdrawn. Previously accepted amounts remain unchanged."};
    last.current=attempt;void submitOriginal(attempt);
   }}]);
 }
 const effectiveCount=policies.filter(p=>p.status==="ACTIVE"&&p.current).length;
 const pendingCount=policies.filter(p=>p.status==="PENDING_APPROVAL").length;
 return <SafeAreaView style={s.page} edges={["left","right"]}>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.container}>
   <HealthHeroHeader
    eyebrow="CareGanga Assistance Policies"
    title="Foundation Contribution Policies"
    subtitle="Configure assistance for a genuine approved center and verified doctor. A 50% value is an editable starting point; no patient receives support until an effective policy and eligibility are verified."
    onBack={onExit}
    rightAction={<HealthButton label="Reset" variant="mint" onPress={reset} disabled={busy||uncertain} icon={<IconRefresh size={14} color={CG_HEALTH_COLORS.greenDark}/>}/>}
   />
   <HealthKpiGrid items={[
    {label:"Approved Centers",value:centers.length,tone:"amber",icon:<IconBuilding size={16} color="#D97706"/>},
    {label:"Effective Policies",value:effectiveCount,tone:"emerald",icon:<IconCheckCircle size={16} color="#0A5C2B"/>},
    {label:"Pending Approvals",value:pendingCount,tone:"blue",icon:<IconClock size={16} color="#2563EB"/>},
    {label:"Verified Doctors",value:doctors.length,tone:"purple",icon:<IconUsers size={16} color="#7C3AED"/>}
   ]}/>
   <HealthNotice text={message} error={message.toLowerCase().includes("unavailable")||message.toLowerCase().includes("cannot")||message.toLowerCase().includes("changed")}/>
   {loading&&<ActivityIndicator accessibilityLabel="Checking policy source" color={CG_HEALTH_COLORS.greenPrimary}/>}
   {canView&&(
    <HealthSectionCard title="Policy Configuration & Center Scope" icon={<IconSliders size={16} color="#FFFFFF"/>}>
     <NativeCustomDropdown
      label="Verified healthcare center"
      placeholder="Select an approved center"
      searchable={centers.length>6}
      disabled={busy||uncertain||loading}
      value={center}
      onChange={setCenter}
      options={centers.map(c=>({value:c.centerRef,label:c.name}))}
     />
     {!center&&!loading&&(
      <View style={cgHealthSharedStyles.emptyBox}>
       <Text style={cgHealthSharedStyles.emptyTitle}>No Healthcare Center Selected</Text>
       <Text style={cgHealthSharedStyles.emptySub}>Choose an approved center from the dropdown above to view or configure its active contribution percentages and doctor-level policies.</Text>
      </View>
     )}
    </HealthSectionCard>
   )}
   {uncertain&&(
    <HealthSectionCard title="Uncertain Outcome — Verify Before Retrying">
     <HealthNotice error text="The last command might have succeeded. Check the original revision or retry the exact same command, never a new one."/>
     <View style={s.actionRow}>
      <HealthButton label="Retry exact original command" disabled={busy||!last.current} onPress={()=>{if(last.current)void submitOriginal(last.current,true);}}/>
      <HealthButton label="Check existing policy history" variant="outline" disabled={busy||!center} onPress={()=>void refresh(center).catch(error)}/>
     </View>
    </HealthSectionCard>
   )}
   {canManage&&canView&&!!center&&!uncertain&&!loading&&(
    <HealthSectionCard title={revision?"Revise Approved Support":"Configure Support"} icon={<IconSliders size={16} color="#FFFFFF"/>}>
     <Text accessibilityRole="header" style={s.heading}>1. Service &amp; eligibility scope</Text>
     <View style={s.chipRow}>
      {KINDS.map(k=>(
       <HealthButton key={k} label={k} variant={service===k?"primary":"outline"} disabled={busy||!!revision}
        onPress={()=>{setService(k);if(k!=="CONSULTATION")setDoctor("");}}/>
      ))}
     </View>
     {service==="CONSULTATION"&&(
      <NativeCustomDropdown
       label="Doctor-specific policy (optional)"
       placeholder="Center-wide verified eligibility"
       searchable={doctors.length>6}
       disabled={busy||!!revision}
       value={doctor}
       onChange={setDoctor}
       options={[{value:"",label:"Center-wide verified eligibility"},...doctors.map(d=>({value:d.doctorRef,label:d.name}))]}
      />
     )}
     {!!doctor&&(
      <View style={s.subPanel}>
       <Text style={s.heading}>Current approved fee estimate</Text>
       <Text style={s.note}>Estimate based on the approved consultation fee and current policy. Not a patient award or accepted payment.</Text>
       <HealthButton label="Check real fee and capped support" variant="mint" disabled={busy||uncertain} onPress={()=>void preview()}/>
       {estimate&&(
        <HealthNotice text={estimate.state==="POLICY_ESTIMATE_ONLY"?
         "Gross "+money(estimate.grossMinor??null)+" · estimated Foundation support "+money(estimate.estimatedSupportMinor??null)+" · estimated patient due "+money(estimate.estimatedPatientDueMinor??null)+". Patient eligibility NOT verified.":
         estimate.state==="NO_EFFECTIVE_POLICY"?
         "Approved consultation fee exists but no current support policy.":
         "No approved current consultation fee is available."}/>
       )}
      </View>
     )}
     {service!=="CONSULTATION"&&(
      <View style={s.subPanel}>
       <Text style={s.heading}>Estimated partner service contribution</Text>
       <Text style={s.note}>Partner-quoted amount only. This does not approve any payment or Foundation payable.</Text>
       <Text style={s.fieldLabel}>Partner-quoted gross amount (₹)</Text>
       <TextInput accessibilityLabel="Partner-quoted gross amount in rupees"
        value={quotedGross} onChangeText={setQuotedGross} editable={!busy}
        keyboardType="decimal-pad" maxLength={14} style={s.input}
        placeholder="1000.00" placeholderTextColor={t.mutedText}/>
       <HealthButton label="Calculate provisional Foundation share" variant="mint" disabled={busy||uncertain||!quotedGross} onPress={()=>void previewPartnerService()}/>
       {serviceEstimate&&(
        <HealthNotice text={(serviceEstimate.state==="POLICY_ESTIMATE_ONLY"?
         "Quoted gross "+money(serviceEstimate.grossMinor)+" · estimated Foundation share "+money(serviceEstimate.estimatedSupportMinor)+" · estimated patient payable "+money(serviceEstimate.estimatedPatientDueMinor):
         "No active approved contribution. Patient-quoted total "+money(serviceEstimate.grossMinor))+" "+serviceEstimate.caution}/>
       )}
      </View>
     )}
     <Text accessibilityRole="header" style={s.heading}>2. Contribution &amp; maximum support</Text>
     <View style={s.chipRow}>
      <HealthButton label="Percentage" variant={mode==="PERCENT"?"primary":"outline"} disabled={busy} onPress={()=>setMode("PERCENT")}/>
      <HealthButton label="Fixed rupee support" variant={mode==="FIXED"?"primary":"outline"} disabled={busy} onPress={()=>setMode("FIXED")}/>
     </View>
     {mode==="PERCENT"?input("Foundation support percentage (e.g. 50.00)",percent,setPercent):input("Foundation fixed support in rupees",fixed,setFixed)}
     {input("Support cap in rupees",cap,setCap)}
     <Text accessibilityRole="header" style={s.heading}>3. Effective dates</Text>
     <Text style={s.note}>Dates in your local time (YYYY-MM-DDTHH:mm), end exclusive.</Text>
     {input("Valid from (local)",from,setFrom)}
     {input("Valid until (local)",until,setUntil)}
     <View style={s.actionRow}>
      <HealthButton label={busy?"Checking original…":revision?"Save policy revision":"Create policy"} disabled={busy} onPress={submit}/>
      {revision&&<HealthButton label="Cancel revision" variant="outline" disabled={busy} onPress={reset}/>}
     </View>
    </HealthSectionCard>
   )}
   {canView&&!!center&&(
    <HealthSectionCard
     title="Actual Policy Revisions"
     icon={<IconCheckCircle size={16} color="#FFFFFF"/>}
     rightSlot={<HealthButton label="Refresh" variant="mint" disabled={busy||uncertain||loading} onPress={()=>void refresh(center).catch(error)} icon={<IconRefresh size={13} color={CG_HEALTH_COLORS.greenDark}/>}/>}
    >
     {policies.length===0&&!loading&&(
      <View style={cgHealthSharedStyles.emptyBox}>
       <Text style={cgHealthSharedStyles.emptyTitle}>No Policies Configured</Text>
       <Text style={cgHealthSharedStyles.emptySub}>No assistance policy is configured for this center yet.</Text>
      </View>
     )}
     {policies.map(p=>(
      <View key={p.revisionRef} style={s.row}>
       <View style={s.rowTop}>
        <Text style={s.heading}>{p.serviceKind} · {p.doctorRef?doctors.find(d=>d.doctorRef===p.doctorRef)?.name??"Previously verified doctor":"Center-wide"}</Text>
        <HealthStatusBadge status={p.status==="ACTIVE"&&p.current?"APPROVED":p.status}/>
       </View>
       <Text style={s.amount}>{p.mode==="PERCENT"?((p.percentBasisPoints??0)/100)+"%":money(p.fixedMinor)} · Cap {money(p.capMinor)}</Text>
       <Text style={s.note}>From {new Date(p.validFrom).toLocaleDateString("en-IN")} through {new Date(p.validUntil).toLocaleDateString("en-IN")}</Text>
       {canManage&&p.status==="ACTIVE"&&(
        <View style={s.actionRow}>
         <HealthButton label="Revise this policy" variant="outline" disabled={busy||uncertain} onPress={()=>edit(p)}/>
         <HealthButton label="Withdraw policy" variant="danger" disabled={busy||uncertain} onPress={()=>withdraw(p)}/>
        </View>
       )}
      </View>
     ))}
    </HealthSectionCard>
   )}
   <NativeHealthcarePolicyApproval token={token} canReview={canReview}
    canManage={canManage} policies={policies} onExpired={onExpired}
    onChanged={async()=>{if(center)await refresh(center);}}/>
  </ScrollView>
 </SafeAreaView>;
}
const s=StyleSheet.create({
 page:{flex:1,backgroundColor:CG_HEALTH_COLORS.canvas},
 container:{padding:14,paddingBottom:110,gap:12},
 heading:{fontSize:14,fontWeight:"700",color:CG_HEALTH_COLORS.text},
 amount:{fontSize:13.5,fontWeight:"700",color:CG_HEALTH_COLORS.text,fontVariant:["tabular-nums"]},
 note:{fontSize:12,lineHeight:18,color:CG_HEALTH_COLORS.textMuted},
 subPanel:{padding:12,gap:8,backgroundColor:CG_HEALTH_COLORS.mintSoft,borderRadius:10,borderWidth:1,borderColor:CG_HEALTH_COLORS.borderMint},
 row:{padding:12,gap:6,borderWidth:1,borderRadius:10,borderColor:CG_HEALTH_COLORS.border,backgroundColor:"#FFFFFF"},
 rowTop:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8},
 chipRow:{flexDirection:"row",flexWrap:"wrap",gap:8},
 actionRow:{flexDirection:"row",flexWrap:"wrap",gap:8,marginTop:4},
 field:{gap:5},fieldLabel:{fontSize:12,fontWeight:"700",color:CG_HEALTH_COLORS.textMuted},
 input:{minHeight:46,borderColor:"#CBD5E1",borderWidth:1,borderRadius:8,paddingHorizontal:12,color:CG_HEALTH_COLORS.text,backgroundColor:"#FFFFFF"},
 button:{minHeight:46,padding:11,borderColor:CG_HEALTH_COLORS.border,borderWidth:1,borderRadius:8,justifyContent:"center"},
 buttonLabel:{fontSize:13,fontWeight:"600",color:CG_HEALTH_COLORS.text},
 active:{borderColor:CG_HEALTH_COLORS.greenPrimary,backgroundColor:CG_HEALTH_COLORS.mintBg},
 disabled:{opacity:0.5}
});
