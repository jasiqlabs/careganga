import {useCallback,useEffect,useState} from "react";
import {Alert,Text,TextInput,View} from "react-native";
import {identityRequest} from "../identity-access/http-client";
import {IconCheckCircle,IconRefresh} from "../dashboard/dashboard-icons";
import {
 CG_HEALTH_COLORS,HealthButton,HealthLoadingSkeleton,HealthNotice,
 HealthSectionCard,HealthStatusBadge,cgHealthSharedStyles
} from "./native-health-theme";
import {NativePartnerPublicOffers} from "./native-partner-public-offers";
type Entry={caseRef:string;reference:string;centerRef:string;centerName:string;
 status:string;readyToPublish:boolean;isCurrentPublished:boolean;
 publicationGeneration:number|null;approvedRevisionRef:string|null};
type Props={token:string;onExpired:()=>void};
async function req<T>(token:string,path:string,body?:object):Promise<T>{
 const response=await identityRequest("/api/v1/health-network/my-centers/"+path,{
  method:body?"POST":"GET",cache:"no-store",
  headers:{Authorization:"Bearer "+token,
   ...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{})});
 if(!response.ok)throw Object.assign(new Error(
  response.status===401?"Sign in again.":
  response.status===403?"Only authorized Foundation publishers can do this.":
  "The original approved center publication could not be verified."
 ),{status:response.status});
 return response.json() as Promise<T>;
}
export function NativeCenterContentPublisher({token,onExpired}:Props){
 const [records,setRecords]=useState<Entry[]>([]);
 const [password,setPassword]=useState("");
 const [busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const [loading,setLoading]=useState(true);
 const fail=(e:unknown)=>{
  if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
  setError(e instanceof Error?e.message:"Approved publication status unavailable.");
 };
 const refresh=useCallback(async()=>{
  const data=await req<{cases:Entry[]}>(token,"content/publishing");
  if(!data||!Array.isArray(data.cases))throw Error("Original publisher queue unavailable.");
  setRecords(data.cases);setUncertain(false);
 },[token]);
 useEffect(()=>{
  let live=true;setLoading(true);
  void refresh().catch(e=>{if(live)fail(e)})
   .finally(()=>{if(live)setLoading(false)});
  return()=>{live=false};
 },[refresh]);
 async function change(item:Entry,action:"publish"|"withdraw"){
  if(busy||uncertain||password.length<8)return;
  if(action==="publish"&&!item.readyToPublish)return;
  if(action==="withdraw"&&(!item.isCurrentPublished||
   item.publicationGeneration===null||!item.approvedRevisionRef))return;
  setBusy(true);setError("");setNotice("");
  const path=action==="publish"?
   "content/reviews/"+encodeURIComponent(item.caseRef)+"/apply":
   encodeURIComponent(item.centerRef)+"/content/withdraw";
  try{
   await req(token,path,action==="publish"?{currentPassword:password}:{
    currentPassword:password,expectedGeneration:item.publicationGeneration,
    approvedRevisionRef:item.approvedRevisionRef});
   setPassword("");await refresh();
   setNotice(action==="publish"?
    "Independently approved center presentation published.":
    "Original public presentation withdrawn.");
  }catch(e){setUncertain(true);fail(e)}finally{setBusy(false)}
 }
 return <View style={{gap:12}}>
  <HealthSectionCard title="Approved center content publication"
   icon={<IconCheckCircle size={16} color="#FFFFFF"/>}
   rightSlot={<HealthButton label="Refresh" variant="mint" disabled={busy}
    icon={<IconRefresh size={13} color={CG_HEALTH_COLORS.greenDark}/>}
    onPress={()=>{setLoading(true);void refresh().catch(fail).finally(()=>setLoading(false));}}/>}>
   <Text style={cgHealthSharedStyles.itemMeta}>Only original reviewed revisions may be published; the center author cannot grant their own approval.</Text>
   <HealthNotice text={error} error/>
   <HealthNotice text={notice}/>
   {uncertain&&<HealthNotice text="Publication outcome uncertain. Refresh current original entries before trying another action." error/>}
   {loading&&<HealthLoadingSkeleton rows={2}/>}
   <View style={cgHealthSharedStyles.fieldWrap}>
    <Text style={cgHealthSharedStyles.fieldLabel}>Current Foundation publisher password</Text>
    <TextInput style={cgHealthSharedStyles.input} accessibilityLabel="Current Foundation publisher password"
     secureTextEntry placeholder="Enter current password" value={password}
     onChangeText={setPassword} editable={!busy&&!uncertain}/>
   </View>
   {records.map(item=><View key={item.caseRef} style={cgHealthSharedStyles.itemCard}>
    <View style={{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"}}>
     <Text style={cgHealthSharedStyles.itemTitle}>{item.centerName}</Text>
     <HealthStatusBadge status={item.isCurrentPublished?"PUBLISHED":item.status}/>
    </View>
    <Text style={cgHealthSharedStyles.itemMeta}>Review {item.status} · {item.isCurrentPublished?"Current public":"Not published"}</Text>
    <View style={cgHealthSharedStyles.rowWrap}>
     {item.readyToPublish&&<HealthButton label="Publish approved revision" variant="primary"
      disabled={busy||uncertain||password.length<8}
      onPress={()=>Alert.alert("Publish approved center content?",
       "Only the currently approved original presentation becomes public.",[
        {text:"Cancel",style:"cancel"},
        {text:"Publish",onPress:()=>void change(item,"publish")}
       ])}/>}
     {item.isCurrentPublished&&<HealthButton label="Withdraw presentation" variant="danger"
      disabled={busy||uncertain||password.length<8}
      onPress={()=>Alert.alert("Withdraw current public presentation?",
       "The approved source history remains intact.",[
        {text:"Cancel",style:"cancel"},
        {text:"Withdraw",style:"destructive",
         onPress:()=>void change(item,"withdraw")}
       ])}/>}
    </View>
   </View>)}
  </HealthSectionCard>
  <NativePartnerPublicOffers token={token} mode="foundation" onExpired={onExpired}/>
 </View>;
}
