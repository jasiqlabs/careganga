import {useEffect,useRef,useState} from "react";
import {View,Text,TextInput,Pressable,StyleSheet} from "react-native";
import * as Crypto from "expo-crypto";
import {identityRequest} from "../identity-access/http-client";
import {careGangaTheme as theme} from "../../../../../packages/design-tokens/src/index";
type Project={ref:string;version:number};
type Event={caseNumber:string;projectVersion:number;status:string;action:string;at:string;actor:string};
type Review={status:string;caseRef:string|null;caseNumber:string|null;revision:number|null;canSubmit:boolean;canReview:boolean;history:Event[]};
type Command={path:string;body:Record<string,unknown>};
const label=(s:string)=>s.toLowerCase().replaceAll("_"," ").replace(/^./,c=>c.toUpperCase());
export function NativeProjectInternalReviewPanel({project,token,onExpired}:{project:Project;token:string;onExpired:()=>void}){
 const path="projects/"+project.ref,[state,setState]=useState<Review|null>(null),[remarks,setRemarks]=useState(""),[password,setPassword]=useState(""),[epoch,refresh]=useState(0),[busy,setBusy]=useState(false),[pending,setPending]=useState(false),[error,setError]=useState(""),[showHistory,setShowHistory]=useState(false);
 const command=useRef<Command|null>(null),running=useRef(false);
 async function api<T>(p:string,body?:Record<string,unknown>):Promise<T>{
  const r=await identityRequest("/api/v1/project-internal-review/"+p,{headers:{Authorization:"Bearer "+token,...(body?{"Content-Type":"application/json"}:{})},cache:"no-store",...(body?{method:"POST",body:JSON.stringify(body)}:{})});
  if(r.status===401)onExpired();const v=await r.json().catch(()=>null);if(!r.ok||!v)throw Object.assign(Error(r.status===403?"Review action unavailable for your role.":r.status===409?"Review or project changed. Refresh before retrying.":"Project review unavailable."),{status:r.ok?503:r.status});return v as T;
 }
 useEffect(()=>{let live=true;setState(null);void api<Review>(path).then(v=>{if(live)setState(v);}).catch(e=>{if(live)setError(e.message);});return()=>{live=false;};},[token,path,project.version,epoch]);
 async function perform(next?:Command){if(running.current)return;const c=command.current??next;if(!c)return;command.current=c;running.current=true;setBusy(true);setError("");try{await api(c.path,c.body);command.current=null;setPending(false);setPassword("");setRemarks("");refresh(x=>x+1);}catch(e){const status=(e as {status?:number}).status;setError(e instanceof Error?e.message:"Review result unconfirmed.");if(!status||status>=500||status===408||status===429){setPending(true);}else{command.current=null;setPending(false);setPassword("");refresh(x=>x+1);}}finally{running.current=false;setBusy(false);}}
 const locked=busy||pending;
 const button=(title:string,fn:()=>void,disabled=false,color:string=theme.primary)=><Pressable key={title} accessibilityRole="button" accessibilityState={{disabled}} disabled={disabled} onPress={fn} style={[s.button,{backgroundColor:color},disabled&&{opacity:.45}]}><Text style={{color:"#fff",fontWeight:"600"}}>{title}</Text></Pressable>;
 return <View style={s.card}><Text style={s.heading}>Approval Workflow</Text><Text>Internal project review · separate from publishing and project status.</Text><Text accessibilityRole="summary">{state?label(state.status):"Review not confirmed"}</Text>{!!state?.caseNumber&&<Text>Case: {state.caseNumber}</Text>}
 {state?.canSubmit&&button("Forward for Approval",()=>void perform({path:path+"/submit",body:{requestKey:Crypto.randomUUID(),expectedVersion:project.version}}),locked)}
 {state?.canReview&&<><Text>Remarks</Text><TextInput accessibilityLabel="Remarks" maxLength={500} editable={!locked} value={remarks} onChangeText={setRemarks} multiline style={s.input}/><Text>Current password</Text><TextInput accessibilityLabel="Current password" secureTextEntry autoCapitalize="none" editable={!locked} value={password} onChangeText={setPassword} style={s.input}/><View style={s.wrap}>{(["APPROVE","RETURN","REJECT"] as const).map(a=>button(a==="RETURN"?"Send Back":label(a),()=>void perform({path:"cases/"+state.caseRef+"/decide",body:{requestKey:Crypto.randomUUID(),expectedRevision:state.revision,action:a,remarks,currentPassword:password}}),locked||password.length<8||a!=="APPROVE"&&remarks.trim().length<3,a==="APPROVE"?"#059669":a==="RETURN"?"#d97706":"#dc2626"))}</View></>}
 {state&&["RETURNED","REJECTED"].includes(state.status)&&<Text>Edit and save the corrected project before submitting another revision.</Text>}
 {state?.history.length?button(showHistory?"Hide approval history":"View approval history",()=>setShowHistory(x=>!x)): <Text>No approval steps yet.</Text>}{showHistory&&state?.history.map((e,i)=><Text key={e.caseNumber+":"+e.at+":"+i}>{label(e.action)} · {e.actor} · {new Date(e.at).toLocaleString()} ({e.caseNumber}, revision {e.projectVersion})</Text>)}
 {!!error&&<Text accessibilityRole="alert" style={{color:theme.error}}>{error}</Text>}{pending?button("Retry original request",()=>void perform(),busy):button("Refresh approval",()=>{setError("");refresh(x=>x+1);},busy)}</View>;
}
const s=StyleSheet.create({card:{padding:14,borderRadius:12,borderWidth:1,borderColor:theme.border,backgroundColor:theme.surface,gap:10},heading:{fontSize:17,fontWeight:"700",color:theme.text},input:{padding:12,borderRadius:8,borderColor:theme.border,borderWidth:1,color:theme.text},wrap:{flexDirection:"row",flexWrap:"wrap",gap:8},button:{minHeight:44,padding:12,borderRadius:8,justifyContent:"center"}});
