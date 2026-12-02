import {useCallback,useEffect,useRef,useState} from "react";
import {ActivityIndicator,Alert,StyleSheet,Text,TextInput,View}
 from "react-native";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {NativeCenterPhotoUploader} from "./native-center-photo-uploader";
import {IconCheckCircle,IconFileText,IconPlusCircle,IconRefresh,IconXCircle} from "../dashboard/dashboard-icons";
import {CG_HEALTH_COLORS,CG_HEALTH_FONT,HealthButton,HealthNotice,HealthSectionCard,HealthStatusBadge,cgHealthSharedStyles} from "./native-health-theme";
type Content={description:string;services:string[];facilities:string[];
 hoursNote:string;publicEmail:string;
 faqs:{question:string;answer:string}[];media:string[]};
type Snapshot={centerRef:string;version:number;state:string;content:Content;
 reviewCaseRef:string|null;reviewStatus:string|null;
 approvedPresentationPublished:boolean;publicSlug:string|null};
type Props={token:string;centerRef:string;onExpired:()=>void;canManage:boolean};
const clean=(v:string,max:number)=>v.split("\n").map(x=>x.trim())
 .filter(Boolean).slice(0,max);
const empty:Content={description:"",services:[],facilities:[],hoursNote:"",
 publicEmail:"",faqs:[],media:[]};
async function api<T>(token:string,path:string,method:"GET"|"POST"|"PATCH"="GET",
 body?:object){
 const response=await identityRequest("/api/v1/health-network/my-centers/"+path,{
  method,cache:"no-store",headers:{Authorization:"Bearer "+token,
   ...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{})});
 if(!response.ok)throw Object.assign(new Error(
  response.status===401?"Sign in again.":
  response.status===403?"Your current center cannot edit or submit this presentation.":
  response.status===409?"The original presentation changed. Refresh it before retry.":
  "The center presentation outcome cannot be verified."
 ),{status:response.status});
 return response.json() as Promise<T>;
}
export function NativeCenterContentEditor({token,centerRef,onExpired,
 canManage}:Props){
 const [snapshot,setSnapshot]=useState<Snapshot|null>(null);
 const [content,setContent]=useState<Content>(empty);
 const [services,setServices]=useState(""),[facilities,setFacilities]=useState("");
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [uncertain,setUncertain]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const requestKey=useRef(""),submitKey=useRef(""),seq=useRef(0);
 const fail=useCallback((e:unknown)=>{
  if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
  if(!(e&&typeof e==="object"&&"status" in e&&
   typeof e.status==="number"&&e.status<500))setUncertain(true);
  setError(e instanceof Error?e.message:"Original center content unavailable.");
 },[onExpired]);
 const load=useCallback(async()=>{
  const n=++seq.current;
  const result=await api<Snapshot>(token,encodeURIComponent(centerRef)+"/content");
  if(n===seq.current){
   if(!result?.content||!Array.isArray(result.content.faqs))
    throw Error("The original center presentation is incomplete.");
   setSnapshot(result);setContent(result.content);
   setServices(result.content.services.join("\n"));
   setFacilities(result.content.facilities.join("\n"));
   setUncertain(false);
   requestKey.current="";submitKey.current="";
  }
 },[token,centerRef]);
 useEffect(()=>{
  let live=true;setLoading(true);
  void load().catch(e=>{if(live)fail(e)})
   .finally(()=>{if(live)setLoading(false)});
  return()=>{live=false;seq.current++};
 },[load,fail]);
 const field=(label:string,v:string,onChange:(x:string)=>void,max=250,
  multiline=false)=><View style={styles.field}>
   <Text style={cgHealthSharedStyles.fieldLabel}>{label}</Text>
   <TextInput accessibilityLabel={label}
    style={[cgHealthSharedStyles.input,multiline&&styles.multilineInput]} value={v}
    maxLength={max} multiline={multiline} onChangeText={onChange}
    placeholderTextColor={CG_HEALTH_COLORS.textLight}
    editable={canManage&&!busy&&!uncertain}/>
  </View>;
 const change=(update:Partial<Content>)=>{
  requestKey.current="";submitKey.current="";
  setContent(x=>({...x,...update}));
 };
 const updated={...content,services:clean(services,24),facilities:clean(facilities,24)};
 const dirty=snapshot&&JSON.stringify(updated)!==JSON.stringify(snapshot.content);
 async function save(){
  if(!snapshot||!canManage||snapshot.state==="SUBMITTED"||busy||uncertain)return;
  if(!requestKey.current)requestKey.current=Crypto.randomUUID();
  setBusy(true);setError("");setNotice("");
  try{
   const reply=await api<{version:number;message:string}>(token,
    encodeURIComponent(centerRef)+"/content","PATCH",{
     requestKey:requestKey.current,expectedVersion:snapshot.version,content:updated
    });
   await load();setNotice(reply.message||"Original center presentation saved.");
  }catch(e){fail(e)}finally{setBusy(false)}
 }
 async function submit(){
  if(!snapshot||dirty||busy||uncertain||!canManage||
   !["DRAFT","RETURNED"].includes(snapshot.state))return;
  if(!submitKey.current)submitKey.current=Crypto.randomUUID();
  setBusy(true);setError("");setNotice("");
  try{
   await api(token,encodeURIComponent(centerRef)+"/content/submit","POST",{
    requestKey:submitKey.current,expectedVersion:snapshot.version
   });
   await load();setNotice("Saved original presentation submitted to independent Foundation review.");
  }catch(e){fail(e)}finally{setBusy(false)}
 }
 async function reopen(){
  if(!snapshot?.reviewCaseRef||busy||uncertain)return;
  setBusy(true);setError("");setNotice("");
  try{
   await api(token,encodeURIComponent(centerRef)+"/content/reviews/"+
    encodeURIComponent(snapshot.reviewCaseRef)+"/reopen","POST");
   await load();setNotice("Returned original presentation draft reopened.");
  }catch(e){fail(e)}finally{setBusy(false)}
 }
 const faq=(i:number,field:"question"|"answer",v:string)=>{
  change({faqs:content.faqs.map((x,j)=>i===j?{...x,[field]:v}:x)});
 };
 return <HealthSectionCard
  title="Center public presentation"
  icon={<IconFileText size={16} color="#FFFFFF"/>}
  rightSlot={<HealthButton label="Refresh" variant="outline" disabled={busy}
   icon={<IconRefresh size={14} color={CG_HEALTH_COLORS.greenPrimary}/>}
   onPress={()=>{setLoading(true);void load().catch(fail).finally(()=>setLoading(false));}}/>}
 >
  <Text style={styles.note}>Authorized center staff edit a draft, not the public listing. Foundation reviewers separately approve the published presentation.</Text>
  {loading&&<ActivityIndicator color={CG_HEALTH_COLORS.greenPrimary} accessibilityLabel="Checking original center content"/>}
  {!!error&&<HealthNotice error text={error}/>}
  {!!notice&&<HealthNotice text={notice}/>}
  {uncertain&&<HealthNotice error text="Last change may already exist. Check the same original center before making another change."/>}
  {!!snapshot&&<View style={styles.statusRow}>
   <HealthStatusBadge status={snapshot.state}/>
   <HealthStatusBadge status={snapshot.reviewStatus??"NOT_SUBMITTED"}/>
   <HealthStatusBadge status={snapshot.approvedPresentationPublished?"PUBLISHED":"NOT_PUBLIC"}/>
  </View>}
  {!!snapshot&&snapshot.state!=="SUBMITTED"&&<View style={styles.stack}>
   {field("Center introduction",content.description,
    x=>change({description:x}),4000,true)}
   {field("Declared public services (one per line)",services,x=>{
    setServices(x);requestKey.current="";submitKey.current="";
   },1900,true)}
   {field("Facility features (one per line)",facilities,x=>{
    setFacilities(x);requestKey.current="";submitKey.current="";
   },1900,true)}
   {field("Operating hours explanation",content.hoursNote,
    x=>change({hoursNote:x}),600,true)}
   {field("Public center email",content.publicEmail,
    x=>change({publicEmail:x}),180)}
   <Text style={styles.subHeading}>Frequently asked questions</Text>
   {content.faqs.map((item,i)=><View key={i} style={styles.faqCard}>
    <View style={styles.faqHead}>
     <Text style={styles.faqTitle}>FAQ #{i+1}</Text>
     <HealthButton label="Remove question" variant="danger" disabled={busy||!canManage}
      icon={<IconXCircle size={14} color={CG_HEALTH_COLORS.danger}/>}
      onPress={()=>change({faqs:content.faqs.filter((_,j)=>i!==j)})}/>
    </View>
    {field("Question "+(i+1),item.question,v=>faq(i,"question",v),320)}
    {field("Answer "+(i+1),item.answer,v=>faq(i,"answer",v),1200,true)}
   </View>)}
   {content.faqs.length<12&&<HealthButton label="Add question" variant="outline"
    disabled={busy||!canManage}
    icon={<IconPlusCircle size={15} color={CG_HEALTH_COLORS.greenPrimary}/>}
    onPress={()=>change({faqs:[...content.faqs,{question:"",answer:""}]})}/>}
   <NativeCenterPhotoUploader token={token} centerRef={centerRef}
    version={snapshot.version} media={content.media} disabled={!canManage||busy}
    onChange={media=>change({media})} onExpired={onExpired}/>
   {canManage&&<HealthButton label="Save original unpublished center presentation" variant="primary"
    disabled={busy||uncertain||!dirty}
    icon={<IconCheckCircle size={15} color="#FFFFFF"/>}
    onPress={()=>Alert.alert("Save pending center content?","No unapproved text or photo becomes public.",[
     {text:"Cancel",style:"cancel"},
     {text:"Save",onPress:()=>void save()}
    ])}/>}
   {canManage&&["DRAFT","RETURNED"].includes(snapshot.state)&&
    <HealthButton label="Submit saved center content for independent approval" variant="mint"
     disabled={busy||uncertain||!!dirty}
     icon={<IconCheckCircle size={15} color={CG_HEALTH_COLORS.greenPrimary}/>}
     onPress={()=>Alert.alert("Submit for Foundation approval?",
      "Public release stays unavailable until independent approval.",[
       {text:"Cancel",style:"cancel"},
       {text:"Submit",onPress:()=>void submit()}
      ])}/>}
  </View>}
  {!!snapshot?.reviewCaseRef&&snapshot.state==="RETURNED"&&canManage&&
   <HealthButton label="Reopen returned original review" variant="outline"
    disabled={busy||uncertain}
    onPress={()=>void reopen()}/>}
 </HealthSectionCard>;
}
const styles=StyleSheet.create({
 stack:{gap:12},
 statusRow:{flexDirection:"row",flexWrap:"wrap",gap:8},
 subHeading:{fontSize:14.5,fontWeight:"700",color:CG_HEALTH_COLORS.text,fontFamily:CG_HEALTH_FONT,marginTop:4},
 note:{fontSize:12.5,color:CG_HEALTH_COLORS.textMuted,lineHeight:18,fontFamily:CG_HEALTH_FONT},
 multilineInput:{minHeight:92,textAlignVertical:"top"},
 faqCard:{backgroundColor:CG_HEALTH_COLORS.canvas,borderWidth:1,borderColor:CG_HEALTH_COLORS.border,
  borderRadius:12,padding:12,gap:10},
 faqHead:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8},
 faqTitle:{fontSize:13.5,fontWeight:"700",color:CG_HEALTH_COLORS.text,fontFamily:CG_HEALTH_FONT},
 field:{gap:5}
});
