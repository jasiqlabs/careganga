import {useEffect,useState} from "react";
import {Alert,BackHandler,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import {careGangaTheme as t} from "../../../../../packages/design-tokens/src/index";
import {identityRequest} from "../identity-access/http-client";
import {IconCheckCircle,IconClock,IconFileText,IconRefresh} from "../dashboard/dashboard-icons";
import {
 CG_HEALTH_COLORS,CG_HEALTH_FONT,HealthButton,HealthHeroHeader,HealthKpiGrid,
 HealthLoadingSkeleton,HealthNotice,HealthSectionCard,HealthStatusBadge,
 cgHealthSharedStyles,useHealthResponsive
} from "./native-health-theme";

type Item={applicationRef:string;reference:string;type:string;name:string;
 contactName:string;phone:string;email:string|null;registrationNumber:string|null;
 address:string;district:string;state:string;pinCode:string;status:string;
 revision:number;receivedAt:string;reviewNote:string|null};
type Option={id:string;label:string};
type Page={applications:Item[];nextOffset:number|null};
async function api<T>(token:string,path:string,method:"GET"|"POST"="GET",body?:object){
 const response=await identityRequest("/api/v1/health-network/"+path,{method,
  cache:"no-store",headers:{Authorization:"Bearer "+token,
   ...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{})});
 if(!response.ok){
  const body:unknown=await response.json().catch(()=>null);
  const safe=new Set(["PARTNER_FIELD_INVALID","PARTNER_VERSION_INVALID",
   "PARTNER_VERSION_CHANGED","PARTNER_REVIEW_CLOSED","PARTNER_SOURCE_MISMATCH",
   "PARTNER_APPLICATION_UNAVAILABLE"]);
  const rec=body&&typeof body==="object"?body as Record<string,unknown>:null;
  const message=rec&&typeof rec.code==="string"&&safe.has(rec.code)&&
   typeof rec.message==="string"&&rec.message.length<=220&&
   !/[<>\r\n]/.test(rec.message)?rec.message:
   response.status===401?"Your session expired. Sign in again.":
   response.status===403?"You cannot review these healthcare applications.":
   response.status===409?"This application changed. Refresh before retrying.":
   response.status===404?"This application could not be found. Refresh the list.":
   response.status===429?"Too many attempts. Try again later.":
   response.status===400?"Check the application fields and review note.":
   "The result could not be confirmed. Refresh the original application.";
  throw Object.assign(new Error(message),{status:response.status});
 }
 const payload:unknown=await response.json();
 if(!payload||typeof payload!=="object"||Array.isArray(payload))
  throw Error("The application response is unavailable. Refresh the list.");
 return payload as T;
}
const nice=(x:string)=>x.toLowerCase().replaceAll("_"," ").replace(/\b\w/g,c=>c.toUpperCase());
export function NativePartnerApplicationInbox({token,canManage,onExit,onExpired}:{
 token:string;canManage:boolean;onExit:()=>void;onExpired:()=>void;
}){
 const [items,setItems]=useState<Item[]>([]),[next,setNext]=useState<number|null>(0);
 const [filter,setFilter]=useState("ALL"),[selected,setSelected]=useState<Item|null>(null);
 const [reason,setReason]=useState(""),[source,setSource]=useState("");
 const [options,setOptions]=useState<Option[]>([]);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const [notice,setNotice]=useState("");
 useEffect(()=>{
  const subscription=BackHandler.addEventListener("hardwareBackPress",()=>{
   if(selected)setSelected(null);
   else onExit();
   return true;
  });
  return ()=>subscription.remove();
 },[selected,onExit]);
 function failure(e:unknown){
  if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
  setError(e instanceof Error?e.message:"Original application could not be verified.");
 }
 async function load(status=filter,offset=0){
  setBusy(true);setError("");
  try{
   const r=await api<Page>(token,"partner-applications?status="+status+"&offset="+offset);
   if(!r||!Array.isArray(r.applications))throw Error("Original records unavailable.");
   setItems(v=>offset===0?r.applications:[...v,...r.applications]);
   setNext(r.nextOffset);
   if(offset===0){setSelected(null);setSource("");setOptions([]);}
  }catch(e){failure(e)}finally{setBusy(false);}
 }
 useEffect(()=>{void load("ALL",0);},[token]);
 async function open(app:Item){
  setSelected(app);setError("");setReason("");setSource("");setOptions([]);
  if(!canManage||["LINKED","DECLINED"].includes(app.status))return;
  try{
   if(app.type==="DOCTOR"){
    const r=await api<{doctors:{doctorRef:string;name:string;status:string}[]}>(
     token,"doctors?q="+encodeURIComponent(app.name));
    setOptions(r.doctors.filter(d=>d.name.toLowerCase()===app.name.toLowerCase())
     .map(d=>({id:d.doctorRef,label:d.name+" · "+nice(d.status)})));
   }else{
    const r=await api<{providers:{providerRef:string;name:string;code:string;
     type:string;status:string}[]}>(token,"providers?offset=0&q="+encodeURIComponent(app.name));
    setOptions(r.providers.filter(p=>p.name.toLowerCase()===app.name.toLowerCase()&&
     (app.type==="SURGERY_CENTER"?["HOSPITAL","CLINIC"].includes(p.type):
      p.type===app.type))
     .map(p=>({id:p.providerRef,label:p.name+" · "+p.code+" · "+nice(p.status)})));
   }
  }catch(e){failure(e)}
 }
 async function decide(status:"IN_REVIEW"|"RETURNED"|"DECLINED"){
  if(!selected||busy||!canManage||reason.trim().length<5)return;
  setBusy(true);setError("");setNotice("");
  try{
   await api(token,"partner-applications/"+encodeURIComponent(selected.applicationRef)+
    "/review","POST",{expectedVersion:selected.revision,status,reviewNote:reason.trim()});
   setNotice("Original review updated. No healthcare partner was verified.");
   setBusy(false);await load(filter,0);
  }catch(e){failure(e)}finally{setBusy(false)}
 }
 async function linkOriginal(){
  if(!selected||busy||!canManage||!source)return;
  setBusy(true);setError("");setNotice("");
  try{
   await api(token,"partner-applications/"+encodeURIComponent(selected.applicationRef)+
    "/link-original","POST",{expectedVersion:selected.revision,
     ...(selected.type==="DOCTOR"?{doctorRef:source}:{providerRef:source})});
   setNotice("Linked original CG14 record. Independent approval still required.");
   setBusy(false);await load(filter,0);
  }catch(e){failure(e)}finally{setBusy(false)}
 }
 const {pad}=useHealthResponsive();
 return <SafeAreaView style={cgHealthSharedStyles.screen}>
  <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[cgHealthSharedStyles.content,{padding:pad}]}>
   <HealthHeroHeader
    eyebrow="Healthcare / Partner intake"
    title="Partner applications"
    subtitle="Public healthcare partner intake. An application is not a license, verified provider or approved discount."
    onBack={onExit}
    rightAction={<HealthButton label="Refresh" variant="mint" disabled={busy}
     icon={<IconRefresh size={14} color={CG_HEALTH_COLORS.greenDark}/>}
     onPress={()=>void load(filter,0)}/>}
   />
   <HealthKpiGrid items={[
    {label:"Loaded",value:items.length,tone:"emerald",icon:<IconFileText size={16} color="#16A34A"/>},
    {label:"Pending / Review",value:items.filter(a=>["PENDING","IN_REVIEW"].includes(a.status)).length,tone:"amber",icon:<IconClock size={16} color="#D97706"/>},
    {label:"Linked",value:items.filter(a=>a.status==="LINKED").length,tone:"blue",icon:<IconCheckCircle size={16} color="#2563EB"/>}
   ]}/>
   <HealthNotice text={error} error/>
   <HealthNotice text={notice}/>
   <HealthSectionCard title="Filter by status">
    <View style={cgHealthSharedStyles.rowWrap}>{["ALL","PENDING","IN_REVIEW","RETURNED","DECLINED","LINKED"]
      .map(v=><Pressable key={v} accessibilityRole="button" disabled={busy}
       onPress={()=>{setFilter(v);void load(v,0);}}
       style={[cgHealthSharedStyles.pillTab,filter===v&&cgHealthSharedStyles.pillTabActive]}>
       <Text style={[cgHealthSharedStyles.pillTabText,filter===v&&cgHealthSharedStyles.pillTabTextActive]}>{nice(v)}</Text>
      </Pressable>)}</View>
   </HealthSectionCard>
   <HealthSectionCard title={`Applications (${items.length})`} icon={<IconFileText size={16} color="#FFFFFF"/>}>
    {busy&&<HealthLoadingSkeleton rows={3}/>}
    {!busy&&items.map(app=><View key={app.applicationRef} style={[cgHealthSharedStyles.itemCard,selected?.applicationRef===app.applicationRef&&cgHealthSharedStyles.itemCardSelected]}>
     <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"}}>
      <Text style={cgHealthSharedStyles.itemTitle}>{app.name}</Text>
      <HealthStatusBadge status={app.status}/>
     </View>
     <Text style={cgHealthSharedStyles.itemMeta}>{app.reference} · {nice(app.type)}</Text>
     <HealthButton label="Review application" variant="mint" disabled={busy} onPress={()=>void open(app)}/>
    </View>)}
    {items.length===0&&!busy&&<Text style={cgHealthSharedStyles.itemMeta}>No current applications match these filters.</Text>}
    {next!==null&&<HealthButton label="More applications" variant="outline" disabled={busy} onPress={()=>void load(filter,next)}/>}
   </HealthSectionCard>
   {selected&&<HealthSectionCard title={selected.reference}
    rightSlot={<HealthStatusBadge status={selected.status}/>}>
    <Text style={cgHealthSharedStyles.itemMeta}>{nice(selected.type)} · {nice(selected.status)}</Text>
    <Text style={styles.detailLine}>Contact: {selected.contactName}, {selected.phone}</Text>
    {!!selected.email&&<Text style={styles.detailLine}>Email: {selected.email}</Text>}
    <Text style={styles.detailLine}>Registration: {selected.registrationNumber??"Pending evidence review"}</Text>
    <Text style={styles.detailLine}>Location: {selected.address}, {selected.district}, {selected.state} {selected.pinCode}</Text>
    {!!selected.reviewNote&&<Text style={styles.detailLine}>Review note: {selected.reviewNote}</Text>}
    {canManage&&!["LINKED","DECLINED"].includes(selected.status)&&<>
     <View style={cgHealthSharedStyles.fieldWrap}>
      <Text style={cgHealthSharedStyles.fieldLabel}>Review note (at least five characters)</Text>
      <TextInput accessibilityLabel="Application review note" value={reason}
       editable={!busy} multiline maxLength={500} onChangeText={setReason}
       placeholder="Enter review remarks..."
       style={[cgHealthSharedStyles.input,{minHeight:64,textAlignVertical:"top"}]}/>
     </View>
     <View style={cgHealthSharedStyles.rowWrap}>
      <HealthButton label="Mark under review" variant="primary" disabled={busy||reason.trim().length<5}
       onPress={()=>void decide("IN_REVIEW")}/>
      <HealthButton label="Request corrections" variant="outline" disabled={busy||reason.trim().length<5}
       onPress={()=>void decide("RETURNED")}/>
      <HealthButton label="Decline application" variant="danger" disabled={busy||reason.trim().length<5}
       onPress={()=>Alert.alert("Decline application?",
        "A declined application is closed. This is not a change to existing approved providers.",
        [{text:"Cancel",style:"cancel"},{text:"Decline",style:"destructive",
         onPress:()=>void decide("DECLINED")}])}/>
     </View>
     <Text style={cgHealthSharedStyles.itemMeta}>Create the matching original pending provider or professional and obtain verified license proof before linking. Linking does not approve or publish a partner.</Text>
     <Text style={cgHealthSharedStyles.fieldLabel}>Matching original source</Text>
     <View style={cgHealthSharedStyles.rowWrap}>{options.map(o=>
      <Pressable accessibilityRole="radio" key={o.id}
       accessibilityState={{checked:source===o.id}} disabled={busy}
       style={[cgHealthSharedStyles.pillTab,source===o.id&&cgHealthSharedStyles.pillTabActive]}
       onPress={()=>setSource(o.id)}>
       <Text style={[cgHealthSharedStyles.pillTabText,source===o.id&&cgHealthSharedStyles.pillTabTextActive]}>{o.label}</Text>
      </Pressable>)}</View>
     <HealthButton label="Link original record" variant="primary" disabled={busy||!source} onPress={()=>void linkOriginal()}/>
    </>}
    <HealthButton label="Close details" variant="outline" disabled={busy} onPress={()=>setSelected(null)}/>
   </HealthSectionCard>}
  </ScrollView>
 </SafeAreaView>;
}
const styles=StyleSheet.create({
 detailLine:{fontFamily:CG_HEALTH_FONT,fontSize:13,color:t.text,lineHeight:19}
});
