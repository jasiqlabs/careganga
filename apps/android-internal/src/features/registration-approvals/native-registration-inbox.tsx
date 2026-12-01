import React,{useEffect,useRef,useState,useCallback} from "react";
import {ActivityIndicator,AppState,Pressable,ScrollView,StyleSheet,Text,TextInput,View} from "react-native";
import {careGangaTheme as t} from "../../../../../packages/design-tokens/src/index";
import {identityRequest} from "../identity-access/http-client";
import {ProposalScreen} from "./proposal-screen";
import {NativeMemberReview} from "../membership/native-member-review";
import {NativeVolunteerStaff} from "../volunteers/native-volunteer-staff";
type Kind="Member"|"Volunteer";
type Summary={total:number;pending:number;underReview:number;approved:number;rejected:number;returned:number;today:number;decisionCount:number;decisionHours:number};
type Row={caseRef:string;applicationNumber:string;name:string;mobile?:string;status:string;submittedAt:string;plan?:string;paymentStatus?:string;kind:Kind};
type Page={items:Omit<Row,"kind">[];registrationSummary:Summary;hasMore:boolean};
const zero:Summary={total:0,pending:0,underReview:0,approved:0,rejected:0,returned:0,today:0,decisionCount:0,decisionHours:0};
const label=(s:string)=>({ALL:"All applications",SUBMITTED:"Pending Review",IN_REVIEW:"Under Review",APPROVED:"Approved",OWNER_COMPLETED:"Approved",PENDING_OWNER:"Approved · activation pending",FINAL_APPROVED:"Approved · activation pending",REJECTED:"Rejected",RETURNED:"Returned for correction",OWNER_BLOCKED:"Activation blocked",OWNER_FAILED_RETRYABLE:"Activation needs retry"} as Record<string,string>)[s]??s.replaceAll("_"," ");
const source=[{kind:"Member" as const,path:"/api/v1/membership/reviews"},{kind:"Volunteer" as const,path:"/api/v1/volunteers/reviews"}];
export function NativeRegistrationInbox({token,canMember,canVolunteer,canAccess,canConfigure,canPropose,canReview,onExit,onExpired}:{token:string;canMember:boolean;canVolunteer:boolean;canAccess:boolean;canConfigure:boolean;canPropose:boolean;canReview:boolean;onExit:()=>void;onExpired:()=>void}){
 const [screen,setScreen]=useState<"inbox"|"access"|"Member"|"Volunteer">("inbox"),[caseRef,setCaseRef]=useState<string|undefined>();
 const [q,setQ]=useState(""),[applied,setApplied]=useState(""),[status,setStatus]=useState("ALL"),[kind,setKind]=useState("ALL"),[epoch,setEpoch]=useState(0);
 const [rows,setRows]=useState<Row[]>([]),[summary,setSummary]=useState<Partial<Record<Kind,Summary>>>({}),[more,setMore]=useState<Partial<Record<Kind,number>>>({}),[errors,setErrors]=useState<string[]>([]),[loading,setLoading]=useState(true);
 const seq=useRef(0),active=useRef(true),lock=useRef(false);
 const allowed=source.filter(s=>s.kind==="Member"?canMember:canVolunteer);
 const load=useCallback(async(append=false,offsets:Partial<Record<Kind,number>>={})=>{
  const n=++seq.current;lock.current=true;setLoading(true);setErrors([]);if(!append){setRows([]);setSummary({});setMore({});}
  const results=await Promise.all(source.filter(s=>(s.kind==="Member"?canMember:canVolunteer)&&(!append||offsets[s.kind]!==undefined)).map(async s=>{
   const offset=append?offsets[s.kind]??0:0;
   try{const r=await identityRequest(s.path+"?"+new URLSearchParams({q:applied,status,offset:String(offset)}),{headers:{Authorization:"Bearer "+token},cache:"no-store"});
    if(r.status===401){onExpired();throw Error("Sign in again.");}if(!r.ok)throw Error(r.status===403?"Review permission unavailable.":"Applications unavailable.");
    const data=await r.json() as Page;if(!Array.isArray(data.items)||!data.registrationSummary||typeof data.hasMore!=="boolean")throw Error("Invalid application response.");
    return {kind:s.kind,data,offset,error:""};
   }catch(e){return {kind:s.kind,data:null,offset,error:s.kind+": "+(e instanceof Error?e.message:"Applications unavailable.")};}
  }));
  if(n!==seq.current||!active.current)return;
  setErrors(results.filter(r=>r.error).map(r=>r.error));
  setSummary(prev=>{const next={...prev};for(const r of results){if(r.data)next[r.kind]=r.data.registrationSummary;else delete next[r.kind];}return next;});
  setMore(prev=>{const next={...prev};for(const r of results){if(r.data?.hasMore)next[r.kind]=r.offset+25;else if(r.data)delete next[r.kind];}return next;});
  setRows(prev=>{const next=new Map((append?prev:[]).map(r=>[r.kind+":"+r.caseRef,r]));for(const r of results){if(!r.data){for(const [k,v] of next)if(v.kind===r.kind)next.delete(k);continue;}for(const v of r.data.items)next.set(r.kind+":"+v.caseRef,{...v,kind:r.kind});}return [...next.values()].sort((a,b)=>Date.parse(b.submittedAt)-Date.parse(a.submittedAt));});
  setLoading(false);lock.current=false;
 },[token,canMember,canVolunteer,applied,status,onExpired]);
 useEffect(()=>{if(screen==="inbox"&&(canMember||canVolunteer))void load();return()=>{seq.current++;lock.current=false;};},[load,screen,epoch,canMember,canVolunteer]);
 useEffect(()=>{const sub=AppState.addEventListener("change",s=>{active.current=s==="active";if(!active.current){seq.current++;lock.current=false;setRows([]);setSummary({});setMore({});setLoading(true);}else setEpoch(v=>v+1);});return()=>sub.remove();},[]);
 const chip=(title:string,action:()=>void,selected=false)=><Pressable accessibilityRole="button" accessibilityState={{selected}} onPress={action} style={[styles.chip,selected&&styles.selected]}><Text style={[styles.chipText,selected&&styles.selectedText]}>{title}</Text></Pressable>;
 const back=()=>{setCaseRef(undefined);setScreen("inbox");};
 if((!canMember&&!canVolunteer)||screen==="access"&&canAccess)return <ProposalScreen token={token} canConfigure={canConfigure} canPropose={canPropose} canReview={canReview} onExit={canMember||canVolunteer?back:onExit} onExpired={onExpired}/>;
 if(screen==="Member"&&canMember)return <View style={styles.root}>{chip("← Registration & Approval",back)}<NativeMemberReview key={caseRef??"queue"} initialCaseRef={caseRef} token={token} canConfigure={canConfigure} onExpired={onExpired}/></View>;
 if(screen==="Volunteer"&&canVolunteer)return <View style={styles.root}>{chip("← Registration & Approval",back)}<NativeVolunteerStaff key={caseRef??"queue"} initialCaseRef={caseRef} token={token} canReview canRoster={false} canExport={false} canConfigure={canConfigure} canIssueCards={false} canReimburse={false} canImport={false} onExpired={onExpired}/></View>;
 const total=Object.values(summary).reduce((a,b)=>{if(b)for(const k of Object.keys(zero) as (keyof Summary)[])a[k]+=b[k];return a;},{...zero});
 const complete=allowed.every(s=>summary[s.kind]!==undefined),show=(n:number)=>complete?String(n):"—";
 const visible=rows.filter(r=>kind==="ALL"||kind===r.kind);
 return <ScrollView style={styles.root} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
  <View style={styles.heading}><Text style={styles.title}>Registration & Approval</Text>{chip("Refresh",()=>setEpoch(x=>x+1))}</View>
  <Text style={styles.muted}>Application command center</Text>
  {canAccess&&chip("Staff access approvals",()=>setScreen("access"))}
  <View style={styles.grid}>{[["Total Applications",show(total.total)],["Pending Approval",show(total.pending+total.underReview)],["Approved",show(total.approved)],["Rejected",show(total.rejected)],["Today's Registrations",show(total.today)],["Avg. Approval Time",complete&&total.decisionCount?(total.decisionHours/total.decisionCount).toFixed(1)+" hrs":"—"]].map(([k,v])=><View key={k} style={styles.stat}><Text style={styles.muted}>{k}</Text><Text style={styles.value}>{v}</Text></View>)}</View>
  <View style={styles.card}><Text style={styles.subtitle}>Advanced Search & Filters</Text><TextInput style={styles.input} accessibilityLabel="Search applications" placeholder="Name, mobile, application ID" value={q} maxLength={80} onChangeText={setQ} onSubmitEditing={()=>setApplied(q.trim())}/><View style={styles.wrap}>{chip("Apply Search",()=>setApplied(q.trim()),true)}{chip("Reset",()=>{setQ("");setApplied("");setStatus("ALL");setKind("ALL");})}</View><View style={styles.wrap}>{["ALL",...allowed.map(s=>s.kind)].map(k=><View key={k}>{chip(k==="ALL"?"All types":k,()=>setKind(k),kind===k)}</View>)}</View><View style={styles.wrap}>{["ALL","SUBMITTED","IN_REVIEW","APPROVED","REJECTED","RETURNED"].map(s=><View key={s}>{chip(label(s),()=>setStatus(s),status===s)}</View>)}</View></View>
  {errors.map(e=><Text key={e} accessibilityRole="alert" style={styles.error}>{e}</Text>)}
  <View style={styles.card}><Text style={styles.subtitle}>Applications ({visible.length} loaded)</Text>{loading&&<ActivityIndicator/>}{!visible.length&&!loading&&!errors.length&&<Text style={styles.muted}>No applications match the filters.</Text>}
  {visible.map(r=><Pressable key={r.kind+":"+r.caseRef} accessibilityRole="button" onPress={()=>{setCaseRef(r.caseRef);setScreen(r.kind);}} style={styles.row}><View style={styles.heading}><Text style={styles.name}>{r.name}</Text><Text style={[styles.badge,r.status==="REJECTED"&&styles.rejected]}>{label(r.status)}</Text></View><Text style={styles.muted}>{r.applicationNumber} · {r.kind}</Text><Text style={styles.muted}>{r.plan??"Volunteer (Free)"} · {r.mobile??"—"}</Text><Text style={styles.muted}>{Number.isFinite(Date.parse(r.submittedAt))?new Date(r.submittedAt).toLocaleString("en-IN",{timeZone:"Asia/Kolkata"}):"—"}</Text><Text style={styles.link}>View / review application →</Text></Pressable>)}
  {Object.keys(more).length>0&&chip("Load more applications",()=>{if(!lock.current)void load(true,more);})}</View>
  <View style={styles.card}><Text style={styles.subtitle}>Registration Type Breakdown</Text>{allowed.map(s=><Text key={s.kind} style={styles.muted}>{s.kind}: {summary[s.kind]?.total??"—"}</Text>)}<Text style={styles.subtitle}>Quick Actions</Text>{allowed.map(s=><View key={s.kind}>{chip("Open "+s.kind.toLowerCase()+" review queue",()=>{setCaseRef(undefined);setScreen(s.kind);})}</View>)}</View>
 </ScrollView>;
}
const styles=StyleSheet.create({root:{flex:1,backgroundColor:t.adminCanvas},body:{padding:14,gap:12,paddingBottom:28},heading:{flexDirection:"row",flexWrap:"wrap",alignItems:"center",justifyContent:"space-between",gap:8},title:{fontSize:21,fontWeight:"800",color:t.text},subtitle:{fontSize:15,fontWeight:"800",color:t.text},muted:{fontSize:12,color:"#52627a"},grid:{flexDirection:"row",flexWrap:"wrap",gap:8},stat:{flexBasis:"47%",flexGrow:1,backgroundColor:t.surface,borderColor:t.border,borderWidth:1,borderRadius:12,padding:12,gap:6},value:{fontSize:23,fontWeight:"800",color:t.primary},card:{backgroundColor:t.surface,borderRadius:12,borderColor:t.border,borderWidth:1,padding:12,gap:10},wrap:{flexDirection:"row",flexWrap:"wrap",gap:6},chip:{padding:10,borderRadius:8,borderWidth:1,borderColor:t.border,backgroundColor:t.surface,alignSelf:"flex-start"},selected:{backgroundColor:t.primary,borderColor:t.primary},chipText:{fontSize:12,fontWeight:"700",color:t.text},selectedText:{color:t.primaryText},input:{padding:11,borderWidth:1,borderColor:t.border,borderRadius:8,color:t.text},row:{borderTopWidth:1,borderColor:t.border,paddingVertical:13,gap:6},name:{fontSize:14,fontWeight:"800",color:t.text,flexShrink:1},badge:{fontSize:11,fontWeight:"700",color:"#125f91",backgroundColor:"#eaf5ff",padding:5,borderRadius:5,flexShrink:1},rejected:{color:"#b42318",backgroundColor:"#fff1f0"},error:{color:"#b42318",padding:8},link:{color:t.primary,fontWeight:"700",fontSize:13}});
