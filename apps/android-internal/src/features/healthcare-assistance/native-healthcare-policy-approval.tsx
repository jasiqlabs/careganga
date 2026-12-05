import {useCallback,useEffect,useRef,useState} from "react";
import {Alert,StyleSheet,Text,TextInput,View} from "react-native";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {IconCheckCircle,IconFileText,IconLock,IconRefresh,IconShield} from "../dashboard/dashboard-icons";
import {
 CG_HEALTH_COLORS,HealthButton,HealthNotice,HealthSectionCard,
 HealthStatusBadge,cgHealthSharedStyles
} from "../health-network/native-health-theme";
type Case={caseRef:string;reference:string;title:string;
 status:string;revision:number};
type Detail={caseRef:string;reference:string;title:string;status:string;
 revision:number;source:{validFrom:string;validUntil:string;
 capMinor:string;percentBasisPoints:number|null;fixedMinor:string|null;service:string;mode:string;state:string}};
type Policy={revisionRef:string;reviewCaseRef:string|null;
 reviewStatus:string|null;status:string;serviceKind:string;
 capMinor:string;percentBasisPoints:number|null};
type Attempt={url:string;body:Record<string,unknown>;label:string};
type Props={token:string;canManage:boolean;canReview:boolean;
 policies:Policy[];onExpired:()=>void;onChanged:()=>Promise<void>};
function safeError(status:number){
 return status===401?"Session expired. Sign in again.":
 status===403?"Independent protected reviewer or Foundation owner permission is required.":
 status===404?"Original policy review is unavailable.":
 status===409?"CG03 decision, policy revision or reviewer state changed.":
 "Original approval outcome unconfirmed. Check the existing case.";
}
async function api<T>(token:string,url:string,
 method:"GET"|"POST"="GET",body?:object):Promise<T>{
 const result=await identityRequest(url,{method,cache:"no-store",
  headers:{Authorization:"Bearer "+token,
   ...(body?{"Content-Type":"application/json"}:{})},
  body:body?JSON.stringify(body):undefined});
 if(!result.ok)throw Object.assign(new Error(safeError(result.status)),
  {status:result.status});
 return result.json() as Promise<T>;
}
const cash=(minor:string)=>/^\d{1,11}$/.test(minor)?
 "₹"+(Number(minor)/100).toFixed(2):"Unknown";
const base="/api/v1/approvals/healthcare-assistance/cases";
export function NativeHealthcarePolicyApproval({token,canManage,canReview,
 policies,onExpired,onChanged}:Props){
 const [cases,setCases]=useState<Case[]>([]),[detail,setDetail]=useState<Detail|null>(null);
 const [password,setPassword]=useState(""),[remarks,setRemarks]=useState("");
 const [busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false);
 const [message,setMessage]=useState("");
 const last=useRef<Attempt|null>(null);
 const report=useCallback((err:unknown)=>{
  if(err&&typeof err==="object"&&"status" in err&&err.status===401)onExpired();
  setMessage(err instanceof Error?err.message:"Current original approval unavailable.");
 },[onExpired]);
 const refresh=useCallback(async()=>{
  if(!canReview)return;
  const res=await api<{cases:Case[]}>(token,base);
  if(!Array.isArray(res.cases)||res.cases.length>50)
   throw Error("Original protected case list cannot be verified.");
  setCases(res.cases);
 },[token,canReview]);
 useEffect(()=>{
  let active=true;
  if(canReview)void refresh().catch(e=>{if(active)report(e)});
  return()=>{active=false};
 },[canReview,refresh,report]);
 async function show(ref:string){
  setBusy(true);setMessage("");
  try{setDetail(await api<Detail>(token,base+"/"+ref));}
  catch(e){report(e)}finally{setBusy(false)}
 }
 async function send(attempt:Attempt,retry=false){
  if(busy||uncertain&&!retry)return;
  setBusy(true);setMessage("");
  try{
   await api(token,attempt.url,"POST",attempt.body);
   last.current=null;setUncertain(false);setPassword("");setRemarks("");
   setDetail(null);setMessage(attempt.label);
   try{await Promise.all([refresh(),onChanged()])}catch{
    setMessage(attempt.label+" Original review list refresh unavailable.");
   }
  }catch(e){
   const status=e&&typeof e==="object"&&"status" in e&&
    typeof e.status==="number"?e.status:503;
   setUncertain(status>=500);if(status<500)last.current=null;
   report(e);
  }finally{setBusy(false);}
 }
 function decide(action:"APPROVE"|"REJECT"){
  if(!canReview||!detail||!["SUBMITTED","IN_REVIEW"].includes(detail.status)||
   password.length<8||busy||uncertain)return;
  Alert.alert("Confirm independent CG03 review",
   action==="APPROVE"?
    "Approve this protected healthcare contribution for separate Foundation finalization?":
    "Reject this protected contribution? No patient award becomes effective.",[
    {text:"Cancel",style:"cancel"},
    {text:action==="APPROVE"?"Approve":"Reject",onPress:()=>{
     if(!detail)return;
     const attempt={url:base+"/"+detail.caseRef+"/decision",
      body:{requestKey:Crypto.randomUUID(),expectedRevision:detail.revision,
       action,remarks:remarks.trim(),currentPassword:password},
      label:action==="APPROVE"?"Independent decision recorded. Owner finalization remains required.":
       "Protected contribution rejected. No unapproved benefit is effective."};
     last.current=attempt;void send(attempt);
    }}
   ]);
 }
 function activate(policy:Policy){
  if(!canManage||!policy.reviewCaseRef||policy.reviewStatus!=="PENDING_OWNER"||
   password.length<8||busy||uncertain)return;
  Alert.alert("Finalize protected healthcare contribution?",
   "This is a separate owner action after a different protected CG03 reviewer. "+
   "Earlier assistance remains until finalization succeeds.",[
    {text:"Cancel",style:"cancel"},
    {text:"Finalize",onPress:()=>{
     if(!policy.reviewCaseRef)return;
     const attempt={url:"/api/v1/healthcare-assistance/policies/cases/"+
      policy.reviewCaseRef+"/activate",body:{currentPassword:password},
      label:"Genuine independently reviewed contribution policy finalized. "+
       "Patient eligibility remains independently required."};
     last.current=attempt;void send(attempt);
    }}
   ]);
 }
 const ready=policies.filter(p=>p.status==="PENDING_APPROVAL"&&
  p.reviewStatus==="PENDING_OWNER"&&p.reviewCaseRef);
 if(!canReview&&!canManage)return null;
 return <View style={s.stack}>
  <HealthSectionCard title="Protected Healthcare Contribution Approval" icon={<IconShield size={16} color="#FFFFFF"/>}>
   <Text style={s.body}>Full consultation coverage and all pharmacy, nursing, and OT benefit policies require an independent protected CG03 reviewer decision followed by separate Foundation owner finalization.</Text>
   <HealthNotice text={message} error={message.toLowerCase().includes("unavailable")||message.toLowerCase().includes("changed")||message.toLowerCase().includes("required")}/>
   <View style={s.fieldWrap}>
    <Text style={s.label}>Current account password for protected action</Text>
    <TextInput secureTextEntry autoComplete="off" importantForAutofill="no" textContentType="none"
     accessibilityLabel="Current password for protected healthcare approval"
     value={password} maxLength={1024} editable={!busy&&!uncertain}
     placeholder="Enter password to sign protected action" placeholderTextColor="#94A3B8"
     onChangeText={setPassword} style={s.input}/>
   </View>
   {uncertain&&(
    <View style={s.row}>
     <HealthNotice error text="Unknown result. Do not create another decision."/>
     <View style={s.actionRow}>
      <HealthButton label="Retry original approval request" disabled={busy||!last.current} onPress={()=>{if(last.current)void send(last.current,true);}}/>
      <HealthButton label="Check case status" variant="outline" disabled={busy} onPress={()=>void refresh().catch(report)}/>
     </View>
    </View>
   )}
   {canManage&&ready.length>0&&(
    <View style={s.subStack}>
     <Text style={s.heading}>Foundation finalization ready ({ready.length})</Text>
     {ready.map(v=>(
      <View style={s.row} key={v.revisionRef}>
       <Text style={s.body}>{v.serviceKind} · {(v.percentBasisPoints===null?"—":(v.percentBasisPoints/100)+"%")} · Cap {cash(v.capMinor)}</Text>
       <HealthButton label="Finalize independent CG03 approval" disabled={busy||uncertain||password.length<8} onPress={()=>activate(v)} icon={<IconLock size={14} color="#FFFFFF"/>}/>
      </View>
     ))}
    </View>
   )}
  </HealthSectionCard>
  {canReview&&(
   <HealthSectionCard
    title="Protected Reviewer Inbox"
    icon={<IconCheckCircle size={16} color="#FFFFFF"/>}
    rightSlot={<HealthButton label="Refresh reviews" variant="mint" disabled={busy||uncertain} onPress={()=>void refresh().catch(report)} icon={<IconRefresh size={13} color={CG_HEALTH_COLORS.greenDark}/>}/>}
   >
    {cases.length===0&&(
     <View style={cgHealthSharedStyles.emptyBox}>
      <Text style={cgHealthSharedStyles.emptyTitle}>No Pending Review Cases</Text>
      <Text style={cgHealthSharedStyles.emptySub}>No protected contribution policy cases are awaiting independent review.</Text>
     </View>
    )}
    {cases.map(v=>(
     <View key={v.caseRef} style={s.row}>
      <View style={s.rowTop}>
       <Text style={s.heading}>{v.reference} · {v.title}</Text>
       <HealthStatusBadge status={v.status}/>
      </View>
      <HealthButton label="Inspect original" variant="outline" disabled={busy||uncertain} onPress={()=>void show(v.caseRef)} icon={<IconFileText size={14} color={CG_HEALTH_COLORS.text}/>}/>
     </View>
    ))}
    {detail&&(
     <View style={s.detailBox}>
      <Text style={s.heading}>Review {detail.reference}</Text>
      <Text style={s.body}>{detail.source.service} support: {detail.source.mode==="PERCENT"&&detail.source.percentBasisPoints!==null?(detail.source.percentBasisPoints/100).toFixed(2)+"%":cash(detail.source.fixedMinor??"0")} · Cap {cash(detail.source.capMinor)}. Valid {new Date(detail.source.validFrom).toLocaleDateString("en-IN")} to {new Date(detail.source.validUntil).toLocaleDateString("en-IN")}.</Text>
      <Text style={s.body}>Current source: {detail.status}. A protected reviewer may not approve their own submission.</Text>
      {["SUBMITTED","IN_REVIEW"].includes(detail.status)&&(
       <>
        <Text style={s.label}>Review remarks (optional)</Text>
        <TextInput value={remarks} maxLength={500} multiline style={s.input}
         autoComplete="off" importantForAutofill="no"
         placeholder="Optional review notes" placeholderTextColor="#94A3B8"
         editable={!busy&&!uncertain} onChangeText={setRemarks}/>
        <View style={s.actionRow}>
         <HealthButton label="Approve for owner finalization" disabled={busy||uncertain||password.length<8} onPress={()=>decide("APPROVE")}/>
         <HealthButton label="Reject policy" variant="danger" disabled={busy||uncertain||password.length<8} onPress={()=>decide("REJECT")}/>
        </View>
       </>
      )}
     </View>
    )}
   </HealthSectionCard>
  )}
 </View>;
}
const s=StyleSheet.create({
 stack:{gap:12},
 subStack:{gap:8},
 fieldWrap:{gap:5},
 row:{borderWidth:1,borderColor:CG_HEALTH_COLORS.border,borderRadius:10,padding:12,gap:8,backgroundColor:"#FFFFFF"},
 rowTop:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8},
 detailBox:{backgroundColor:CG_HEALTH_COLORS.mintSoft,borderWidth:1,borderColor:CG_HEALTH_COLORS.borderMint,borderRadius:10,padding:12,gap:8},
 actionRow:{flexDirection:"row",flexWrap:"wrap",gap:8},
 heading:{fontSize:14,fontWeight:"700",color:CG_HEALTH_COLORS.text},
 body:{fontSize:12,lineHeight:18,color:CG_HEALTH_COLORS.textMuted},
 label:{fontSize:12,fontWeight:"700",color:CG_HEALTH_COLORS.textMuted},
 input:{minHeight:46,paddingHorizontal:12,paddingVertical:10,borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,color:CG_HEALTH_COLORS.text,backgroundColor:"#FFFFFF"}
});
