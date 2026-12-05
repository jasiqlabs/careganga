import {useCallback,useEffect,useRef,useState} from "react";
import {
 ActivityIndicator,Alert,ScrollView,StyleSheet,Text,TextInput,View
} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";
import {IconBuilding,IconCheckCircle,IconCoins,IconFileText,IconRefresh} from "../dashboard/dashboard-icons";
import {
 CG_HEALTH_COLORS,HealthButton,HealthHeroHeader,HealthKpiGrid,
 HealthNotice,HealthSectionCard,HealthStatusBadge,cgHealthSharedStyles
} from "../health-network/native-health-theme";
import {NativeVerifiedProviderPayout} from "./native-verified-provider-payout";
type Props={token:string;canPropose:boolean;canReview:boolean;canPay:boolean;
 onExit:()=>void;onExpired:()=>void};
type Center={centerRef:string;name:string};
type Summary={month:string;state:string;settlementRef?:string;revision?:number;
 postedLiabilities?:number;eligibleAccruedMinor?:string;proposedClaimMinor?:string;
 approvedFoundationMinor:string;actualPaidMinor:string;
 outstandingMinor:string;patientCollectionNotFoundationIncome:true;paidVerified:boolean;
 centerGrossServicesMinor?:string;patientPayableMinor?:string;
 patientCollectedVerifiedMinor?:string;patientRefundedMinor?:string;
 partnerPatientCollectedAttestedMinor?:string;
 foundationApprovedLiabilityMinor?:string;
 originalApprovedFoundationMinor?:string;
 effectiveState?:string;originalClaimState?:string;adjustedFoundationMinor?:string;
 grossFoundationPaidMinor?:string;verifiedProviderRecoveryMinor?:string;
 collectionsScope?:"VERIFIED_TO_DATE_FOR_COMPLETED_SERVICES"};
const ID=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const MONTH=/^20[2-9]\d-(0[1-9]|1[0-2])$/;
const money=(minor:string|undefined)=>typeof minor==="string"&&/^-?\d+$/.test(minor)&&Number.isSafeInteger(Number(minor))?"₹"+(Number(minor)/100).toFixed(2):"Not available";
const base="/api/v1/healthcare-assistance/provider-settlements/";
async function api(token:string,path:string,body?:object){
 const response=await identityRequest(base+path,{
  method:body?"POST":"GET",cache:"no-store",
  headers:{Authorization:"Bearer "+token,
   ...(body?{"Content-Type":"application/json"}:{})},
  body:body?JSON.stringify(body):undefined});
 if(!response.ok)throw Object.assign(new Error(
  response.status===401?"Sign in again to view Foundation settlements.":
  response.status===403?"Your current role cannot perform this action.":
  response.status===404?"The original provider or posted source is unavailable.":
  response.status===409?"The original claim, year or bank proof changed.":
  "Settlement outcome uncertain. Check the original claim first."),{
   status:response.status});
 return response.json() as Promise<unknown>;
}
function valid(v:unknown):v is Summary{
 if(!v||typeof v!=="object"||Array.isArray(v))return false;
 const x=v as Partial<Summary>;
 return typeof x.month==="string"&&typeof x.state==="string"&&
  typeof x.approvedFoundationMinor==="string"&&
  typeof x.actualPaidMinor==="string"&&
  typeof x.outstandingMinor==="string"&&
  x.patientCollectionNotFoundationIncome===true&&
  typeof x.paidVerified==="boolean";
}
/** Same original CG17/CG09 source as Admin Web. No direct patient collections,
 * unverified bank transfers or simulated monthly payout state.
 */
export function NativeMonthlyProviderSettlement({token,canPropose,canReview,canPay,
 onExit,onExpired}:Props){
 const [centers,setCenters]=useState<Center[]>([]);
 const [center,setCenter]=useState(""),[month,setMonth]=useState("");
 const [source,setSource]=useState<Summary|null>(null);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [uncertain,setUncertain]=useState(false);
 const attempt=useRef<{kind:"propose"|"review";center:string;month:string;
  key:string;revision:number}|null>(null),serial=useRef(0);
 const report=useCallback((e:unknown)=>{
  if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
  setError(e instanceof Error?e.message:"Original settlement source unavailable.");
 },[onExpired]);
 const load=useCallback(async(c:string,m:string)=>{
  if(!ID.test(c)||!MONTH.test(m))
   throw Error("Select a verified center and month (YYYY-MM).");
  const raw=await api(token,"centers/"+c+"/months/"+m);
  if(!valid(raw)||raw.month!==m)throw Error("Original monthly status cannot be verified.");
  return raw;
 },[token]);
 useEffect(()=>{
  let live=true;setLoading(true);
  void api(token,"centers/eligible").then(raw=>{
   if(!live)return;
   if(!raw||typeof raw!=="object"||Array.isArray(raw)||
    !("centers" in raw)||!Array.isArray(raw.centers)||
    raw.centers.length>50)
    throw Error("Original verified center list is unavailable.");
   const cs=raw.centers.filter((x:unknown):x is Center=>!!x&&
    typeof x==="object"&&"centerRef" in x&&typeof x.centerRef==="string"&&
    ID.test(x.centerRef)&&"name" in x&&typeof x.name==="string");
   setCenters(cs);if(cs.length===1)setCenter(cs[0].centerRef);
  }).catch(e=>{if(live)report(e)})
   .finally(()=>{if(live)setLoading(false)});
  return()=>{live=false};
 },[token,report]);
 useEffect(()=>{
  const rev=++serial.current;
  setSource(null);setError("");setNotice("");setUncertain(false);
  attempt.current=null;
  if(!ID.test(center)||!MONTH.test(month)){setLoading(false);return;}
  setLoading(true);
  void load(center,month).then(v=>{if(serial.current===rev)setSource(v)})
   .catch(e=>{if(serial.current===rev)report(e)})
   .finally(()=>{if(serial.current===rev)setLoading(false)});
  return()=>{serial.current++;};
 },[center,month,load,report]);
 async function refresh(){
  if(busy||!ID.test(center)||!MONTH.test(month))return;
  setBusy(true);setError("");setNotice("");
  try{const next=await load(center,month);setSource(next);setUncertain(false);
   if(next.state!=="NOT_PREPARED")attempt.current=null;
  }catch(e){setUncertain(true);report(e)}finally{setBusy(false);}
 }
 async function write(kind:"propose"|"review"){
  const prev=source;
  if(!prev||busy||uncertain)return;
  if(kind==="propose"&&(!canPropose||prev.state!=="NOT_PREPARED"||
   !prev.postedLiabilities))return;
  if(kind==="review"&&(!canReview||prev.state!=="PROPOSED"||
   !Number.isSafeInteger(prev.revision)))return;
  const rev=kind==="review"?prev.revision!:1;
  if(!attempt.current||attempt.current.kind!==kind||
   attempt.current.center!==center||attempt.current.month!==month)
   attempt.current={kind,center,month,key:Crypto.randomUUID(),revision:rev};
  setBusy(true);setError("");setNotice("");
  try{
   const body=kind==="review"?
    {requestKey:attempt.current.key,expectedRevision:attempt.current.revision}:
    {requestKey:attempt.current.key};
   const raw=await api(token,"centers/"+center+"/months/"+month+"/"+
    kind,body);
   if(!valid(raw)||raw.state!==(kind==="review"?"APPROVED":"PROPOSED"))
    throw Error("The original settlement result could not be verified.");
   setSource(raw);setUncertain(false);attempt.current=null;
   try{setSource(await load(center,month))}catch{
    // Original action succeeded; status remains as returned until refresh.
   }
   setNotice(kind==="review"?"Independent approval confirmed. No bank payment made.":
    "Original source-backed claim prepared; independent review required.");
  }catch(e){
   const status=e&&typeof e==="object"&&"status" in e&&
    typeof e.status==="number"?e.status:503;
   setUncertain(status>=500);
   if(status<500)attempt.current=null;
   report(e);
  }finally{setBusy(false);}
 }
 const claimedMinor=source?source.state==="NOT_PREPARED"?source.eligibleAccruedMinor:source.state==="PROPOSED"?source.proposedClaimMinor:source.approvedFoundationMinor:undefined;
 return <SafeAreaView edges={["left","right"]} style={styles.page}>
  <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   <HealthHeroHeader
    eyebrow="CareGanga Provider Settlements"
    title="Healthcare Provider Settlements"
    subtitle="Claims use approved completed services and original posted Foundation obligations. Center-collected patient money is never Foundation income."
    onBack={onExit}
   />
   <HealthKpiGrid items={[
    {label:"Approved Centers",value:centers.length,tone:"amber",icon:<IconBuilding size={16} color="#D97706"/>},
    {label:"Claim / Eligible",value:source?money(claimedMinor):"—",tone:"emerald",icon:<IconFileText size={16} color="#0A5C2B"/>},
    {label:"Verified Payout",value:source?money(source.actualPaidMinor):"—",tone:"blue",icon:<IconCheckCircle size={16} color="#2563EB"/>},
    {label:"Outstanding Due",value:source&&["APPROVED","PARTIALLY_SETTLED","SETTLED"].includes(source.state)?money(source.outstandingMinor):"—",tone:"purple",icon:<IconCoins size={16} color="#7C3AED"/>}
   ]}/>
   <HealthNotice text={error} error/>
   <HealthNotice text={notice}/>
   {loading&&<ActivityIndicator accessibilityLabel="Checking original settlement" color={CG_HEALTH_COLORS.greenPrimary}/>}
   <HealthSectionCard title="Center & Liability Period" icon={<IconBuilding size={16} color="#FFFFFF"/>}>
    <NativeCustomDropdown
     label="Verified healthcare center"
     placeholder="Select a center"
     searchable={centers.length>6}
     disabled={busy||loading||uncertain}
     value={center}
     onChange={setCenter}
     options={centers.map(x=>({value:x.centerRef,label:x.name}))}
    />
    <View style={styles.fieldWrap}>
     <Text style={styles.label}>Original liability month (YYYY-MM)</Text>
     <TextInput
      accessibilityLabel="Original monthly period"
      style={styles.input}
      placeholder="2026-11"
      placeholderTextColor="#94A3B8"
      value={month}
      editable={!busy&&!uncertain}
      maxLength={7}
      autoCapitalize="none"
      autoComplete="off"
      importantForAutofill="no"
      onChangeText={setMonth}
     />
    </View>
    {!source&&!loading&&(
     <View style={cgHealthSharedStyles.emptyBox}>
      <Text style={cgHealthSharedStyles.emptyTitle}>Select Center &amp; Liability Month</Text>
      <Text style={cgHealthSharedStyles.emptySub}>Choose an approved healthcare center and enter a liability month (YYYY-MM) to inspect claims and verified payouts.</Text>
     </View>
    )}
   </HealthSectionCard>
   {source&&(
    <HealthSectionCard
     title={`Settlement Overview — ${source.month}`}
     icon={<IconFileText size={16} color="#FFFFFF"/>}
     rightSlot={<HealthStatusBadge status={source.effectiveState??source.state}/>}
    >
     <View style={styles.kvRow}>
      <Text style={styles.note}>{source.state==="NOT_PREPARED"?"Eligible posted Foundation liabilities":source.state==="PROPOSED"?"Prepared claim awaiting approval":"Approved monthly Foundation claim"}</Text>
      <Text style={styles.amount}>{money(claimedMinor)}</Text>
     </View>
     <View style={styles.kvRow}>
      <Text style={styles.note}>Actual verified provider payout</Text>
      <Text style={styles.amount}>{money(source.actualPaidMinor)}</Text>
     </View>
     <View style={styles.kvRow}>
      <Text style={styles.note}>Claim still due</Text>
      <Text style={styles.amount}>{["APPROVED","PARTIALLY_SETTLED","SETTLED"].includes(source.state)?money(source.outstandingMinor):"Not yet approved"}</Text>
     </View>
     <View style={styles.kvRow}>
      <Text style={styles.note}>Verified patient collections</Text>
      <Text style={styles.amount}>{source.collectionsScope==="VERIFIED_TO_DATE_FOR_COMPLETED_SERVICES"?money(source.patientCollectedVerifiedMinor):"Not available"}</Text>
     </View>
     {source.adjustedFoundationMinor&&BigInt(source.adjustedFoundationMinor)>0n&&(
      <View style={styles.breakdownBox}>
       <Text style={styles.note}>Original approved claim: {money(source.originalApprovedFoundationMinor)}</Text>
       <Text style={styles.note}>Verified liability correction: {money(source.adjustedFoundationMinor)}</Text>
       <Text style={styles.note}>Original gross bank payout: {money(source.grossFoundationPaidMinor)}</Text>
       <Text style={styles.note}>Actually recovered incoming bank money: {money(source.verifiedProviderRecoveryMinor)}</Text>
      </View>
     )}
     {source.collectionsScope==="VERIFIED_TO_DATE_FOR_COMPLETED_SERVICES"&&source.centerGrossServicesMinor!==undefined&&(
      <View style={styles.breakdownBox}>
       <Text style={styles.heading}>Original completed-service financial breakdown</Text>
       <Text style={styles.amount}>Gross service value: {money(source.centerGrossServicesMinor)}</Text>
       <Text style={styles.note}>Patient payable: {money(source.patientPayableMinor)}</Text>
       <Text style={styles.note}>Center collections verified to date: {money(source.patientCollectedVerifiedMinor)}</Text>
       <Text style={styles.note}>Partner-attested patient collections: {money(source.partnerPatientCollectedAttestedMinor)}</Text>
       <Text style={styles.note}>Center refunds/corrections to date: {money(source.patientRefundedMinor)}</Text>
       <Text style={styles.amount}>Original Foundation obligation: {money(source.foundationApprovedLiabilityMinor)}</Text>
      </View>
     )}
     <View style={styles.actionsRow}>
      {source.state==="NOT_PREPARED"&&canPropose&&(
       <HealthButton label="Prepare original monthly claim" disabled={busy||uncertain||!source.postedLiabilities} onPress={()=>
        Alert.alert("Prepare completed-service claim?",
         "The claim contains only the original posted Foundation liability. No cash or provider transfer occurs.",[
          {text:"Cancel",style:"cancel"},
          {text:"Prepare",onPress:()=>void write("propose")}
         ])}/>
      )}
      {source.state==="PROPOSED"&&canReview&&(
       <HealthButton label="Independently approve claim" disabled={busy||uncertain} onPress={()=>
        Alert.alert("Approve protected monthly claim?",
         "Independently approve the original evidence only. This does not send money.",[
          {text:"Cancel",style:"cancel"},
          {text:"Approve",onPress:()=>void write("review")}
         ])}/>
      )}
      <HealthButton label="Refresh claim state" variant="outline" disabled={busy} onPress={()=>void refresh()} icon={<IconRefresh size={14} color={CG_HEALTH_COLORS.text}/>}/>
     </View>
     {uncertain&&<HealthNotice error text="Last outcome uncertain. Check this original claim before another action."/>}
     {canPay&&!uncertain&&["APPROVED","PARTIALLY_SETTLED"].includes(source.state)&&(
      <NativeVerifiedProviderPayout key={source.settlementRef} token={token} centerRef={center} month={month} onExpired={onExpired} onApplied={refresh}/>
     )}
    </HealthSectionCard>
   )}
  </ScrollView>
 </SafeAreaView>;
}
const styles=StyleSheet.create({
 page:{flex:1,backgroundColor:CG_HEALTH_COLORS.canvas},
 content:{padding:14,gap:12,paddingBottom:42},
 fieldWrap:{gap:5},
 label:{fontSize:12,fontWeight:"700",color:CG_HEALTH_COLORS.textMuted},
 heading:{fontSize:14,fontWeight:"700",color:CG_HEALTH_COLORS.text},
 amount:{fontSize:13.5,fontWeight:"700",color:CG_HEALTH_COLORS.text,fontVariant:["tabular-nums"]},
 note:{fontSize:12,lineHeight:18,color:CG_HEALTH_COLORS.textMuted},
 kvRow:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8,paddingVertical:6,borderBottomWidth:1,borderBottomColor:"#F1F5F9"},
 breakdownBox:{backgroundColor:CG_HEALTH_COLORS.mintSoft,borderWidth:1,borderColor:CG_HEALTH_COLORS.borderMint,borderRadius:10,padding:12,gap:5},
 actionsRow:{flexDirection:"row",flexWrap:"wrap",gap:8,marginTop:4},
 input:{minHeight:46,borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,backgroundColor:"#FFFFFF",paddingHorizontal:12,color:CG_HEALTH_COLORS.text,fontSize:14}
});
