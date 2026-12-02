import {useCallback,useEffect,useRef,useState} from "react";
import {ActivityIndicator,BackHandler,KeyboardAvoidingView,Platform,Pressable,
 ScrollView,StyleSheet,Text,TextInput,View} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import * as Crypto from "expo-crypto";
import {careGangaTheme as t} from "../../../../../packages/design-tokens/src/index";
import {identityRequest} from "../identity-access/http-client";
import {IconCalendar,IconCheckCircle,IconClock,IconRefresh,IconShieldCheck} from "../dashboard/dashboard-icons";
import {
 CG_HEALTH_COLORS,CG_HEALTH_FONT,HealthButton,HealthHeroHeader,HealthKpiGrid,
 HealthLoadingSkeleton,HealthNotice,HealthSectionCard,HealthStatusBadge,
 cgHealthSharedStyles,useHealthResponsive
} from "../health-network/native-health-theme";

type Case={caseRef:string;reference:string;title:string;status:string;revision:number};
type Detail=Case&{doctorName?:string;startAt?:string;endAt?:string;reason?:string};
type Props={token:string;onExit:()=>void;onExpired:()=>void};
type ResultError=Error&{status?:number};
async function read<T>(token:string,path:string,method:"GET"|"POST"="GET",body?:object){
 let r:Response;
 try{
  r=await identityRequest("/api/health/doctor-leave-reviews"+path,{
   method,cache:"no-store",
   headers:{Authorization:"Bearer "+token,
    ...(body?{"Content-Type":"application/json"}:{})},
   ...(body?{body:JSON.stringify(body)}:{})
  });
 }catch{throw Object.assign(new Error("Network result is uncertain. Refresh the original case."),
  {status:503});}
 if(!r.ok){
  const data:unknown=await r.json().catch(()=>null);
  const message=data&&typeof data==="object"&&"message" in data&&
   typeof data.message==="string"&&data.message.length<=220?data.message:
   r.status===401?"Session expired. Please sign in again.":
   r.status===403?"Your current role cannot review doctor leave.":
   r.status===409?"The original doctor leave request changed. Refresh before deciding.":
   "The reviewer request could not be verified.";
  throw Object.assign(new Error(message),{status:r.status});
 }
 return await r.json() as T;
}
const pretty=(x:string)=>x.replaceAll("_"," ").toLowerCase()
 .replace(/\b\w/g,c=>c.toUpperCase());
const when=(x:string)=>new Date(x).toLocaleString("en-IN");
export function DoctorLeaveNativeReview({token,onExit,onExpired}:Props){
 const [cases,setCases]=useState<Case[]>([]),[selected,setSelected]=useState<Detail|null>(null);
 const [action,setAction]=useState<"APPROVE"|"RETURN"|"REJECT">("APPROVE");
 const [remarks,setRemarks]=useState(""),[password,setPassword]=useState("");
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [uncertain,setUncertain]=useState(false);
 const key=useRef(""),seq=useRef(0);
 const handle=useCallback((e:unknown)=>{
  if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
  setError(e instanceof Error?e.message:"The original protected case is unavailable.");
 },[onExpired]);
 const refresh=useCallback(async()=>{
  const n=++seq.current;
  try{
   const q=await read<{cases:Case[]}>(token,"");
   if(n!==seq.current)return;
   if(!Array.isArray(q.cases)||q.cases.length>50)
    throw Error("The original reviewer queue was not valid.");
   setCases(q.cases);setUncertain(false);setError("");
  }catch(e){if(n===seq.current)handle(e);}
  finally{if(n===seq.current)setLoading(false);}
 },[token,handle]);
 useEffect(()=>{void refresh();return()=>{seq.current++;};},[refresh]);
 useEffect(()=>{
  const b=BackHandler.addEventListener("hardwareBackPress",()=>{
   if(busy||uncertain)return true;
   if(selected)setSelected(null);else onExit();
   return true;
  });
  return()=>b.remove();
 },[busy,uncertain,selected,onExit]);
 async function open(ref:string){
  setError("");setNotice("");setPassword("");setRemarks("");
  const n=++seq.current;
  try{
   const d=await read<Detail>(token,"/"+encodeURIComponent(ref));
   if(n===seq.current){setSelected(d);key.current="";setUncertain(false);}
  }catch(e){if(n===seq.current)handle(e);}
 }
 async function decide(){
  if(!selected||busy||uncertain||password.length<8||
    !["SUBMITTED","IN_REVIEW"].includes(selected.status))return;
  if(!key.current)key.current=Crypto.randomUUID();
  setBusy(true);setError("");setNotice("");
  try{
   await read(token,"/"+encodeURIComponent(selected.caseRef)+"/decide","POST",{
    requestKey:key.current,expectedRevision:selected.revision,
    action,remarks,currentPassword:password
   });
   key.current="";setPassword("");await refresh();await open(selected.caseRef);
   setNotice("Independent reviewer decision recorded. Foundation application remains separate.");
  }catch(e){
   setPassword("");handle(e);
   if(!(e&&typeof e==="object"&&"status" in e&&
    typeof e.status==="number"&&e.status<500))setUncertain(true);
   else key.current="";
  }finally{setBusy(false);}
 }
 const {pad}=useHealthResponsive();
 return <SafeAreaView style={cgHealthSharedStyles.screen} edges={["left","right"]}>
  <KeyboardAvoidingView style={cgHealthSharedStyles.screen}
   behavior={Platform.OS==="ios"?"padding":undefined}>
   <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[cgHealthSharedStyles.content,{padding:pad,maxWidth:780,width:"100%",alignSelf:"center"}]}>
    <HealthHeroHeader
     eyebrow="Healthcare / Doctor Leave"
     title="Doctor Leave Reviews"
     subtitle="Original independent CG-03 doctor-leave decisions. This screen never creates a schedule or cancels an appointment."
     onBack={()=>{if(busy||uncertain)return;if(selected)setSelected(null);else onExit();}}
     rightAction={<HealthButton label="Refresh" variant="mint" disabled={busy}
      icon={<IconRefresh size={14} color={CG_HEALTH_COLORS.greenDark}/>}
      onPress={()=>void refresh()}/>}
    />
    <HealthKpiGrid items={[
     {label:"Leave Cases",value:cases.length,tone:"emerald",icon:<IconCalendar size={16} color="#16A34A"/>},
     {label:"Pending Decision",value:cases.filter(c=>["SUBMITTED","IN_REVIEW"].includes(c.status)).length,tone:"amber",icon:<IconClock size={16} color="#D97706"/>},
     {label:"Completed",value:cases.filter(c=>c.status==="OWNER_COMPLETED").length,tone:"blue",icon:<IconCheckCircle size={16} color="#2563EB"/>}
    ]}/>
    {loading&&<HealthLoadingSkeleton rows={3}/>}
    <HealthNotice text={error} error/>
    <HealthNotice text={notice}/>
    {uncertain&&<HealthSectionCard title="Outcome uncertain" icon={<IconShieldCheck size={16} color="#FFFFFF"/>}>
     <Text style={styles.error}>This decision may already have been recorded. Check the original case before another action.</Text>
     <HealthButton label="Refresh original cases" variant="outline" disabled={busy} onPress={()=>void refresh()}/>
    </HealthSectionCard>}
    {!selected&&<HealthSectionCard title={`Leave Queue (${cases.length})`} icon={<IconCalendar size={16} color="#FFFFFF"/>}>
     {!loading&&cases.length===0&&<Text style={cgHealthSharedStyles.itemMeta}>No permitted doctor leave requests are available.</Text>}
     {cases.map(c=><Pressable key={c.caseRef} accessibilityRole="button"
       style={cgHealthSharedStyles.itemCard} disabled={busy||uncertain}
       onPress={()=>void open(c.caseRef)}>
      <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"}}>
       <Text style={cgHealthSharedStyles.itemTitle}>{c.reference}</Text>
       <HealthStatusBadge status={c.status}/>
      </View>
      <Text style={styles.label}>{c.title}</Text>
     </Pressable>)}
    </HealthSectionCard>}
    {selected&&<HealthSectionCard title={selected.reference}
     rightSlot={<HealthStatusBadge status={selected.status}/>}>
     <Text style={styles.label}>{selected.title}</Text>
     {selected.startAt&&selected.endAt&&<>
      <Text style={styles.label}>Doctor: {selected.doctorName}</Text>
      <Text style={styles.label}>From {when(selected.startAt)} to {when(selected.endAt)}</Text>
      <Text style={cgHealthSharedStyles.itemMeta}>Protected leave reason: {selected.reason}</Text>
     </>}
     {["SUBMITTED","IN_REVIEW"].includes(selected.status)&&<>
      <Text style={cgHealthSharedStyles.fieldLabel}>Independent decision</Text>
      <View style={cgHealthSharedStyles.rowWrap}>
       {(["APPROVE","RETURN","REJECT"] as const).map(a=>
        <Pressable key={a} accessibilityRole="button"
         accessibilityState={{selected:action===a}}
         style={[cgHealthSharedStyles.pillTab,action===a&&cgHealthSharedStyles.pillTabActive]}
         disabled={busy||uncertain} onPress={()=>{setAction(a);key.current="";}}>
         <Text style={[cgHealthSharedStyles.pillTabText,action===a&&cgHealthSharedStyles.pillTabTextActive]}>{pretty(a)}</Text>
        </Pressable>)}
      </View>
      <View style={cgHealthSharedStyles.fieldWrap}>
       <Text style={cgHealthSharedStyles.fieldLabel}>Reviewer remarks (optional)</Text>
       <TextInput style={[cgHealthSharedStyles.input,{minHeight:64,textAlignVertical:"top"}]} value={remarks} multiline maxLength={500}
        onChangeText={v=>{setRemarks(v);key.current="";}}
        accessibilityLabel="Doctor leave reviewer remarks"/>
      </View>
      <View style={cgHealthSharedStyles.fieldWrap}>
       <Text style={cgHealthSharedStyles.fieldLabel}>Current Foundation password</Text>
       <TextInput style={cgHealthSharedStyles.input} value={password} secureTextEntry
        autoCapitalize="none" accessibilityLabel="Current Foundation password"
        onChangeText={v=>{setPassword(v);key.current="";}}/>
      </View>
      <HealthButton label="Record independent review decision" variant="primary"
       disabled={busy||uncertain||password.length<8} onPress={()=>void decide()}/>
     </>}
    </HealthSectionCard>}
   </ScrollView>
  </KeyboardAvoidingView>
 </SafeAreaView>;
}
const styles=StyleSheet.create({
 label:{fontFamily:CG_HEALTH_FONT,fontSize:13.5,lineHeight:19,color:t.text},
 error:{fontFamily:CG_HEALTH_FONT,fontSize:13,color:t.error,fontWeight:"600"}
});
