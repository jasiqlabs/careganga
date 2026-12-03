import {useEffect,useRef,useState} from "react";
import {Pressable,StyleSheet,Text,TextInput,View} from "react-native";
import * as DocumentPicker from "expo-document-picker";
import {File,UploadType} from "expo-file-system";
import * as Crypto from "expo-crypto";
import {IconCheckCircle,IconFolder,IconRefresh,IconShieldCheck,IconXCircle} from "../dashboard/dashboard-icons";
import {CG_HEALTH_COLORS,CG_HEALTH_FONT,HealthButton,HealthNotice,HealthSectionCard,HealthStatusBadge,cgHealthSharedStyles} from "./native-health-theme";
import {identityRequest} from "../identity-access/http-client";
type Photo={fileRef:string;fileVersion:number;rightsVersion:number|null;
 classification:string;sourceVersion:number;rights:string;altText:string|null;
 status:string};
type Started={uploadRef:string;uploadUrl?:string;
 uploadHeaders?:Record<string,string>};
type Verified={uploadRef:string;status:string;cleanVerified:boolean;
 fileRef:string|null;fileVersion:number|null};
type Props={token:string;centerRef:string;version:number;
 media:string[];onChange:(refs:string[])=>void;disabled:boolean;
 onExpired:()=>void};
type PhotoFile={uri:string;name:string;size:number;mime:string};
async function api<T>(token:string,path:string,method:"GET"|"POST"="GET",
 body?:object):Promise<T>{
 const response=await identityRequest(
  "/api/documents/health-center-content"+path,{
   method,cache:"no-store",headers:{Authorization:"Bearer "+token,
    ...(body?{"Content-Type":"application/json"}:{})},
   ...(body?{body:JSON.stringify(body)}:{})});
 if(!response.ok)throw Object.assign(new Error(
  response.status===401?"Sign in again.":
  response.status===403?"The original center or file rights are not authorized.":
  "Private center photo scanner or storage cannot be verified."
 ),{status:response.status});
 return response.json() as Promise<T>;
}
export function NativeCenterPhotoUploader({token,centerRef,version,media,
 onChange,disabled,onExpired}:Props){
 const [photos,setPhotos]=useState<Photo[]>([]);
 const [picked,setPicked]=useState<PhotoFile|null>(null);
 const [alt,setAlt]=useState(""),[holder,setHolder]=useState("");
 const [basis,setBasis]=useState<"OWNED_ORIGINAL"|"DOCUMENTED_CONSENT">(
  "OWNED_ORIGINAL");
 const [uploadRef,setUploadRef]=useState("");
 const [busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false);
 const [notice,setNotice]=useState("");
 const key=useRef("");
 const [refresh,setRefresh]=useState(0);
 useEffect(()=>{
  let live=true;setPhotos([]);
  void api<{files:Photo[]}>(token,"/centers/"+
   encodeURIComponent(centerRef)+"/files")
   .then(x=>{if(live)setPhotos(Array.isArray(x.files)?x.files:[])})
   .catch(e=>{if(live)setNotice(e instanceof Error?e.message:
    "Original photo evidence unavailable.")});
  return()=>{live=false};
 },[token,centerRef,refresh]);
 const button=(label:string,fn:()=>void,blocked=false)=>
  <Pressable accessibilityRole="button" disabled={disabled||blocked}
   accessibilityState={{disabled:disabled||blocked}}
   onPress={fn} style={[styles.button,disabled||blocked?styles.disabled:null]}>
   <Text style={styles.text}>{label}</Text>
  </Pressable>;
 function fail(e:unknown){
  if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
  setNotice(e instanceof Error?e.message:"Original private photo operation is uncertain.");
 }
 async function choose(){
  if(busy||uncertain)return;
  try{
   const choice=await DocumentPicker.getDocumentAsync({
    type:["image/jpeg","image/png"],multiple:false,copyToCacheDirectory:true});
   if(choice.canceled)return;
   const file=choice.assets?.[0];
   if(!file?.size||file.size<1||file.size>3145728||
    !file.mimeType||!["image/jpeg","image/png"].includes(file.mimeType)){
    setNotice("Choose a JPG or PNG smaller than 3 MB.");return;
   }
   setPicked({uri:file.uri,name:file.name,size:file.size,mime:file.mimeType});
   key.current="";setUploadRef("");setUncertain(false);setNotice("");
  }catch{setNotice("Private photo picker unavailable.")}
 }
 async function verify(ref:string){
  const found=await api<Verified>(token,"/intents/"+encodeURIComponent(ref));
  if(!found.cleanVerified||!found.fileRef)
   throw Error("The original private image has not passed malware scanning.");
  await api(token,"/files/"+encodeURIComponent(found.fileRef)+"/attest","POST",{
   rightsBasis:basis,rightsHolder:holder.trim(),altText:alt.trim()});
  if(!media.includes(found.fileRef)&&media.length<8)
   onChange([...media,found.fileRef]);
  setRefresh(v=>v+1);setUncertain(false);setPicked(null);
  setUploadRef("");key.current="";
  setNotice("Original private photo and documented publication rights verified.");
 }
 async function upload(){
  if(disabled||busy||uncertain||version<1||!picked)return;
  if(alt.trim().length<5||holder.trim().length<3){
   setNotice("Enter the photo description and real owner/permission holder.");return;
  }
  setBusy(true);setNotice("");
  try{
   const file=new File(picked.uri);
   const sha256=await file.digest("SHA-256");
   if(!/^[a-f0-9]{64}$/.test(sha256))
    throw Error("Photo checksum not available.");
   if(!key.current)key.current=Crypto.randomUUID();
   const started=await api<Started>(token,"/intents","POST",{
    centerRef,sourceVersion:version,requestKey:key.current,
    classification:"HEALTH_CENTER_PHOTO",mime:picked.mime,
    sizeBytes:picked.size,sha256});
   if(!started.uploadRef)throw Error("Original photo intent not confirmed.");
   setUploadRef(started.uploadRef);
   if(!started.uploadUrl||!started.uploadHeaders)
    throw Error("Private scanner or storage unavailable.");
   const url=new URL(started.uploadUrl);
   if(url.protocol!=="https:"||url.username||url.password||url.hash||
    started.uploadHeaders["Content-Type"]!==picked.mime)
    throw Error("Private upload signature cannot be trusted.");
   const job=file.createUploadTask(started.uploadUrl,{
    httpMethod:"PUT",uploadType:UploadType.BINARY_CONTENT,
    mimeType:picked.mime,headers:started.uploadHeaders,sessionType:"foreground"});
   let transferred;
   try{transferred=await job.uploadAsync()}finally{job.release()}
   if(transferred.status<200||transferred.status>=300)
    throw Error("Original private photo transfer unconfirmed.");
   const done=await api<Verified>(token,
    "/intents/"+encodeURIComponent(started.uploadRef)+"/confirm","POST");
   if(!done.cleanVerified)
    throw Error("Private photo scan incomplete; do not publish.");
   await verify(started.uploadRef);
  }catch(e){setUncertain(true);fail(e)}finally{setBusy(false)}
 }
 async function revoke(item:Photo,rightsOnly:boolean){
  if(busy)return;
  const v=rightsOnly?item.rightsVersion:item.fileVersion;
  if(!v||v<1)return;
  setBusy(true);setNotice("");
  try{
   await api(token,"/files/"+encodeURIComponent(item.fileRef)+
    (rightsOnly?"/revoke-rights":"/revoke"),"POST",{expectedVersion:v});
   if(media.includes(item.fileRef))onChange(media.filter(x=>x!==item.fileRef));
   setRefresh(x=>x+1);
   setNotice("Original image/consent revocation recorded.");
  }catch(e){setUncertain(true);fail(e)}finally{setBusy(false)}
 }
 return <View style={styles.panel}>
  <Text style={styles.heading}>Private center photos and publication rights</Text>
  <Text style={styles.note}>Only scanner-verified, rights-attested center
   photos may be included in an approved public presentation.</Text>
  {!!notice&&<Text accessibilityRole="alert" style={styles.note}>{notice}</Text>}
  {button(picked?"Selected: "+picked.name:"Choose JPG/PNG center photo",
   ()=>void choose(),busy||uncertain)}
  <Text style={cgHealthSharedStyles.fieldLabel}>Photo description</Text>
  <TextInput accessibilityLabel="Accessible photo description" style={cgHealthSharedStyles.input}
   placeholder="Photo description" placeholderTextColor={CG_HEALTH_COLORS.textLight}
   value={alt} onChangeText={setAlt}
   maxLength={180} editable={!disabled&&!busy}/>
  <Text style={cgHealthSharedStyles.fieldLabel}>Original owner or consent holder</Text>
  <TextInput accessibilityLabel="Original owner or consenting person"
   style={cgHealthSharedStyles.input} placeholder="Original owner or consent holder"
   placeholderTextColor={CG_HEALTH_COLORS.textLight}
   value={holder} onChangeText={setHolder} maxLength={120}
   editable={!disabled&&!busy}/>
  <View style={styles.basisRow}>
   <HealthButton label={(basis==="OWNED_ORIGINAL"?"✓ ":"")+"Center owns original photo"}
    variant={basis==="OWNED_ORIGINAL"?"primary":"outline"} disabled={busy}
    onPress={()=>setBasis("OWNED_ORIGINAL")}/>
   <HealthButton label={(basis==="DOCUMENTED_CONSENT"?"✓ ":"")+"Documented permission to publish"}
    variant={basis==="DOCUMENTED_CONSENT"?"primary":"outline"} disabled={busy}
    onPress={()=>setBasis("DOCUMENTED_CONSENT")}/>
  </View>
  <HealthButton label="Upload, scan and record publication rights" variant="primary"
   disabled={busy||uncertain||!picked||version<1}
   icon={<IconShieldCheck size={15} color="#FFFFFF"/>}
   onPress={()=>void upload()}/>
  {!!uploadRef&&<HealthButton label="Check same original upload and attest" variant="outline" disabled={busy}
   icon={<IconRefresh size={15} color={CG_HEALTH_COLORS.greenPrimary}/>}
   onPress={()=>{
    setBusy(true);void verify(uploadRef).catch(e=>{setUncertain(true);fail(e)})
     .finally(()=>setBusy(false));
   }}/>}
  <View style={styles.sectionHead}>
   <IconFolder size={15} color={CG_HEALTH_COLORS.greenPrimary}/>
   <Text style={styles.heading}>Original photos</Text>
  </View>
  {photos.map(item=><View key={item.fileRef} style={styles.photoCard}>
   <View style={styles.rowBetween}>
    <Text style={styles.photoTitle}>{item.altText??"Original facility photograph"}</Text>
    <HealthStatusBadge status={item.status==="VALIDATED"?"VERIFIED":"PENDING"}/>
   </View>
   <View style={styles.rowBetween}>
    <Text style={styles.note}>Publication rights:</Text>
    <HealthStatusBadge status={item.rights}/>
   </View>
   {item.status==="VALIDATED"&&item.rights==="CONFIRMED"&&
    <HealthButton label={(media.includes(item.fileRef)?"✓ ":"")+"Include in saved presentation"}
     variant={media.includes(item.fileRef)?"primary":"mint"}
     icon={<IconCheckCircle size={14} color={media.includes(item.fileRef)?"#FFFFFF":CG_HEALTH_COLORS.greenPrimary}/>}
     onPress={()=>onChange(media.includes(item.fileRef)?
      media.filter(x=>x!==item.fileRef):media.length<8?[...media,item.fileRef]:media)}/>}
   {item.rights==="CONFIRMED"&&!!item.rightsVersion&&
    <HealthButton label="Withdraw publication permission" variant="danger" disabled={busy}
     icon={<IconXCircle size={14} color={CG_HEALTH_COLORS.danger}/>}
     onPress={()=>void revoke(item,true)}/>}
   {item.status==="VALIDATED"&&
    <HealthButton label="Revoke private original file" variant="danger" disabled={busy}
     icon={<IconXCircle size={14} color={CG_HEALTH_COLORS.danger}/>}
     onPress={()=>void revoke(item,false)}/>}
  </View>)}
  {uncertain&&<HealthNotice error text="Outcome uncertain. Recheck the original upload and rights before creating another request."/>}
 </View>;
}
const styles=StyleSheet.create({
 panel:{backgroundColor:CG_HEALTH_COLORS.surface,borderWidth:1,borderColor:CG_HEALTH_COLORS.border,
  borderRadius:14,padding:14,gap:10,shadowColor:"#0B3D24",shadowOpacity:0.05,shadowRadius:8,elevation:2},
 photoCard:{backgroundColor:CG_HEALTH_COLORS.canvas,borderWidth:1,borderColor:CG_HEALTH_COLORS.border,
  borderRadius:12,padding:12,gap:8},
 basisRow:{gap:8},
 sectionHead:{flexDirection:"row",alignItems:"center",gap:7,marginTop:4},
 rowBetween:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap"},
 heading:{fontSize:15,fontWeight:"700",color:CG_HEALTH_COLORS.text,fontFamily:CG_HEALTH_FONT},
 photoTitle:{fontSize:13.5,fontWeight:"700",color:CG_HEALTH_COLORS.text,fontFamily:CG_HEALTH_FONT,flexShrink:1},
 note:{fontSize:12,lineHeight:18,color:CG_HEALTH_COLORS.textMuted,fontFamily:CG_HEALTH_FONT},
 text:{fontSize:13,fontWeight:"600",color:CG_HEALTH_COLORS.text,fontFamily:CG_HEALTH_FONT},
 input:{borderWidth:1,borderColor:CG_HEALTH_COLORS.border,borderRadius:10,
  backgroundColor:CG_HEALTH_COLORS.surface,color:CG_HEALTH_COLORS.text,minHeight:44,padding:10,fontFamily:CG_HEALTH_FONT},
 button:{borderWidth:1,borderColor:CG_HEALTH_COLORS.border,borderRadius:10,
  padding:10,minHeight:44,justifyContent:"center"},
 disabled:{opacity:.4},
 error:{color:CG_HEALTH_COLORS.danger,fontSize:13,fontFamily:CG_HEALTH_FONT}
});
