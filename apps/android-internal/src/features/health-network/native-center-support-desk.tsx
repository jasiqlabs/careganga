import {useCallback,useEffect,useRef,useState} from "react";
import {ActivityIndicator,StyleSheet,Text,TextInput,View} from "react-native";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {IconCheckCircle,IconFileText,IconRefresh} from "../dashboard/dashboard-icons";
import {
 CG_HEALTH_COLORS,CG_HEALTH_FONT,HealthButton,HealthNotice,HealthSectionCard,
 HealthStatusBadge,cgHealthSharedStyles
} from "./native-health-theme";

type Case={caseRef:string;ticketNumber:string;subject:string;status:string;revision:number;updatedAt:string};
type Detail={caseRef:string;ticketNumber:string;subject:string;message:string;status:string;revision:number;
 replies:{message:string;createdAt:string}[]};

async function request<T>(
 token:string,path:string,method:"GET"|"POST"="GET",body?:object
):Promise<T>{
 const response=await identityRequest("/api/support/"+path,{
  method,cache:"no-store",
  headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},
  ...(body?{body:JSON.stringify(body)}:{})
 });
 const result:unknown=await response.json().catch(()=>null);
 if(!response.ok)throw Object.assign(new Error(
  result&&typeof result==="object"&&"message" in result&&typeof result.message==="string"
   ?result.message:"Your current support case could not be confirmed."
 ),{status:response.status});
 return result as T;
}

export function NativeCenterSupportDesk({
 token,centerRef,onExpired
}:{token:string;centerRef:string;onExpired:()=>void}){
 const [items,setItems]=useState<Case[]>([]);
 const [detail,setDetail]=useState<Detail|null>(null);
 const [subject,setSubject]=useState("");
 const [message,setMessage]=useState("");
 const [reply,setReply]=useState("");
 const [loading,setLoading]=useState(true);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [notice,setNotice]=useState("");
 const createKey=useRef(""),replyKey=useRef(""),epoch=useRef(0);
 const prefix="centers/"+encodeURIComponent(centerRef)+"/cases";

 const list=useCallback(async()=>{
  const seq=++epoch.current;
  setLoading(true);
  try{
   const result=await request<{cases:Case[]}>(token,prefix);
   if(seq===epoch.current)setItems(result.cases);
  }catch(e){
   if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
   if(seq===epoch.current)setError(e instanceof Error?e.message:"Current center support unavailable");
  }finally{if(seq===epoch.current)setLoading(false);}
 },[token,prefix,onExpired]);

 useEffect(()=>{
  setItems([]);setDetail(null);void list();
  return()=>{epoch.current++;};
 },[list]);

 async function open(ref:string){
  const seq=++epoch.current;setDetail(null);setError("");setNotice("");
  try{
   const result=await request<Detail>(token,prefix+"/"+encodeURIComponent(ref));
   if(seq===epoch.current){setDetail(result);replyKey.current="";}
  }catch(e){
   if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
   if(seq===epoch.current)setError(e instanceof Error?e.message:"This support case is unavailable.");
  }
 }

 async function create(){
  if(busy||subject.trim().length<5||message.trim().length<10)return;
  if(!createKey.current)createKey.current=Crypto.randomUUID();
  setBusy(true);setError("");setNotice("");
  try{
   const result=await request<{caseRef:string;ticketNumber:string;replayed:boolean}>(
    token,prefix,"POST",{requestKey:createKey.current,subject:subject.trim(),message:message.trim()}
   );
   createKey.current="";setSubject("");setMessage("");
   await list();await open(result.caseRef);
   setNotice(result.replayed?`Recovered support ticket ${result.ticketNumber}.`:
    `Your support ticket ${result.ticketNumber} was submitted to the Foundation.`);
  }catch(e){
   if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
   setError(e instanceof Error?e.message:"The request outcome is uncertain. Refresh your original cases before creating another.");
  }finally{setBusy(false);}
 }

 async function submitReply(){
  if(busy||!detail||reply.trim().length<2)return;
  if(!replyKey.current)replyKey.current=Crypto.randomUUID();
  setBusy(true);setError("");setNotice("");
  try{
   const saved=detail.caseRef;
   await request(token,prefix+"/"+encodeURIComponent(saved)+"/reply","POST",{
    requestKey:replyKey.current,expectedRevision:detail.revision,message:reply.trim()
   });
   replyKey.current="";setReply("");await open(saved);await list();
   setNotice("Your message was added to the original Foundation support case.");
  }catch(e){
   if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
   setError(e instanceof Error?e.message:"Reply outcome not confirmed. Recheck the case before retrying.");
  }finally{setBusy(false);}
 }

 return <HealthSectionCard
  title="Center support & help"
  icon={<IconFileText size={16} color="#FFFFFF"/>}
  rightSlot={<HealthButton label="Recheck" variant="outline" disabled={busy}
   icon={<IconRefresh size={14} color={CG_HEALTH_COLORS.greenPrimary}/>}
   onPress={()=>{void list();if(detail)void open(detail.caseRef);}}/>}
 >
  <Text style={styles.note}>
   Ask CareGanga Foundation about this center. All messages stay in the Foundation helpdesk and are private to current authorized center staff.
  </Text>
  {!!error&&<HealthNotice error text={error}/>}
  {!!notice&&<HealthNotice text={notice}/>}
  <View style={styles.formCard}>
   <Text style={cgHealthSharedStyles.fieldLabel}>Request subject</Text>
   <TextInput style={cgHealthSharedStyles.input} value={subject}
    placeholder="What do you need help with?" placeholderTextColor={CG_HEALTH_COLORS.textLight}
    maxLength={140} editable={!busy}
    onChangeText={v=>{setSubject(v);createKey.current="";}}/>
   <Text style={cgHealthSharedStyles.fieldLabel}>Message</Text>
   <TextInput style={[cgHealthSharedStyles.input,styles.multilineInput]} value={message}
    placeholder="Explain your question for the Foundation" placeholderTextColor={CG_HEALTH_COLORS.textLight}
    maxLength={2000} multiline editable={!busy}
    onChangeText={v=>{setMessage(v);createKey.current="";}}/>
   <HealthButton label={busy?"Saving…":"Send support request"} variant="primary"
    disabled={busy||subject.trim().length<5||message.trim().length<10}
    icon={<IconCheckCircle size={15} color="#FFFFFF"/>}
    onPress={()=>void create()}/>
  </View>
  <Text style={styles.subHeading}>My center support cases</Text>
  {loading&&<ActivityIndicator color={CG_HEALTH_COLORS.greenPrimary} accessibilityLabel="Loading center support cases"/>}
  {!loading&&items.length===0&&<HealthNotice text="No cases currently available to this center."/>}
  {items.map(item=><View key={item.caseRef} style={styles.caseCard}>
   <View style={styles.rowBetween}>
    <Text style={styles.caseTitle}>{item.ticketNumber} · {item.subject}</Text>
    <HealthStatusBadge status={item.status}/>
   </View>
   <HealthButton label={detail?.caseRef===item.caseRef?"Selected case":"Open support case"}
    variant={detail?.caseRef===item.caseRef?"mint":"outline"} disabled={busy}
    onPress={()=>void open(item.caseRef)}/>
  </View>)}
  {detail&&<View style={styles.detailCard}>
   <View style={styles.rowBetween}>
    <Text style={styles.caseTitle}>{detail.subject}</Text>
    <HealthStatusBadge status={detail.status}/>
   </View>
   <Text style={styles.ticketText}>Ticket number: {detail.ticketNumber}</Text>
   <Text style={styles.note}>{detail.message}</Text>
   <Text style={styles.subHeading}>Conversation</Text>
   {detail.replies.length===0&&<Text style={styles.note}>The Foundation has not yet replied.</Text>}
   {detail.replies.map((item,i)=><View key={i} style={styles.replyBox}>
    <Text style={styles.replyText}>{item.message}</Text>
   </View>)}
   {!["CLOSED","RESOLVED"].includes(detail.status)&&<View style={styles.stack}>
    <Text style={cgHealthSharedStyles.fieldLabel}>Write a reply</Text>
    <TextInput style={[cgHealthSharedStyles.input,styles.multilineInput]} value={reply}
     placeholder="Write your reply…" placeholderTextColor={CG_HEALTH_COLORS.textLight}
     maxLength={2400} multiline editable={!busy}
     onChangeText={v=>{setReply(v);replyKey.current="";}}/>
    <HealthButton label={busy?"Saving…":"Save reply to this case"} variant="primary"
     disabled={busy||reply.trim().length<2}
     icon={<IconCheckCircle size={15} color="#FFFFFF"/>}
     onPress={()=>void submitReply()}/>
   </View>}
  </View>}
 </HealthSectionCard>;
}

const styles=StyleSheet.create({
 stack:{gap:8},
 formCard:{backgroundColor:CG_HEALTH_COLORS.canvas,borderWidth:1,borderColor:CG_HEALTH_COLORS.border,
  borderRadius:12,padding:12,gap:8},
 caseCard:{backgroundColor:CG_HEALTH_COLORS.canvas,borderWidth:1,borderColor:CG_HEALTH_COLORS.border,
  borderRadius:12,padding:12,gap:8},
 detailCard:{backgroundColor:CG_HEALTH_COLORS.mintSoft,borderWidth:1,borderColor:CG_HEALTH_COLORS.borderMint,
  borderRadius:12,padding:12,gap:8},
 replyBox:{backgroundColor:CG_HEALTH_COLORS.surface,borderWidth:1,borderColor:CG_HEALTH_COLORS.border,
  borderRadius:10,padding:10},
 replyText:{fontSize:13,color:CG_HEALTH_COLORS.text,fontFamily:CG_HEALTH_FONT},
 multilineInput:{minHeight:88,textAlignVertical:"top"},
 rowBetween:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap"},
 subHeading:{fontSize:14,fontWeight:"700",color:CG_HEALTH_COLORS.text,fontFamily:CG_HEALTH_FONT,marginTop:2},
 caseTitle:{fontSize:13.5,fontWeight:"700",color:CG_HEALTH_COLORS.text,fontFamily:CG_HEALTH_FONT,flexShrink:1},
 ticketText:{fontSize:12.5,fontWeight:"700",color:CG_HEALTH_COLORS.greenDark,fontFamily:CG_HEALTH_FONT},
 note:{fontSize:12.5,color:CG_HEALTH_COLORS.textMuted,lineHeight:18,fontFamily:CG_HEALTH_FONT}
});
