import {useCallback,useEffect,useRef,useState} from "react";
import {ActivityIndicator,Alert,ScrollView,StyleSheet,Text,View}
 from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {careGangaTheme as t} from "../../../../../packages/design-tokens/src/index";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";
import {IconBuilding,IconCheckCircle,IconClock,IconCoins,IconFileText,IconRefresh} from "../dashboard/dashboard-icons";
import {
 CG_HEALTH_COLORS,HealthButton,HealthHeroHeader,HealthKpiGrid,
 HealthNotice,HealthSectionCard,HealthStatusBadge,cgHealthSharedStyles
} from "../health-network/native-health-theme";
import {NativeFoundationJournalPanel} from "./native-foundation-journal-panel";
import {NativePendingPartnerServiceClaims} from "./native-pending-partner-service-claims";
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
type Center={centerRef:string;name:string};
type Appointment={appointmentRef:string;bookingLabel:string;centerName:string;
 doctorName:string;completedAt:string;approvedSupportMinor:string;state:string};
type Status={state:string;liabilityRef?:string;amountMinor?:string;postingState?:string;
 foundationJournalPosted:boolean;providerSettled:boolean;
 providerSettlementState?:string;
 correctedByOriginalReversal?:boolean;effectiveFoundationPayableMinor?:string};
type Options={appointments:Appointment[];complete:boolean};
type Props={token:string;canManage:boolean;canPost:boolean;onExit:()=>void;onExpired:()=>void};
const money=(v:string)=>"₹"+(Number(v)/100).toFixed(2);
const path="api/v1/healthcare-assistance/foundation-liabilities/";
async function api(token:string,tail:string,body?:{requestKey:string}){
 const response=await identityRequest("/"+path+tail,{
  method:body?"POST":"GET",cache:"no-store",
  headers:{Authorization:"Bearer "+token,
   ...(body?{"Content-Type":"application/json"}:{})},
  body:body?JSON.stringify(body):undefined});
 if(!response.ok)throw Object.assign(new Error(
  response.status===401?"Sign in again to view Foundation healthcare obligations.":
  response.status===403?"Your role cannot access this Foundation obligation.":
  response.status===404?"Verified center or completed consultation unavailable.":
  response.status===409?"Original completion or support changed. Refresh its source.":
  "Foundation obligation outcome is uncertain. Check the original service."),
  {status:response.status});
 return response.json() as Promise<unknown>;
}
function statusValid(v:unknown):v is Status{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 const x=v as Partial<Status>;
 return typeof x.state==="string"&&
  typeof x.foundationJournalPosted==="boolean"&&
  typeof x.providerSettled==="boolean";
}
/** Existing source-authorized Foundation staff only: no patient payment
 * collection, fabricated posted journal, bank transfer or duplicate visits.
 */
export function NativeCompletedConsultationLiabilities({token,canManage,canPost,
 onExit,onExpired}:Props){
 const [centers,setCenters]=useState<Center[]>([]),[center,setCenter]=useState("");
 const [options,setOptions]=useState<Appointment[]>([]);
 const [selected,setSelected]=useState<Appointment|null>(null);
 const [status,setStatus]=useState<Status|null>(null);
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [complete,setComplete]=useState(true),[uncertain,setUncertain]=useState(false);
 const [message,setMessage]=useState("");
 const serial=useRef(0);
 const report=useCallback((error:unknown)=>{
  if(error&&typeof error==="object"&&"status" in error&&error.status===401)
   onExpired();
  setMessage(error instanceof Error?error.message:"Original Foundation source unavailable.");
 },[onExpired]);
 const list=useCallback(async(c:string):Promise<Options>=>{
  if(!ID.test(c))throw Error("Select an existing verified healthcare center.");
  const v=await api(token,"centers/"+c+"/completed-options");
  if(!v||typeof v!=="object"||Array.isArray(v)||
    !("appointments" in v)||!Array.isArray(v.appointments)||
    v.appointments.length>50||!("complete" in v)||
    typeof v.complete!=="boolean")
   throw Error("Original completed consultation list cannot be verified.");
  return v as Options;
 },[token]);
 const refresh=useCallback(async(c:string,booking:string):Promise<Status>=>{
  if(!ID.test(c)||!ID.test(booking))
   throw Error("Choose a completed original appointment.");
  const v=await api(token,"centers/"+c+"/appointments/"+booking);
  if(!statusValid(v))throw Error("Foundation obligation status is incomplete.");
  return v;
 },[token]);
 useEffect(()=>{
  let live=true;setLoading(true);setMessage("");
  void api(token,"centers/eligible").then(raw=>{
   if(!live)return;
   if(!raw||typeof raw!=="object"||Array.isArray(raw)||
     !("centers" in raw)||!Array.isArray(raw.centers)||raw.centers.length>50)
    throw Error("Verified healthcare center list is unavailable.");
   const source=raw.centers.filter((c:unknown):c is Center=>!!c&&
    typeof c==="object"&&"centerRef" in c&&typeof c.centerRef==="string"&&
    ID.test(c.centerRef)&&"name" in c&&typeof c.name==="string");
   setCenters(source);if(source.length===1)setCenter(source[0].centerRef);
  }).catch(e=>{if(live)report(e)})
   .finally(()=>{if(live)setLoading(false)});
  return()=>{live=false;};
 },[token,report]);
 useEffect(()=>{
  const revision=++serial.current;
  setOptions([]);setSelected(null);setStatus(null);
  setMessage("");setUncertain(false);
  if(!center)return;
  setLoading(true);
  void list(center).then(v=>{
   if(serial.current!==revision)return;
   setOptions(v.appointments.filter(x=>ID.test(x.appointmentRef)&&
    typeof x.bookingLabel==="string"&&typeof x.doctorName==="string"));
   setComplete(v.complete);
  }).catch(e=>{if(serial.current===revision)report(e)})
   .finally(()=>{if(serial.current===revision)setLoading(false)});
  return()=>{serial.current++;};
 },[center,list,report]);
 const open=async(x:Appointment)=>{
  if(busy||loading)return;
  setSelected(x);setStatus(null);setMessage("");setUncertain(false);
  setBusy(true);
  try{setStatus(await refresh(center,x.appointmentRef))}
  catch(e){report(e)}finally{setBusy(false);}
 };
 const check=async()=>{
  if(!selected||busy)return;
  setBusy(true);setMessage("");
  try{
   setStatus(await refresh(center,selected.appointmentRef));
   const original=await list(center);
   setOptions(original.appointments);setComplete(original.complete);
   setUncertain(false);
  }catch(e){report(e)}finally{setBusy(false)}
 };
 const save=async()=>{
  if(!canManage||busy||uncertain||!selected||
    status?.state!=="NOT_RECOGNIZED"||
    selected.state!=="READY_TO_RECOGNIZE")return;
  setBusy(true);setMessage("");
  try{
   const result=await api(token,"centers/"+center+
    "/appointments/"+selected.appointmentRef+"/recognize",{
    requestKey:selected.appointmentRef});
   if(!statusValid(result)||result.state!=="APPROVED_LIABILITY"||
    result.foundationJournalPosted)
    throw Error("Original liability state could not be confirmed.");
   setStatus(result);setUncertain(false);
   const current=await list(center);
   setOptions(current.appointments);setComplete(current.complete);
   setMessage("Source-approved Foundation obligation recorded. "+
    "CG09 journal and provider payment are still pending.");
  }catch(e){
   const code=e&&typeof e==="object"&&"status" in e&&
    typeof e.status==="number"?e.status:503;
   setUncertain(code>=500);report(e);
  }finally{setBusy(false);}
 };
 const totalReady=options.filter(x=>x.state==="READY_TO_RECOGNIZE").length;
 const totalRecognized=options.filter(x=>x.state==="APPROVED_LIABILITY").length;
 const totalShareMinor=options.reduce((sum,x)=>{
  const n=Number(x.approvedSupportMinor);
  return Number.isFinite(n)?sum+n:sum;
 },0);
 return <SafeAreaView edges={["left","right"]} style={styles.page}>
  <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   <HealthHeroHeader
    eyebrow="CareGanga Healthcare Obligations"
    title="Foundation Healthcare Obligations"
    subtitle="Recognize approved Foundation shares only after clinician-completed consultations and verified contributions. Center cash is never Foundation revenue."
    onBack={onExit}
   />
   <HealthKpiGrid items={[
    {label:"Approved Centers",value:centers.length,tone:"amber",icon:<IconBuilding size={16} color="#D97706"/>},
    {label:"Recognized",value:totalRecognized,tone:"emerald",icon:<IconCheckCircle size={16} color="#0A5C2B"/>},
    {label:"Ready to Recognize",value:totalReady,tone:"blue",icon:<IconClock size={16} color="#2563EB"/>},
    {label:"Total Share",value:money(String(totalShareMinor)),tone:"purple",icon:<IconCoins size={16} color="#7C3AED"/>}
   ]}/>
   <HealthNotice text={message} error={message.toLowerCase().includes("unavailable")||message.toLowerCase().includes("cannot")}/>
   {loading&&<ActivityIndicator accessibilityLabel="Checking completed services" color={CG_HEALTH_COLORS.greenPrimary}/>}
   <HealthSectionCard title="Center Scope & Completed Consultations" icon={<IconBuilding size={16} color="#FFFFFF"/>}>
    <NativeCustomDropdown
     label="Verified healthcare center"
     placeholder="Select an approved center"
     searchable={centers.length>6}
     disabled={busy||loading||uncertain}
     value={center}
     onChange={setCenter}
     options={centers.map(c=>({value:c.centerRef,label:c.name}))}
    />
    {!center&&!loading&&(
     <View style={cgHealthSharedStyles.emptyBox}>
      <Text style={cgHealthSharedStyles.emptyTitle}>No Healthcare Center Selected</Text>
      <Text style={cgHealthSharedStyles.emptySub}>Choose an approved center from the dropdown above to inspect completed consultations and recognize Foundation obligations.</Text>
     </View>
    )}
    {!!center&&!loading&&options.length===0&&(
     <View style={cgHealthSharedStyles.emptyBox}>
      <Text style={cgHealthSharedStyles.emptyTitle}>No Pending Obligations</Text>
      <Text style={cgHealthSharedStyles.emptySub}>No approved support from a completed consultation is ready for recognition at this center.</Text>
     </View>
    )}
    {!!center&&!complete&&(
     <Text style={styles.note}>Only the first 50 original completed consultations are displayed. No older liabilities are assumed.</Text>
    )}
    {options.map(x=>(
     <View style={styles.itemCard} key={x.appointmentRef}>
      <View style={styles.itemTopRow}>
       <Text style={styles.heading}>{x.bookingLabel}</Text>
       <HealthStatusBadge status={x.state==="APPROVED_LIABILITY"?"APPROVED":"PENDING"}/>
      </View>
      <Text style={styles.note}>Doctor: {x.doctorName} · Completed: {new Date(x.completedAt).toLocaleDateString("en-IN")}</Text>
      <Text style={styles.amount}>Approved Foundation share: {money(x.approvedSupportMinor)}</Text>
      <HealthButton label="Review original service" variant="outline" disabled={busy||loading} onPress={()=>void open(x)} icon={<IconFileText size={14} color={CG_HEALTH_COLORS.text}/>}/>
     </View>
    ))}
   </HealthSectionCard>
   {selected&&(
    <HealthSectionCard title={`Original service: ${selected.bookingLabel}`} icon={<IconFileText size={16} color="#FFFFFF"/>}>
     <Text style={styles.amount}>Approved Foundation share: {money(selected.approvedSupportMinor)}</Text>
     {status&&(
      <View style={styles.statusBox}>
       <Text style={styles.note}>Liability: {status.state.replaceAll("_"," ")} · CG09 posting: {status.correctedByOriginalReversal?"Corrected by offset journal":status.foundationJournalPosted?"Posted":"Not confirmed"}</Text>
       <Text style={styles.note}>Provider settlement: {status.providerSettled?"Verified settled":status.providerSettlementState==="PARTIALLY_SETTLED"?"Partially settled":status.providerSettlementState==="APPROVED"?"Approved, not paid":status.providerSettlementState==="PROPOSED"?"Proposed, not approved":"Not yet claimed"}</Text>
       {status.correctedByOriginalReversal&&(
        <Text style={styles.amount}>Effective Foundation payable: {money(status.effectiveFoundationPayableMinor??"0")}</Text>
       )}
      </View>
     )}
     {canManage&&status?.state==="NOT_RECOGNIZED"&&selected.state==="READY_TO_RECOGNIZE"&&!uncertain&&(
      <HealthButton label="Recognize approved Foundation liability" disabled={busy} onPress={()=>
       Alert.alert("Recognize genuine completed service?",
        "This records the approved Foundation share only. It does not collect patient money or pay the healthcare center.",[
         {text:"Cancel",style:"cancel"},
         {text:"Recognize",onPress:()=>void save()}])}/>
     )}
     {canPost&&status?.state==="APPROVED_LIABILITY"&&status.liabilityRef&&ID.test(status.liabilityRef)&&(
      <NativeFoundationJournalPanel key={status.liabilityRef} token={token} centerRef={center} liabilityRef={status.liabilityRef} onPosted={check} onExpired={onExpired}/>
     )}
     <HealthButton label="Check original obligation state" variant="outline" disabled={busy} onPress={()=>void check()} icon={<IconRefresh size={14} color={CG_HEALTH_COLORS.text}/>}/>
     {uncertain&&<HealthNotice error text="Outcome uncertain. Check this original appointment before retrying; do not create a second obligation."/>}
    </HealthSectionCard>
   )}
   {!!center&&<NativePendingPartnerServiceClaims token={token} centerRef={center} mode="foundation" onExpired={onExpired}/>}
  </ScrollView>
 </SafeAreaView>;
}
const styles=StyleSheet.create({
 page:{flex:1,backgroundColor:CG_HEALTH_COLORS.canvas},
 content:{padding:14,gap:12,paddingBottom:36},
 heading:{fontSize:14,fontWeight:"700",color:CG_HEALTH_COLORS.text},
 note:{fontSize:12,lineHeight:18,color:CG_HEALTH_COLORS.textMuted},
 amount:{fontSize:13.5,fontWeight:"700",color:CG_HEALTH_COLORS.text,fontVariant:["tabular-nums"]},
 itemCard:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:CG_HEALTH_COLORS.border,padding:12,borderRadius:10,gap:6},
 itemTopRow:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8},
 statusBox:{backgroundColor:CG_HEALTH_COLORS.mintSoft,borderWidth:1,borderColor:CG_HEALTH_COLORS.borderMint,borderRadius:8,padding:10,gap:4}
});
