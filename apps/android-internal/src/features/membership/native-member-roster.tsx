import React,{useEffect,useRef,useState} from "react";
import {ActivityIndicator,AppState,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from "react-native";
import {File,Paths} from "expo-file-system";
import * as Crypto from "expo-crypto";
import * as Sharing from "expo-sharing";
import type {CG04RosterPage,CG04RosterExport,CG04MemberDetail} from "@careganga/api-contracts";
import {identityRequest} from "../identity-access/http-client";
import {NativeMemberDocuments} from "./native-member-documents";
import {careGangaTheme as theme} from "../../../../../packages/design-tokens/src/index";

type Filter={q:string;status:string;category:string;feeClass:string;joinedFrom:string;joinedTo:string;branch:string;tier:string;state:string};
const empty=():Filter=>({q:"",status:"ALL",category:"ALL",feeClass:"ALL",joinedFrom:"",joinedTo:"",branch:"",tier:"",state:""});
const statuses=[["ALL","All"],["ACTIVE","Active"],["EXPIRED","Expired"],["SUSPENDED","Suspended"],["CANCELLED","Cancelled"]];
const categories=[["ALL","All tiers"],["ANNUAL","Annual"],["LIFETIME","Lifetime"],["HONORARY","Honorary"],["STUDENT","Student"],["OTHER","Other"]];
const feeClasses=[["ALL","All members"],["GENERAL","General · no fee"],["PAID","Paid"]];
const human=(v:string)=>v.replaceAll("_"," ").toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
export function NativeMemberRoster({token,canExport,canIssueDocs,canLifecycle=false,onExpired,onReview}:{token:string;canExport:boolean;canIssueDocs:boolean;canLifecycle?:boolean;onExpired:()=>void;onReview?:(ref:string)=>void}){
 const [draft,setDraft]=useState<Filter>(empty),[filter,setFilter]=useState<Filter>(empty),[cursor,setCursor]=useState(""),[history,setHistory]=useState<string[]>([]);
 const [page,setPage]=useState<CG04RosterPage|null>(null),[selectedRef,setSelectedRef]=useState<string|null>(null),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(""),[notice,setNotice]=useState(""),[epoch,setEpoch]=useState(0);
 const seq=useRef(0),exporting=useRef(false),foreground=useRef(true);
 const [selection,setSelection]=useState<string[]>([]),[operation,setOperation]=useState("SUSPEND"),[reason,setReason]=useState(""),[password,setPassword]=useState("");
 const pending=useRef<{requestKey:string;members:{ref:string;expectedVersion:number}[];action:string;reason:string}|null>(null);
 async function lifecycle(){if(busy||password.length<8)return;const members=page?.items.filter(m=>selection.includes(m.ref)&&Number.isSafeInteger(m.version)).map(m=>({ref:m.ref,expectedVersion:m.version!}))??[];if(!pending.current&&(!members.length||reason.trim().length<3))return;const cmd=pending.current??{requestKey:Crypto.randomUUID(),members,action:operation,reason:reason.trim()};pending.current=cmd;setBusy(true);setError("");try{const res=await identityRequest("/api/v1/membership/members/lifecycle",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify({...cmd,currentPassword:password}),cache:"no-store"});if(res.status===401){onExpired();throw Error("Sign in again.");}if(!res.ok){if([400,403,409].includes(res.status))pending.current=null;throw Error("Membership action could not be confirmed. Check your authority and current records.");}const result=await res.json();if(!result.confirmed)throw Error("Membership action uncertain.");pending.current=null;if(foreground.current){setSelection([]);setReason("");setNotice(result.updated+" memberships updated.");setEpoch(x=>x+1);}}catch(e){if(foreground.current)setError(e instanceof Error?e.message:"Membership action uncertain.");}finally{setPassword("");setBusy(false);}}
 const [detail,setDetail]=useState<CG04MemberDetail|null>(null),[detailError,setDetailError]=useState("");
 useEffect(()=>{let current=true;setDetail(null);setDetailError("");if(selectedRef&&foreground.current)void request<CG04MemberDetail>("/api/v1/membership/members/"+encodeURIComponent(selectedRef)).then(value=>{if(current&&foreground.current&&value.ref===selectedRef&&typeof value.feeMinor==="string"&&/^\d{1,15}$/.test(value.feeMinor))setDetail(value);}).catch(e=>{if(current&&foreground.current)setDetailError(e instanceof Error?e.message:"Member details unavailable.");});return()=>{current=false;};},[token,selectedRef,epoch]);
 async function request<T>(url:string):Promise<T>{
  const response=await identityRequest(url,{headers:{Authorization:"Bearer "+token},cache:"no-store"});
  if(response.status===401){onExpired();throw Error("Sign in again.");}
  if(!response.ok)throw Error(response.status===403?"Your role or branch cannot view these membership records.":response.status===400?"Check the selected membership filters.":response.status===429?"Too many requests. Try again shortly.":"Member records could not be confirmed. Refresh and retry.");
  return await response.json() as T;
 }
 useEffect(()=>{const sub=AppState.addEventListener("change",s=>{
  foreground.current=s==="active";
  if(s!=="active"){seq.current++;setPage(null);setSelectedRef(null);setDetail(null);setDetailError("");setSelection([]);setPassword("");setReason("");setLoading(true);}
  else setEpoch(x=>x+1);
 });return()=>sub.remove();},[]);
 useEffect(()=>{
  const n=++seq.current;setPage(null);setLoading(true);setError("");
  const params=new URLSearchParams({...filter,cursor,includeApplications:"1"});
  void request<CG04RosterPage>("/api/v1/membership/members?"+params.toString()).then(result=>{
   if(n===seq.current&&foreground.current){setPage(result);setSelectedRef(ref=>result.items.some(m=>m.ref===ref&&m.recordKind!=="APPLICATION")?ref:null);setSelection([]);}
  }).catch(e=>{if(n===seq.current&&foreground.current)setError(e instanceof Error?e.message:"Membership records unavailable.");})
  .finally(()=>{if(n===seq.current&&foreground.current)setLoading(false);});
  return()=>{seq.current++;};
 },[token,filter,cursor,epoch]);
 const apply=()=>{if(draft.joinedFrom&&draft.joinedTo&&draft.joinedFrom>draft.joinedTo){setError("Start date must be on or before end date.");return;}setError("");setHistory([]);setCursor("");setFilter({...draft,q:draft.q.trim()});};
 const reset=()=>{setDraft(empty());setFilter(empty());setCursor("");setHistory([]);};
 const presets=[{key:"ALL",label:"All"},{key:"PENDING",label:"Pending"},{key:"GENERAL",label:"General"},{key:"PAID",label:"Paid"},{key:"EXPIRED",label:"Expired"},{key:"CANCELLED",label:"Cancelled"}] as const;
 const preset=(key:typeof presets[number]["key"])=>{
  const next:Filter={...empty(),feeClass:key==="GENERAL"||key==="PAID"?key:"ALL",status:key==="EXPIRED"||key==="CANCELLED"||key==="PENDING"?key:"ALL"};
  if(key==="EXPIRED"||key==="CANCELLED"||key==="PENDING")next.status=key;
  setDraft(next);setFilter(next);setHistory([]);setCursor("");setError("");
 };
 const selectedPreset=filter.q===""&&filter.category==="ALL"&&filter.branch===""&&filter.tier===""&&filter.state===""&&filter.joinedFrom===""&&filter.joinedTo===""
  ?filter.status==="EXPIRED"||filter.status==="CANCELLED"||filter.status==="PENDING"?filter.status:filter.status==="ALL"&&["GENERAL","PAID"].includes(filter.feeClass)?filter.feeClass:filter.status==="ALL"&&filter.feeClass==="ALL"?"ALL":null:null;
 const chip=(label:string,onPress:()=>void,selected=false,disabled=false)=>(
  <Pressable accessibilityRole="button" accessibilityState={{selected,disabled}} disabled={disabled} onPress={onPress} style={[styles.chip,selected&&styles.chipSelected,disabled&&styles.disabled]}><Text style={[styles.chipText,selected&&styles.chipTextSelected]}>{label}</Text></Pressable>
 );
 async function shareCsv(){
  if(exporting.current||filter.status==="PENDING")return;exporting.current=true;setBusy(true);setError("");setNotice("");
  let file:File|null=null;
  try{
   const params=new URLSearchParams(filter);
   const data=await request<CG04RosterExport>("/api/v1/membership/members/export?"+params.toString());
   if(typeof data.csv!=="string"||!Number.isSafeInteger(data.rows)||data.rows<0||data.rows>500)throw Error("Member export could not be verified.");
   if(!await Sharing.isAvailableAsync())throw Error("Private file sharing is unavailable on this device.");
   file=new File(Paths.cache,"careganga-member-roster-"+Crypto.randomUUID()+".csv");
   file.create();file.write(data.csv);
   await Sharing.shareAsync(file.uri,{mimeType:"text/csv",dialogTitle:"Share permitted member roster"});
   setNotice(data.rows+" approved member records prepared. Handle this private roster securely.");
  }catch(e){setError(e instanceof Error?e.message:"Roster export unavailable.");}
  finally{try{file?.delete();}catch{}exporting.current=false;setBusy(false);}
 }
 const disabled=busy||loading;
 return <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
  <Text style={styles.heading}>Members</Text>
  <Text style={styles.muted}>Only current permitted Foundation records are shown. Pending applicants require protected review authority.</Text>
  <View style={styles.buttons}>{chip("Refresh",()=>setEpoch(x=>x+1),false,busy)}{canExport&&chip(busy?"Preparing…":"Export roster",()=>void shareCsv(),false,disabled||!page||filter.status==="PENDING")}</View>
  {canIssueDocs&&<NativeMemberDocuments token={token} memberRef={page?.items.find(m=>m.ref===selectedRef)?.ref} memberNumber={page?.items.find(m=>m.ref===selectedRef)?.memberNumber} onExpired={onExpired}/>}
  {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
  {!!notice&&<Text accessibilityRole="text" style={styles.muted}>{notice}</Text>}
  <View style={styles.buttons} accessibilityLabel="Membership quick filters">{presets.filter(item=>item.key!=="PENDING"||page?.canReviewApplications).map(item=><React.Fragment key={item.key}>{chip(item.label,()=>preset(item.key),selectedPreset===item.key,busy||loading)}</React.Fragment>)}</View>
  <View style={styles.card}>
   <Text style={styles.title}>Find members</Text>
   <TextInput accessibilityLabel="Member name, number or contact" placeholder="Search member number, name or contact" value={draft.q} maxLength={100} onChangeText={v=>setDraft(x=>({...x,q:v}))} style={styles.input}/>
   <Text style={styles.label}>Membership status</Text>
   <View style={styles.buttons}>{[...statuses,...(page?.canReviewApplications?[["PENDING","Pending applicants"]]:[])].map(([v,l])=><React.Fragment key={v}>{chip(l,()=>setDraft(x=>({...x,status:v})),draft.status===v,disabled)}</React.Fragment>)}</View>
   <Text style={styles.label}>Membership type</Text>
   <View style={styles.buttons}>{categories.map(([v,l])=><React.Fragment key={v}>{chip(l,()=>setDraft(x=>({...x,category:v})),draft.category===v,disabled)}</React.Fragment>)}</View>
   <Text style={styles.label}>Membership plan</Text><View style={styles.buttons}>{chip("All plans",()=>setDraft(x=>({...x,tier:""})),!draft.tier,disabled)}{Object.keys(page?.overview.byTier??{}).sort().map(name=><React.Fragment key={name}>{chip(name,()=>setDraft(x=>({...x,tier:name})),draft.tier===name,disabled)}</React.Fragment>)}</View>
   <Text style={styles.label}>State</Text><View style={styles.buttons}>{chip("All states",()=>setDraft(x=>({...x,state:""})),!draft.state,disabled)}{page?.overview.stateOptions?.map(name=><React.Fragment key={name}>{chip(name,()=>setDraft(x=>({...x,state:name})),draft.state===name,disabled)}</React.Fragment>)}</View>
   <Text style={styles.label}>Fee category</Text>
   <View style={styles.buttons}>{feeClasses.map(([v,l])=><React.Fragment key={v}>{chip(l,()=>setDraft(x=>({...x,feeClass:v})),draft.feeClass===v,disabled)}</React.Fragment>)}</View>
   <Text style={styles.label}>Joined from (YYYY-MM-DD)</Text>
   <TextInput accessibilityLabel="Joined from date, year month day" value={draft.joinedFrom} placeholder="YYYY-MM-DD" maxLength={10} autoCapitalize="none" style={styles.input} editable={!disabled} onChangeText={v=>setDraft(x=>({...x,joinedFrom:v}))}/>
   <Text style={styles.label}>Joined through (YYYY-MM-DD)</Text>
   <TextInput accessibilityLabel="Joined through date, year month day" value={draft.joinedTo} placeholder="YYYY-MM-DD" maxLength={10} autoCapitalize="none" style={styles.input} editable={!disabled} onChangeText={v=>setDraft(x=>({...x,joinedTo:v}))}/>
   <Text style={styles.label}>Foundation branch</Text>
   <View style={styles.buttons}>{chip("All permitted",()=>setDraft(x=>({...x,branch:""})),!draft.branch,disabled)}
    {page?.branchOptions.map(b=><React.Fragment key={b.value}>{chip(b.label,()=>setDraft(x=>({...x,branch:b.value})),draft.branch===b.value,disabled)}</React.Fragment>)}</View>
   <View style={styles.buttons}>{chip("Search",apply,false,disabled)}{chip("Reset",reset,false,disabled)}</View>
  </View>
  {loading&&<ActivityIndicator accessibilityLabel="Loading permitted members"/>}
  {page&&!loading&&<>
   <View style={styles.card} accessibilityLabel="Membership overview">
    <Text style={styles.title}>Membership overview</Text>
    <View style={styles.buttons}>
     {([["Approved members",page.overview.total],["Active",page.overview.active],["Expired",page.overview.expired],["Cancelled",page.overview.cancelled],["Suspended",page.overview.suspended],...(page.overview.pending===undefined?[]:[["Pending applicants",page.overview.pending] as const]),...(page.overview.newThisMonth===undefined?[]:[["New this month",page.overview.newThisMonth] as const]) ] as const).map(([label,value])=>
      <View key={label} style={styles.metric}><Text style={styles.muted}>{label}</Text><Text style={styles.title}>{value}</Text></View>)}
    </View>
    <Text style={styles.muted}>Membership types: {Object.entries(page.overview.byTier??page.overview.byCategory).map(([type,count])=>(page.overview.byTier?type:human(type))+": "+count).join(" · ")||"No approved member records in your permitted scope."}</Text>
   </View>
   <View style={styles.card}><Text style={styles.title}>Recent activities</Text><Text style={styles.muted}>Confirmed activations and renewals in your permitted member scope.</Text>{page.recentActivity?.length?page.recentActivity.map((event,i)=><View key={event.memberNumber+":"+event.occurredAt+":"+i}><Text>{event.kind==="ACTIVATE"?"Member activated":"Membership renewed"} · {event.name}</Text><Text style={styles.muted}>{event.memberNumber} · {new Date(event.occurredAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"})}</Text></View>):<Text style={styles.muted}>No confirmed recent membership activities available.</Text>}</View>
   <Text style={styles.muted}>Showing {page.items.length} permitted membership records on this page.</Text>
   {!page.items.length&&<Text style={styles.muted}>No membership records match these filters.</Text>}
   {canLifecycle&&page.canManage&&<View style={styles.card}><Text style={styles.title}>Membership status actions</Text><Text style={styles.muted}>Select members below. Cancellation is permanent. No payment or approval is changed.</Text><View style={styles.buttons}>{["SUSPEND","RESUME","CANCEL"].map(v=><React.Fragment key={v}>{chip(human(v),()=>setOperation(v),operation===v,busy||!!pending.current)}</React.Fragment>)}</View><TextInput accessibilityLabel="Reason" value={reason} onChangeText={setReason} maxLength={500} editable={!busy&&!pending.current} style={styles.input}/><TextInput accessibilityLabel="Current password" value={password} onChangeText={setPassword} secureTextEntry style={styles.input}/>{chip(pending.current?"Retry original action":"Confirm for "+selection.length+" selected",()=>void lifecycle(),false,busy||password.length<8||(!pending.current&&(!selection.length||reason.trim().length<3)))}</View>}
   {page.items.map(m=><View key={m.ref} style={styles.card}>
    {canLifecycle&&page.canManage&&m.recordKind!=="APPLICATION"&&chip(selection.includes(m.ref)?"Selected for status action":"Select for status action",()=>setSelection(x=>x.includes(m.ref)?x.filter(v=>v!==m.ref):[...x,m.ref]),selection.includes(m.ref),busy||!!pending.current||!m.version||m.status==="CANCELLED")}<Text style={styles.title}>{m.name}</Text><Text style={styles.muted}>{m.memberNumber} · {human(m.status)}</Text>
    <Text>Plan: {m.plan} ({human(m.category)})</Text>
    <Text>{m.recordKind==="APPLICATION"?"Submitted":"Joined"}: {m.joinedOn} · {m.recordKind==="APPLICATION"?"Not issued":"Valid until: "+(m.expiresOn??"Lifetime")}</Text>
    <Text>Location: {m.city}, {m.district}{m.state?", "+m.state:""} · {m.branch??"Foundation"}</Text>
    <Text>Contact: {m.mobile}{m.email?" · "+m.email:""}</Text>
    {m.recordKind==="APPLICATION"?(onReview?chip("Review application",()=>onReview(m.ref),false,disabled):<Text>Open protected application reviews.</Text>):chip(selectedRef===m.ref?"Hide member details":canIssueDocs?"Card preview / official documents":"Preview card",()=>setSelectedRef(current=>current===m.ref?null:m.ref),selectedRef===m.ref,disabled)}
    {selectedRef===m.ref&&<View style={styles.preview} accessibilityLabel="Non-issued member card preview">
     {!!detailError&&<Text accessibilityRole="alert" style={styles.error}>{detailError}</Text>}{detail&&<View style={styles.card}><Text style={styles.title}>Membership details</Text><Text>Application: {detail.applicationNumber}</Text><Text>Current application: {detail.currentApplicationNumber}</Text><Text>Valid from: {detail.validFrom}</Text><Text>Accepted fee: ₹{(BigInt(detail.feeMinor)/100n).toString()}.{(BigInt(detail.feeMinor)%100n).toString().padStart(2,"0")}</Text>{detail.profile&&<><Text>Date of birth: {detail.profile.dateOfBirth??"Not provided"}</Text><Text>Gender: {detail.profile.gender??"Not provided"}</Text><Text>Blood group: {detail.profile.bloodGroup??"Not provided"}</Text><Text>Address: {detail.profile.address}, {detail.profile.pinCode}</Text></>}{detail.terms?.map(t=><Text key={t.applicationNumber}>{t.plan} · {t.startsOn} to {t.expiresOn??"Lifetime"}</Text>)}{detail.activity?.map((e,i)=><Text key={i}>{human(e.kind)} · {new Date(e.occurredAt).toLocaleString("en-IN")}</Text>)}{detail.payment&&<><Text>Payment status: {human(detail.payment.paymentStatus)}</Text><Text>Verified amount: ₹{(BigInt(detail.payment.verifiedMinor)/100n).toString()}.{(BigInt(detail.payment.verifiedMinor)%100n).toString().padStart(2,"0")}</Text></>}{detail.referrals&&<><Text>Committed member referrals: {detail.referrals.members}</Text><Text>Committed volunteer referrals: {detail.referrals.volunteers}</Text><Text>Held for review: {detail.referrals.held}</Text></>}{detail.canManage&&detail.notes?.map(n=><Text key={n.ref}>{n.note} · {n.author}</Text>)}{detail.canManage&&<NativeStaffNote key={detail.ref} token={token} memberRef={detail.ref} onExpired={onExpired} onSaved={()=>setEpoch(x=>x+1)}/>}</View>}
     <Text style={styles.title}>Member card preview — not issued</Text>
     <Text style={styles.muted}>Actual signed card, certificate and QR are only available after verified CG19 issuance. This preview is not proof of membership.</Text>
     <View style={styles.cardFace}><Text style={styles.faceTag}>CAREGANGA FOUNDATION · MEMBER</Text><Text style={styles.faceName}>{m.name}</Text><Text style={styles.faceText}>Membership number: {m.memberNumber}</Text><Text style={styles.faceText}>Plan: {m.plan} · {human(m.category)}</Text><Text style={styles.faceText}>Status: {human(m.status)}</Text><Text style={styles.faceText}>Valid until: {m.expiresOn??"Lifetime"}</Text></View>
     <View style={styles.cardFace}><Text style={styles.faceTag}>MEMBERSHIP INFORMATION</Text><Text style={styles.faceText}>Branch: {m.branch??"Foundation"}</Text><Text style={styles.faceText}>Joined: {m.joinedOn}</Text><Text style={styles.faceText}>No verification QR issued</Text></View>
    </View>}
   </View>)}
   <View style={styles.buttons}>{chip("Previous page",()=>{setCursor(history.at(-1)??"");setHistory(x=>x.slice(0,-1));},false,disabled||!history.length)}
    {chip("Next page",()=>{setHistory(x=>[...x,cursor]);setCursor(page.nextCursor??"");},false,disabled||!page.nextCursor)}</View>
  </>}
 </ScrollView>;
}
function NativeStaffNote({token,memberRef,onExpired,onSaved}:{token:string;memberRef:string;onExpired:()=>void;onSaved:()=>void}){
 const [note,setNote]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState("");
 const pending=useRef<{memberRef:string;requestKey:string;note:string}|null>(null),running=useRef(false),mounted=useRef(true);
 useEffect(()=>{mounted.current=true;return()=>{mounted.current=false;};},[]);
 async function save(){
  if(running.current||(!pending.current&&note.trim().length<3))return;
  running.current=true;setBusy(true);setError("");
  const command=pending.current??{memberRef,requestKey:Crypto.randomUUID(),note:note.trim()};pending.current=command;
  try{const res=await identityRequest("/api/v1/membership/members/notes",{method:"POST",headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},body:JSON.stringify(command),cache:"no-store"});
   if(res.status===401){onExpired();throw Error("Sign in again.");}
   if(!res.ok){if([400,403,404,409].includes(res.status))pending.current=null;throw Error("Note was not confirmed. Check current member authority.");}
   const result=await res.json();if(!result.confirmed)throw Error("Note outcome uncertain. Retry the original note.");
   pending.current=null;if(mounted.current){setNote("");onSaved();}
  }catch(e){if(mounted.current)setError(e instanceof Error?e.message:"Note outcome uncertain.");}
  finally{running.current=false;if(mounted.current)setBusy(false);}
 }
 return <View style={styles.card}><Text style={styles.title}>Internal notes</Text><Text style={styles.muted}>Administrative notes only. Do not include passwords or sensitive medical or payment details.</Text>{!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}<TextInput accessibilityLabel="New staff note" multiline maxLength={500} value={note} onChangeText={setNote} editable={!busy&&!pending.current} style={styles.input}/><Pressable accessibilityRole="button" disabled={busy||(!pending.current&&note.trim().length<3)} onPress={()=>void save()} style={styles.chip}><Text style={styles.chipText}>{pending.current?"Retry original note":"Save note"}</Text></Pressable></View>;
}
const styles=StyleSheet.create({
 page:{padding:16,paddingBottom:110,gap:12,backgroundColor:theme.adminCanvas},
 heading:{fontSize:23,fontWeight:"800",color:theme.text},
 title:{fontSize:16,fontWeight:"700",color:theme.text},
 muted:{fontSize:13,color:theme.mutedText,lineHeight:19},
 label:{fontSize:13,fontWeight:"600",color:theme.text},
 error:{color:theme.error,fontSize:13},
 card:{backgroundColor:theme.surface,borderWidth:1,borderColor:theme.border,borderRadius:12,padding:14,gap:9},
 input:{borderWidth:1,borderColor:theme.border,borderRadius:9,padding:11,color:theme.text},
 buttons:{flexDirection:"row",flexWrap:"wrap",gap:8},
 metric:{minWidth:120,flexGrow:1,paddingVertical:6},
 chip:{borderWidth:1,borderColor:theme.border,backgroundColor:theme.selectedSurface,borderRadius:9,paddingVertical:9,paddingHorizontal:12},
 chipSelected:{backgroundColor:theme.primary,borderColor:theme.primary},
 chipText:{color:theme.primary,fontWeight:"600",fontSize:13},
 chipTextSelected:{color:theme.primaryText},
 preview:{gap:10,paddingTop:6},
 cardFace:{backgroundColor:theme.primary,borderRadius:12,padding:15,gap:8},
 faceTag:{fontSize:11,fontWeight:"700",color:theme.primaryText},
 faceName:{fontSize:20,fontWeight:"800",color:theme.primaryText},
 faceText:{color:theme.primaryText,fontSize:13},
 disabled:{opacity:0.45}
});
