import {useCallback,useEffect,useRef,useState} from "react";
import {ActivityIndicator,ScrollView,StyleSheet,Text,TextInput,View} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";
import {IconCheckCircle,IconFileText,IconRefresh,IconShieldCheck,IconXCircle} from "../dashboard/dashboard-icons";
import {
 CG_HEALTH_COLORS,CG_HEALTH_FONT,HealthButton,HealthHeroHeader,HealthKpiGrid,
 HealthNotice,HealthSectionCard,HealthStatusBadge,cgHealthSharedStyles,useHealthResponsive
} from "./native-health-theme";

type Review={caseRef:string;reference:string;title:string;status:string;revision:number};
type Detail=Review&{
 capability?:string;centerName?:string;
 validFrom?:string;validUntil?:string|null;independentReviewerRequired:true;
};
type Grant={
 centerRef:string;centerName:string;providerName:string;
 capability:string;status:string;version:number;global:string;effective:false;
 approvedCaseRef:string|null;readyToApply:boolean;
};
type Props={token:string;onExit:()=>void;onExpired:()=>void;canReview:boolean;canPublish:boolean};

async function api<T>(
 token:string,path:string,method:"GET"|"POST"="GET",body?:object
):Promise<T>{
 const response=await identityRequest(path,{
  method,cache:"no-store",
  headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 const data:unknown=await response.json().catch(()=>null);
 if(!response.ok)throw Object.assign(new Error(
  data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"
   ?data.message:"The original capability review could not be confirmed."
 ),{status:response.status});
 return data as T;
}

const nice=(s:string)=>s.replaceAll("_"," ").toLowerCase().replace(/\b\w/g,x=>x.toUpperCase());

export function NativeErpGrantReviews({
 token,onExit,onExpired,canReview,canPublish
}:Props){
 const {pad,isTablet}=useHealthResponsive();
 const [items,setItems]=useState<Review[]>([]);
 const [current,setCurrent]=useState<Detail|null>(null);
 const [grants,setGrants]=useState<Grant[]>([]);
 const [action,setAction]=useState<"APPROVE"|"RETURN"|"REJECT">("APPROVE");
 const [remarks,setRemarks]=useState("");
 const [reviewPassword,setReviewPassword]=useState("");
 const [publishPassword,setPublishPassword]=useState("");
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [uncertain,setUncertain]=useState(false);
 const [notice,setNotice]=useState("");
 const [error,setError]=useState("");
 const key=useRef(""),epoch=useRef(0);

 const load=useCallback(async()=>{
  const n=++epoch.current;
  setLoading(true);
  try{
   const [inbox,registered]=await Promise.all([
    canReview?api<{cases:Review[]}>(token,"/api/health/erp-grant-reviews/"):
     Promise.resolve({cases:[] as Review[]}),
    canPublish?api<{grants:Grant[]}>(token,"/api/v1/health-network/erp-grants/foundation"):
     Promise.resolve({grants:[] as Grant[]})
   ]);
   if(n===epoch.current){
    setItems(inbox.cases);setGrants(registered.grants);
    setError("");setUncertain(false);
   }
  }catch(e){
   if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
   if(n===epoch.current)setError(e instanceof Error?e.message:"The Foundation capability queue is unavailable.");
  }finally{if(n===epoch.current)setLoading(false);}
 },[token,canReview,canPublish,onExpired]);

 useEffect(()=>{void load();return()=>{epoch.current++;};},[load]);

 async function select(ref:string){
  const n=++epoch.current;setError("");setNotice("");
  try{
   const data=await api<Detail>(token,"/api/health/erp-grant-reviews/"+encodeURIComponent(ref));
   if(n===epoch.current){
    setCurrent(data);setReviewPassword("");setPublishPassword("");
    setRemarks("");key.current="";
   }
  }catch(e){
   if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
   if(n===epoch.current)setError(e instanceof Error?e.message:"The original case is unavailable.");
  }
 }

 async function decide(){
  if(!canReview||!current||busy||uncertain||reviewPassword.length<8||
   !["SUBMITTED","IN_REVIEW"].includes(current.status))return;
  if(!key.current)key.current=Crypto.randomUUID();
  setBusy(true);setError("");setNotice("");
  try{
   await api(token,"/api/health/erp-grant-reviews/"+encodeURIComponent(current.caseRef)+"/decide","POST",{
    requestKey:key.current,expectedRevision:current.revision,
    action,remarks,currentPassword:reviewPassword
   });
   key.current="";setReviewPassword("");await load();await select(current.caseRef);
   setNotice("Independent decision saved in the original Foundation approval case.");
  }catch(e){
   if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
   setUncertain(true);
   setError(e instanceof Error?e.message:"Decision uncertain. Check the original case before retrying.");
  }finally{setBusy(false);}
 }

 async function publish(){
  if(!canPublish||!current||busy||uncertain||current.status!=="PENDING_OWNER"||
   publishPassword.length<8)return;
  setBusy(true);setError("");setNotice("");
  try{
   await api(token,"/api/v1/health-network/erp-grants/reviews/"+encodeURIComponent(current.caseRef)+"/apply","POST",{
    currentPassword:publishPassword
   });
   setPublishPassword("");await load();await select(current.caseRef);
   setNotice("Center capability approved. Optional ERP operations remain unavailable until the owning module is installed.");
  }catch(e){
   if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
   setUncertain(true);
   setError(e instanceof Error?e.message:"The approved grant was not confirmed. Recheck original status.");
  }finally{setBusy(false);}
 }

 async function publishReady(g:Grant){
  if(!canPublish||busy||uncertain||!g.readyToApply||!g.approvedCaseRef||
   publishPassword.length<8)return;
  setBusy(true);setError("");setNotice("");
  try{
   await api(token,"/api/v1/health-network/erp-grants/reviews/"+encodeURIComponent(g.approvedCaseRef)+"/apply","POST",{
    currentPassword:publishPassword,expectedVersion:g.version
   });
   setPublishPassword("");await load();
   setNotice("Approved center capability recorded. Actual ERP operations remain disabled.");
  }catch(e){
   if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
   setUncertain(true);
   setError(e instanceof Error?e.message:"Approved grant outcome uncertain. Check the original state.");
  }finally{setBusy(false);}
 }

 async function changeGrant(g:Grant,operation:"suspend"|"withdraw"){
  if(!canPublish||busy||uncertain||publishPassword.length<8)return;
  setBusy(true);setError("");setNotice("");
  try{
   await api(token,"/api/v1/health-network/erp-grants/foundation/"+
    encodeURIComponent(g.centerRef)+"/"+encodeURIComponent(g.capability)+"/"+operation,"POST",{
     currentPassword:publishPassword,expectedVersion:g.version
    });
   setPublishPassword("");await load();
   setNotice("Optional center capability was "+(operation==="suspend"?"suspended":"withdrawn")+
    ". No separate ERP module has been enabled.");
  }catch(e){
   if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
   setUncertain(true);
   setError(e instanceof Error?e.message:"This capability change is uncertain. Recheck original state.");
  }finally{setBusy(false);}
 }

 const awaiting=items.filter(c=>["SUBMITTED","IN_REVIEW"].includes(c.status)).length;

 return <SafeAreaView style={cgHealthSharedStyles.screen} edges={["top","bottom"]}>
  <ScrollView contentContainerStyle={[cgHealthSharedStyles.content,{padding:pad}]}>
   <HealthHeroHeader
    eyebrow="CareGanga Healthcare"
    title="Optional Healthcare Capability Approvals"
    subtitle="Partner operations are separately installed and disabled by default. Authorizes a center only."
    onBack={onExit}
    rightAction={<HealthButton label="Refresh" variant="outline" disabled={busy}
     icon={<IconRefresh size={14} color={CG_HEALTH_COLORS.greenPrimary}/>}
     onPress={()=>void load()}/>}
   />
   <HealthKpiGrid items={[
    {label:"Review Cases",value:items.length,tone:"emerald"},
    {label:"Awaiting Decision",value:awaiting,tone:"amber"},
    {label:"Center Grants",value:grants.length,tone:"purple"}
   ]}/>
   {loading&&<ActivityIndicator color={CG_HEALTH_COLORS.greenPrimary} accessibilityLabel="Loading capability queue"/>}
   {!!error&&<HealthNotice error text={error}/>}
   {!!notice&&<HealthNotice text={notice}/>}
   {uncertain&&<HealthNotice error text="A recent change may already be recorded. Refresh the original case before retrying."/>}
   {canReview&&<HealthSectionCard title="Independent CG-03 approval cases" icon={<IconFileText size={16} color="#FFFFFF"/>}>
    {items.length===0&&<HealthNotice text="No capability reviews are currently available."/>}
    {items.map(c=><View key={c.caseRef} style={styles.card}>
     <View style={styles.rowBetween}>
      <Text style={styles.cardTitle}>{c.title}</Text>
      <HealthStatusBadge status={c.status}/>
     </View>
     <Text style={styles.note}>{c.reference}</Text>
     <HealthButton label={current?.caseRef===c.caseRef?"Selected":"Inspect review case"}
      variant={current?.caseRef===c.caseRef?"mint":"outline"} disabled={busy}
      onPress={()=>void select(c.caseRef)}/>
    </View>)}
    {current&&<View style={styles.detailCard}>
     <View style={styles.rowBetween}>
      <Text style={styles.cardTitle}>{current.title}</Text>
      <HealthStatusBadge status={current.status}/>
     </View>
     <Text style={styles.note}>
      {current.centerName?current.centerName+" · ":""}{current.capability?nice(current.capability):""}
     </Text>
     {!!current.validFrom&&<Text style={styles.note}>
      Proposed effective from: {new Date(current.validFrom).toLocaleDateString("en-IN")}
      {current.validUntil?" Until "+new Date(current.validUntil).toLocaleDateString("en-IN"):""}
     </Text>}
     {["SUBMITTED","IN_REVIEW"].includes(current.status)&&<View style={styles.stack}>
      <NativeCustomDropdown
       label="Independent decision"
       options={[
        {value:"APPROVE",label:"Approve source request"},
        {value:"RETURN",label:"Return for correction"},
        {value:"REJECT",label:"Reject request"}
       ]}
       value={action}
       onChange={v=>{setAction(v as typeof action);key.current="";}}
       disabled={busy}
      />
      <View style={isTablet?styles.gridRow:styles.stack}>
       <View style={isTablet?styles.gridCol:styles.field}>
        <Text style={cgHealthSharedStyles.fieldLabel}>Current Foundation password *</Text>
        <TextInput style={cgHealthSharedStyles.input} secureTextEntry value={reviewPassword}
         placeholder="Min 8 characters" placeholderTextColor={CG_HEALTH_COLORS.textLight}
         editable={!busy} onChangeText={setReviewPassword}/>
       </View>
       <View style={isTablet?styles.gridCol:styles.field}>
        <Text style={cgHealthSharedStyles.fieldLabel}>Remarks</Text>
        <TextInput style={cgHealthSharedStyles.input} value={remarks} maxLength={500}
         placeholder="Optional review note" placeholderTextColor={CG_HEALTH_COLORS.textLight}
         editable={!busy} onChangeText={v=>{setRemarks(v);key.current="";}}/>
       </View>
      </View>
      <HealthButton label="Record independent decision" variant="primary"
       disabled={busy||uncertain||reviewPassword.length<8}
       icon={<IconCheckCircle size={15} color="#FFFFFF"/>}
       onPress={()=>void decide()}/>
     </View>}
     {current.status==="PENDING_OWNER"&&canPublish&&
      <HealthButton label="Apply approved center grant" variant="primary"
       disabled={busy||uncertain||publishPassword.length<8}
       icon={<IconCheckCircle size={15} color="#FFFFFF"/>}
       onPress={()=>void publish()}/>}
    </View>}
   </HealthSectionCard>}
   {canPublish&&<HealthSectionCard title="Actual center permission ledger" icon={<IconShieldCheck size={16} color="#FFFFFF"/>}>
    <View style={styles.field}>
     <Text style={cgHealthSharedStyles.fieldLabel}>Current Foundation password for protected publication / suspension</Text>
     <TextInput style={cgHealthSharedStyles.input} secureTextEntry value={publishPassword}
      placeholder="Enter current Foundation password" placeholderTextColor={CG_HEALTH_COLORS.textLight}
      editable={!busy} onChangeText={setPublishPassword}/>
    </View>
    {grants.length===0&&<HealthNotice text="No center has requested optional ERP access."/>}
    {grants.map(g=><View key={g.centerRef+g.capability} style={styles.card}>
     <View style={styles.rowBetween}>
      <Text style={styles.cardTitle}>{g.centerName} · {g.providerName}</Text>
      <HealthStatusBadge status={g.status}/>
     </View>
     <Text style={styles.note}>{nice(g.capability)} · {nice(g.global)} · No module enabled</Text>
     <View style={isTablet?styles.actionRow:styles.stack}>
      {g.readyToApply&&g.approvedCaseRef&&
       <HealthButton label="Apply independently approved grant" variant="primary"
        disabled={busy||uncertain||publishPassword.length<8}
        icon={<IconCheckCircle size={15} color="#FFFFFF"/>}
        onPress={()=>void publishReady(g)}/>}
      {g.status==="APPROVED"&&
       <HealthButton label="Suspend" variant="outline"
        disabled={busy||uncertain||publishPassword.length<8}
        onPress={()=>void changeGrant(g,"suspend")}/>}
      {g.status!=="WITHDRAWN"&&
       <HealthButton label="Withdraw" variant="danger"
        disabled={busy||uncertain||publishPassword.length<8}
        icon={<IconXCircle size={15} color={CG_HEALTH_COLORS.danger}/>}
        onPress={()=>void changeGrant(g,"withdraw")}/>}
     </View>
    </View>)}
   </HealthSectionCard>}
  </ScrollView>
 </SafeAreaView>;
}

const styles=StyleSheet.create({
 stack:{gap:10},
 gridRow:{flexDirection:"row",gap:10},
 gridCol:{flex:1,minWidth:0,gap:5},
 field:{gap:5},
 actionRow:{flexDirection:"row",flexWrap:"wrap",gap:8},
 card:{backgroundColor:CG_HEALTH_COLORS.canvas,borderWidth:1,borderColor:CG_HEALTH_COLORS.border,
  borderRadius:12,padding:12,gap:8},
 detailCard:{backgroundColor:CG_HEALTH_COLORS.mintSoft,borderWidth:1,borderColor:CG_HEALTH_COLORS.borderMint,
  borderRadius:12,padding:12,gap:10},
 rowBetween:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap"},
 cardTitle:{fontSize:14,fontWeight:"700",color:CG_HEALTH_COLORS.text,fontFamily:CG_HEALTH_FONT,flexShrink:1},
 note:{fontSize:12.5,color:CG_HEALTH_COLORS.textMuted,lineHeight:18,fontFamily:CG_HEALTH_FONT}
});
