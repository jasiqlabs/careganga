import {useCallback,useEffect,useRef,useState} from "react";
import {ActivityIndicator,Alert,StyleSheet,Text,TextInput,View}
 from "react-native";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";
import {IconBuilding,IconCheckCircle,IconCoins,IconRefresh,IconSearch,IconXCircle} from "../dashboard/dashboard-icons";
import {CG_HEALTH_COLORS,CG_HEALTH_FONT,HealthButton,HealthNotice,HealthSectionCard,HealthStatusBadge,cgHealthSharedStyles,useHealthResponsive} from "./native-health-theme";
type Association={associationRef:string;centerRef?:string;doctorRef?:string;
 name:string;status:string;version:number;centerStatus?:string;
 specialties?:string[]};
type Candidate={centerRef?:string;doctorRef?:string;name:string;
 providerName?:string;pinCode?:string;specialties?:string[]};
type Fee={feeRef:string;feeKind:string;consultationMode:string;amountMinor:number;
 status:string;effectiveFromUtc:string;effectiveToUtc:string|null;
 current:boolean;version:number};
type Props={token:string;onExpired:()=>void;doctorRef?:string;centerRef?:string;
 canManage:boolean;canVerify:boolean};
const money=(x:number)=>"₹"+(x/100).toLocaleString("en-IN",{
 minimumFractionDigits:2,maximumFractionDigits:2});
const feeAmount=(x:string)=>{
 if(!/^(0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(x.trim()))
  throw Error("Enter a nonnegative fee in rupees, with at most two decimals.");
 const [rupees,paise=""]=x.trim().split(".");
 return Number(rupees)*100+Number(paise.padEnd(2,"0"));
};
const textLabel=(x:string)=>x.replaceAll("_"," ").toLowerCase()
 .replace(/\b\w/g,c=>c.toUpperCase());
async function api<T>(token:string,path:string,method:"GET"|"POST"="GET",
 body?:object){
 const res=await identityRequest("/api/v1/health-network/"+path,{
  method,cache:"no-store",headers:{Authorization:"Bearer "+token,
   ...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{})});
 if(!res.ok)throw Object.assign(new Error(
  res.status===401?"Sign in again.":
  res.status===403?"Your current clinician or center permission denies this action.":
  res.status===409?"Current association or fee version changed; refresh.":
  "The original professional fee source is unavailable."
 ),{status:res.status});
 return res.json() as Promise<T>;
}
export function NativeDoctorCenterFees({token,onExpired,doctorRef,centerRef,
 canManage,canVerify}:Props){
 const own=!!centerRef&&!doctorRef;
 const base=own?"my-centers/"+encodeURIComponent(centerRef??"")+"/doctors":
  "doctors/"+encodeURIComponent(doctorRef??"")+"/centers";
 const [links,setLinks]=useState<Association[]>([]);
 const [options,setOptions]=useState<Candidate[]>([]);
 const [query,setQuery]=useState(""),[candidate,setCandidate]=useState("");
 const [active,setActive]=useState("");
 const [fees,setFees]=useState<Fee[]>([]);
 const [kind,setKind]=useState("CONSULTATION"),[mode,setMode]=useState("IN_PERSON");
 const [rupees,setRupees]=useState(""),[from,setFrom]=useState("");
 const [until,setUntil]=useState("");
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [uncertain,setUncertain]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const key=useRef<Record<string,string>>({});
 const epoch=useRef(0);
 const report=useCallback((error:unknown)=>{
  if(error&&typeof error==="object"&&"status" in error&&error.status===401)
   onExpired();
  if(!(error&&typeof error==="object"&&"status" in error&&
   typeof error.status==="number"&&error.status<500))
   setUncertain(true);
  setError(error instanceof Error?error.message:"Original fee status unavailable.");
 },[onExpired]);
 const load=useCallback(async()=>{
  const result=await api<{centers?:Association[];doctors?:Association[]}>(token,base);
  const list=own?result.doctors:result.centers;
  if(!Array.isArray(list))throw Error("Original doctor association list unavailable.");
  setLinks(list);
 },[token,base,own]);
 const feeRoute=(link:Association)=>own?
  base+"/"+encodeURIComponent(link.doctorRef??"")+
   "/associations/"+encodeURIComponent(link.associationRef)+"/fees":
  base+"/"+encodeURIComponent(link.associationRef)+"/fees";
 const loadFees=useCallback(async(path:string)=>{
  const turn=++epoch.current;
  const result=await api<{fees:Fee[]}>(token,path);
  if(turn===epoch.current){
   if(!Array.isArray(result.fees))throw Error("Original fee history unavailable.");
   setFees(result.fees);
  }
 },[token]);
 useEffect(()=>{
  let live=true;setLoading(true);setLinks([]);setActive("");
  setFees([]);setUncertain(false);++epoch.current;
  void load().catch(e=>{if(live)report(e)})
   .finally(()=>{if(live)setLoading(false)});
  return()=>{live=false;++epoch.current};
 },[load,report]);
 const {isTablet}=useHealthResponsive();
 const input=(name:string,value:string,onChange:(s:string)=>void,max=120)=>
  <View style={styles.field}>
   <Text style={cgHealthSharedStyles.fieldLabel}>{name}</Text>
   <TextInput accessibilityLabel={name} style={cgHealthSharedStyles.input} value={value}
    placeholderTextColor={CG_HEALTH_COLORS.textLight}
    maxLength={max} onChangeText={onChange} editable={!busy&&!uncertain}/>
  </View>;
 async function candidates(){
  if(busy||uncertain)return;
  setBusy(true);setError("");setOptions([]);setCandidate("");
  const url=own?
   "my-centers/"+encodeURIComponent(centerRef??"")+
    "/eligible-doctors?q="+encodeURIComponent(query.trim()):
   "doctors/eligible-centers?q="+encodeURIComponent(query.trim());
  try{
   const result=await api<{centers?:Candidate[];doctors?:Candidate[]}>(token,url);
   const items=own?result.doctors:result.centers;
   if(!Array.isArray(items))throw Error("No currently verified candidates available.");
   setOptions(items);
  }catch(e){report(e)}finally{setBusy(false)}
 }
 async function write(op:string,path:string,payload:object,after:()=>Promise<void>){
  if(busy||uncertain)return;
  setBusy(true);setError("");setNotice("");
  if(!key.current[op])key.current[op]=Crypto.randomUUID();
  try{
   await api(token,path,"POST",{...payload,requestKey:key.current[op]});
   delete key.current[op];setUncertain(false);
   await after();
   setNotice("Original doctor and center source updated. Approval remains separate.");
  }catch(e){
   if(e&&typeof e==="object"&&"status" in e&&
    typeof e.status==="number"&&e.status<500)delete key.current[op];
   report(e);
  }finally{setBusy(false)}
 }
 async function proposeAssociation(){
  if(!canManage||!candidate)return;
  const ref=own?"my-centers/"+encodeURIComponent(centerRef??"")+"/doctors":
   "doctors/"+encodeURIComponent(doctorRef??"")+"/centers";
  await write("link:"+candidate,ref,own?{doctorRef:candidate}:{centerRef:candidate},
   async()=>{setCandidate("");setOptions([]);await load()});
 }
 async function changeAssociation(item:Association,action:"approve"|"suspend"){
  if(own||!canVerify)return;
  const path=base+"/"+encodeURIComponent(item.associationRef)+"/"+action;
  await write(action+":"+item.associationRef,path,{expectedVersion:item.version},
   async()=>{await load();if(active===item.associationRef)await loadFees(feeRoute(item))});
 }
 async function select(item:Association){
  setActive(item.associationRef);setFees([]);setError("");++epoch.current;
  if(item.status!=="APPROVED")return;
  try{await loadFees(feeRoute(item))}catch(e){report(e)}
 }
 async function proposeFee(item:Association){
  if(!canManage||item.status!=="APPROVED")return;
  try{
   const amount=feeAmount(rupees),start=new Date(from);
   const end=until?new Date(until):null;
   if(!from||!Number.isFinite(start.getTime())||
    (end&&(!Number.isFinite(end.getTime())||end.getTime()<=start.getTime())))
    throw Error("Choose valid fee effective date/time and later optional end.");
   await write("propose-fee:"+item.associationRef,feeRoute(item),{
    expectedAssociationVersion:item.version,feeKind:kind,
    consultationMode:mode,amountMinor:amount,
    effectiveFromUtc:start.toISOString(),effectiveToUtc:end?.toISOString()??null
   },async()=>{
    await loadFees(feeRoute(item));setRupees("");setFrom("");setUntil("");
   });
  }catch(e){report(e)}
 }
 async function approveFee(item:Association,fee:Fee){
  if(own||!canVerify||fee.status!=="PROPOSED")return;
  await write("approve-fee:"+fee.feeRef,feeRoute(item)+"/"+
   encodeURIComponent(fee.feeRef)+"/approve",{expectedVersion:fee.version},
   async()=>await loadFees(feeRoute(item)));
 }
 const selected=links.find(x=>x.associationRef===active);
 return <HealthSectionCard
  title={own?"Doctors at this center":"Doctor's approved center associations"}
  icon={<IconCoins size={16} color="#FFFFFF"/>}
  rightSlot={<HealthButton label="Refresh" variant="outline" disabled={busy}
   icon={<IconRefresh size={14} color={CG_HEALTH_COLORS.greenPrimary}/>}
   onPress={()=>{
    setUncertain(false);key.current={};setLoading(true);
    void load().catch(report).finally(()=>setLoading(false));
   }}/>}
 >
  <Text style={styles.note}>Only current verified clinicians and centers may be assigned. Proposed fees never become active without independent approval.</Text>
  {!!error&&<HealthNotice error text={error}/>}
  {!!notice&&<HealthNotice text={notice}/>}
  {loading&&<ActivityIndicator color={CG_HEALTH_COLORS.greenPrimary} accessibilityLabel="Loading original doctor associations"/>}
  {uncertain&&<HealthNotice error text="Last action may have succeeded. Refresh the original source and fees before another request."/>}
  {canManage&&<View style={styles.subCard}>
   <View style={styles.rowIconTitle}>
    <IconBuilding size={15} color={CG_HEALTH_COLORS.greenPrimary}/>
    <Text style={styles.subTitle}>{own?"Find verified doctors":
     "Find verified healthcare centers"}</Text>
   </View>
   {input("Search eligible name",query,setQuery,80)}
   <HealthButton label="Search current verified options" variant="outline"
    disabled={busy||uncertain}
    icon={<IconSearch size={15} color={CG_HEALTH_COLORS.greenPrimary}/>}
    onPress={()=>void candidates()}/>
   {options.length>0&&<NativeCustomDropdown
    label={own?"Select verified doctor":"Select verified center"}
    options={options.flatMap(item=>{
     const ref=own?item.doctorRef:item.centerRef;
     return ref?[{value:ref,label:item.name}]:[];
    })}
    value={candidate}
    onChange={setCandidate}
    disabled={busy||uncertain}
    searchable
   />}
   <HealthButton label="Propose original association for Foundation review" variant="primary"
    disabled={busy||uncertain||!candidate}
    icon={<IconCheckCircle size={15} color="#FFFFFF"/>}
    onPress={()=>Alert.alert(
     "Request this clinician-center association?",
     "Association is pending and no unapproved clinical or fee access is granted.",[
      {text:"Cancel",style:"cancel"},
      {text:"Propose",onPress:()=>void proposeAssociation()}
     ])}/>
  </View>}
  {links.map(item=><View key={item.associationRef} style={styles.subCard}>
   <View style={styles.rowBetween}>
    <Text style={styles.subTitle}>{item.name}</Text>
    <HealthStatusBadge status={item.status}/>
   </View>
   <View style={isTablet?styles.actionRow:styles.stack}>
    <HealthButton label="Show original fee history" variant="outline"
     disabled={busy||uncertain}
     onPress={()=>void select(item)}/>
    {!own&&canVerify&&item.status==="PENDING"&&
     <HealthButton label="Independently approve this center association" variant="primary"
      disabled={busy||uncertain}
      icon={<IconCheckCircle size={15} color="#FFFFFF"/>}
      onPress={()=>Alert.alert(
       "Approve verified association?","This is not a fee approval.",[
        {text:"Cancel",style:"cancel"},
        {text:"Approve",onPress:()=>void changeAssociation(item,"approve")}
       ])}/>}
    {!own&&canVerify&&item.status==="APPROVED"&&
     <HealthButton label="Suspend this doctor-center association" variant="danger"
      disabled={busy||uncertain}
      icon={<IconXCircle size={15} color={CG_HEALTH_COLORS.danger}/>}
      onPress={()=>Alert.alert(
       "Suspend clinician at this center?","Previously recorded fees stay in history.",[
        {text:"Cancel",style:"cancel"},
        {text:"Suspend",style:"destructive",
         onPress:()=>void changeAssociation(item,"suspend")}
       ])}/>}
   </View>
  </View>)}
  {selected&&selected.status==="APPROVED"&&<View style={styles.feeSection}>
   <Text style={styles.subTitle}>Original center fee history</Text>
   {fees.map(f=><View key={f.feeRef} style={styles.subCard}>
    <View style={styles.rowBetween}>
     <Text style={styles.feeTitle}>{textLabel(f.feeKind)} · {textLabel(f.consultationMode)} · {money(f.amountMinor)}</Text>
     <HealthStatusBadge status={f.status}/>
    </View>
    <Text style={styles.note}>{f.current?"Current":"Historical/proposed"} ·
     Effective {new Date(f.effectiveFromUtc).toLocaleDateString("en-IN")}</Text>
    {!own&&canVerify&&f.status==="PROPOSED"&&
     <HealthButton label="Independently approve fee version" variant="primary"
      disabled={busy||uncertain}
      icon={<IconCheckCircle size={15} color="#FFFFFF"/>}
      onPress={()=>Alert.alert(
       "Approve original clinician fee?",
       "Approved fee effective dates follow original CG14 source rules.",[
        {text:"Cancel",style:"cancel"},
        {text:"Approve",onPress:()=>void approveFee(selected,f)}
       ])}/>}
   </View>)}
   {canManage&&<View style={styles.subCard}>
    <Text style={styles.subTitle}>Propose fee (not yet approved)</Text>
    <View style={isTablet?styles.gridRow:styles.stack}>
     <View style={isTablet?styles.gridCol:undefined}>
      <NativeCustomDropdown
       label="Fee kind"
       options={[{value:"CONSULTATION",label:"Consultation"},{value:"FOLLOW_UP",label:"Follow-up"}]}
       value={kind}
       onChange={setKind}
       disabled={busy||uncertain}
      />
     </View>
     <View style={isTablet?styles.gridCol:undefined}>
      <NativeCustomDropdown
       label="Consultation mode"
       options={[{value:"IN_PERSON",label:"In-person"},{value:"VIDEO",label:"Video"}]}
       value={mode}
       onChange={setMode}
       disabled={busy||uncertain}
      />
     </View>
    </View>
    {input("Fee in rupees",rupees,setRupees,12)}
    <View style={isTablet?styles.gridRow:styles.stack}>
     <View style={isTablet?styles.gridCol:undefined}>{input("Effective from (ISO date-time)",from,setFrom,36)}</View>
     <View style={isTablet?styles.gridCol:undefined}>{input("Effective until (ISO date-time, optional)",until,setUntil,36)}</View>
    </View>
    <HealthButton label="Submit proposed fee for independent review" variant="primary"
     disabled={busy||uncertain||!rupees||!from}
     icon={<IconCheckCircle size={15} color="#FFFFFF"/>}
     onPress={()=>Alert.alert(
      "Propose this original clinic fee?",
      "The prior approved fee remains current until separate approval.",[
       {text:"Cancel",style:"cancel"},
       {text:"Propose",onPress:()=>void proposeFee(selected)}
      ])}/>
   </View>}
  </View>}
 </HealthSectionCard>;
}
const styles=StyleSheet.create({
 stack:{gap:10},
 gridRow:{flexDirection:"row",gap:10},
 gridCol:{flex:1,minWidth:0},
 actionRow:{flexDirection:"row",flexWrap:"wrap",gap:8},
 subCard:{backgroundColor:CG_HEALTH_COLORS.canvas,borderWidth:1,borderColor:CG_HEALTH_COLORS.border,
  borderRadius:12,padding:12,gap:10},
 feeSection:{gap:10,paddingTop:4},
 rowIconTitle:{flexDirection:"row",alignItems:"center",gap:7},
 rowBetween:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap"},
 subTitle:{fontSize:14,fontWeight:"700",color:CG_HEALTH_COLORS.text,fontFamily:CG_HEALTH_FONT,flexShrink:1},
 feeTitle:{fontSize:13.5,fontWeight:"700",color:CG_HEALTH_COLORS.text,fontFamily:CG_HEALTH_FONT,flexShrink:1},
 note:{fontSize:12,color:CG_HEALTH_COLORS.textMuted,lineHeight:18,fontFamily:CG_HEALTH_FONT},
 field:{gap:4}
});
