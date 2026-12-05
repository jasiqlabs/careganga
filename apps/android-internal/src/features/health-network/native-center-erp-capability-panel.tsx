import {useCallback,useEffect,useRef,useState} from "react";
import {ActivityIndicator,StyleSheet,Text,TextInput,View} from "react-native";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";
import {IconCheckCircle,IconRefresh,IconShieldCheck} from "../dashboard/dashboard-icons";
import {
 CG_HEALTH_COLORS,CG_HEALTH_FONT,HealthButton,HealthNotice,HealthSectionCard,
 HealthStatusBadge,cgHealthSharedStyles,useHealthResponsive
} from "./native-health-theme";

type Cap="LAB_ERP"|"PHARMACY_ERP"|"NURSING_ERP"|"OT_ERP";
type Current={
 capability:Cap;state:string;version:number;reviewStatus:string|null;
 deployment:"OFF"|"NOT_AVAILABLE";requestedGlobal:boolean;
 effective:false;canUseOperations:false;message:string;
};
type Response={capabilities:Current[]};
const names:Record<Cap,string>={
 LAB_ERP:"Lab operations",
 PHARMACY_ERP:"Pharmacy operations",
 NURSING_ERP:"Nursing operations",
 OT_ERP:"Operation theatre operations"
};

async function request<T>(
 token:string,path:string,method:"GET"|"POST"="GET",body?:object
):Promise<T>{
 const r=await identityRequest("/api/v1/health-network/erp-grants/"+path,{
  method,cache:"no-store",
  headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 const data:unknown=await r.json().catch(()=>null);
 if(!r.ok)throw Object.assign(new Error(
  data&&typeof data==="object"&&"message" in data&&typeof data.message==="string"
   ?data.message:"The original optional capability status could not be confirmed."
 ),{status:r.status});
 return data as T;
}

export function NativeCenterErpCapabilityPanel({
 token,centerRef,onExpired
}:{token:string;centerRef:string;onExpired:()=>void}){
 const {isTablet}=useHealthResponsive();
 const [rows,setRows]=useState<Current[]>([]);
 const [selected,setSelected]=useState<Cap>("PHARMACY_ERP");
 const [from,setFrom]=useState("");
 const [until,setUntil]=useState("");
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [uncertain,setUncertain]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const key=useRef(""),epoch=useRef(0);

 const load=useCallback(async()=>{
  const i=++epoch.current;
  setLoading(true);
  try{
   const data=await request<Response>(token,"my-centers/"+encodeURIComponent(centerRef));
   if(i===epoch.current){setRows(data.capabilities);setUncertain(false);setError("");}
  }catch(e){
   if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
   if(i===epoch.current)setError(e instanceof Error?e.message:"Current capability status unavailable.");
  }finally{if(i===epoch.current)setLoading(false);}
 },[token,centerRef,onExpired]);

 useEffect(()=>{
  setRows([]);setUncertain(false);key.current="";
  void load();
  return()=>{epoch.current++;};
 },[load]);

 const item=rows.find(x=>x.capability===selected);
 const locked=item?.state==="APPROVED"||item?.state==="SUSPENDED"||
  (item?.state==="REQUESTED"&&!["RETURNED","REJECTED"].includes(item.reviewStatus??""));
 const canSubmit=!!from&&!busy&&!uncertain&&!locked&&!!item&&(!until||until>from);

 async function submit(){
  if(!canSubmit||!item)return;
  if(!key.current)key.current=Crypto.randomUUID();
  setBusy(true);setError("");setNotice("");
  try{
   const response=await request<{message:string;replayed:boolean}>(
    token,"my-centers/"+encodeURIComponent(centerRef),"POST",{
     requestKey:key.current,capability:selected,expectedVersion:item.version,
     effectiveFrom:new Date(from+"T00:00:00.000Z").toISOString(),
     effectiveUntil:until?new Date(until+"T00:00:00.000Z").toISOString():null
    }
   );
   key.current="";await load();
   setNotice(response.replayed?"Your earlier request was found.":response.message);
  }catch(e){
   if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
   setUncertain(true);
   setError(e instanceof Error?e.message:"Request outcome uncertain. Recheck the original center before retrying.");
  }finally{setBusy(false);}
 }

 return <HealthSectionCard
  title="Optional center operations"
  icon={<IconShieldCheck size={16} color="#FFFFFF"/>}
  rightSlot={<HealthButton label="Refresh" variant="outline" disabled={busy}
   icon={<IconRefresh size={14} color={CG_HEALTH_COLORS.greenPrimary}/>}
   onPress={()=>void load()}/>}
 >
  <Text style={styles.note}>
   CareGanga’s normal healthcare directory, professional consultations, approved fees and Foundation support work without any ERP. Lab, pharmacy, nursing and operation theatre ERP are separate optional modules. Requesting or even approving permission does not install or enable them.
  </Text>
  {loading&&<ActivityIndicator color={CG_HEALTH_COLORS.greenPrimary} accessibilityLabel="Loading capability permissions"/>}
  {!!error&&<HealthNotice error text={error}/>}
  {!!notice&&<HealthNotice text={notice}/>}
  {!loading&&rows.length===0&&<HealthNotice text="No optional operational permission confirmed."/>}
  {rows.length>0&&<View style={styles.stack}>
   {rows.map(row=><View key={row.capability} style={styles.capCard}>
    <View style={styles.rowBetween}>
     <Text style={styles.capTitle}>{names[row.capability]}</Text>
     <HealthStatusBadge status={row.state}/>
    </View>
    <Text style={styles.note}>
     Independent review: {(row.reviewStatus??"Not submitted").replaceAll("_"," ")} · Deployment: {row.deployment.replaceAll("_"," ")}
    </Text>
    {!!row.message&&<Text style={styles.note}>{row.message}</Text>}
   </View>)}
   <View style={styles.formCard}>
    <NativeCustomDropdown
     label="Optional capability to request"
     options={(Object.keys(names) as Cap[]).map(value=>({value,label:names[value]}))}
     value={selected}
     onChange={v=>{setSelected(v as Cap);key.current="";}}
     disabled={busy}
    />
    <View style={isTablet?styles.gridRow:styles.stack}>
     <View style={isTablet?styles.gridCol:styles.field}>
      <Text style={cgHealthSharedStyles.fieldLabel}>Requested start date (YYYY-MM-DD)</Text>
      <TextInput style={cgHealthSharedStyles.input} value={from}
       placeholder="YYYY-MM-DD" placeholderTextColor={CG_HEALTH_COLORS.textLight}
       maxLength={10} editable={!busy&&!locked}
       onChangeText={v=>{setFrom(v);key.current="";}}/>
     </View>
     <View style={isTablet?styles.gridCol:styles.field}>
      <Text style={cgHealthSharedStyles.fieldLabel}>Optional end date (YYYY-MM-DD)</Text>
      <TextInput style={cgHealthSharedStyles.input} value={until}
       placeholder="YYYY-MM-DD" placeholderTextColor={CG_HEALTH_COLORS.textLight}
       maxLength={10} editable={!busy&&!locked}
       onChangeText={v=>{setUntil(v);key.current="";}}/>
     </View>
    </View>
    {locked&&<HealthNotice text="This permission already has an active review or approved record. A new request cannot bypass independent Foundation approval."/>}
    <HealthButton label={busy?"Submitting…":"Request independent Foundation approval"}
     variant="primary" disabled={!canSubmit}
     icon={<IconCheckCircle size={15} color="#FFFFFF"/>}
     onPress={()=>void submit()}/>
    {uncertain&&<HealthNotice error text="The request may already have been received. Refresh its original status before creating a different request."/>}
   </View>
  </View>}
 </HealthSectionCard>;
}

const styles=StyleSheet.create({
 stack:{gap:10},
 gridRow:{flexDirection:"row",gap:10},
 gridCol:{flex:1,minWidth:0,gap:5},
 field:{gap:5},
 capCard:{backgroundColor:CG_HEALTH_COLORS.canvas,borderWidth:1,borderColor:CG_HEALTH_COLORS.border,
  borderRadius:12,padding:12,gap:6},
 formCard:{backgroundColor:CG_HEALTH_COLORS.canvas,borderWidth:1,borderColor:CG_HEALTH_COLORS.border,
  borderRadius:12,padding:12,gap:10},
 rowBetween:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap"},
 capTitle:{fontSize:14,fontWeight:"700",color:CG_HEALTH_COLORS.text,fontFamily:CG_HEALTH_FONT,flexShrink:1},
 note:{fontSize:12.5,color:CG_HEALTH_COLORS.textMuted,lineHeight:18,fontFamily:CG_HEALTH_FONT}
});
