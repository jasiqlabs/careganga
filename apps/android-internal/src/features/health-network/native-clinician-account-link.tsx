import {useCallback,useEffect,useState} from "react";
import {ActivityIndicator,Alert,StyleSheet,Text,TextInput,View}
 from "react-native";
import {identityRequest} from "../identity-access/http-client";
import {NativeCustomDropdown} from "../../shared/native-custom-dropdown";
import {IconCheckCircle,IconKey,IconRefresh,IconSearch,IconShieldCheck} from "../dashboard/dashboard-icons";
import {CG_HEALTH_COLORS,CG_HEALTH_FONT,HealthButton,HealthNotice,HealthSectionCard,HealthStatusBadge,cgHealthSharedStyles} from "./native-health-theme";
type Candidate={accountRef:string;displayName:string};
type Assignment={linkRef:string;status:string;accountName:string};
type Proposal={linkRef:string;doctorName:string};
type ReviewerProps={token:string;doctorRef:string;onExpired:()=>void};
type AcceptanceProps={token:string;onExpired:()=>void};
async function source<T>(token:string,path:string,method:"GET"|"POST"="GET",
 body?:object):Promise<T>{
 const response=await identityRequest(
  "/api/v1/health-network/clinician-accounts/"+path,{
   method,cache:"no-store",headers:{Authorization:"Bearer "+token,
    ...(method==="POST"?{"Content-Type":"application/json"}:{})},
   ...(method==="POST"?{body:JSON.stringify(body??{})}:{})
  });
 if(!response.ok)throw Object.assign(new Error(
  response.status===401?"Sign in again to verify your original account.":
  response.status===403?"Current professional identity or Foundation role denies this link.":
  response.status===409?"The clinician-account match changed. Refresh the original record.":
  "Current protected clinician account source is unavailable."
 ),{status:response.status});
 return response.json() as Promise<T>;
}
export function NativeClinicianAccountLinkReviewer({token,doctorRef,
 onExpired}:ReviewerProps){
 const [assignment,setAssignment]=useState<Assignment|null>(null);
 const [candidates,setCandidates]=useState<Candidate[]>([]);
 const [search,setSearch]=useState(""),[chosen,setChosen]=useState("");
 const [busy,setBusy]=useState(false),[loading,setLoading]=useState(true);
 const [uncertain,setUncertain]=useState(false);
 const [error,setError]=useState(""),[notice,setNotice]=useState("");
 const fail=(e:unknown)=>{
  if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
  setError(e instanceof Error?e.message:"Clinician account state unavailable.");
 };
 const refresh=useCallback(async()=>{
  const value=await source<{link:Assignment|null}>(token,
   "doctors/"+encodeURIComponent(doctorRef));
  setAssignment(value.link);setUncertain(false);
 },[token,doctorRef]);
 useEffect(()=>{
  let live=true;setLoading(true);setAssignment(null);
  setCandidates([]);setChosen("");setError("");setNotice("");
  void refresh().catch(e=>{if(live)fail(e)})
   .finally(()=>{if(live)setLoading(false)});
  return()=>{live=false};
 },[refresh]);
 async function lookup(){
  if(busy||uncertain||search.trim().length<2)return;
  setBusy(true);setError("");setCandidates([]);setChosen("");
  try{
   const result=await source<{options:Candidate[]}>(token,
    "account-options?search="+encodeURIComponent(search.trim()));
   if(!Array.isArray(result.options))
    throw Error("Original eligible staff accounts cannot be verified.");
   setCandidates(result.options);
  }catch(e){fail(e)}finally{setBusy(false)}
 }
 async function propose(){
  if(busy||uncertain||assignment||
   !candidates.some(x=>x.accountRef===chosen))return;
  setBusy(true);setError("");setNotice("");
  try{
   await source(token,"doctors/"+encodeURIComponent(doctorRef)+"/propose",
    "POST",{accountRef:chosen});
   await refresh();setChosen("");setCandidates([]);
   setNotice("Original proposal recorded. Doctor must personally accept "+
     "from their own signed-in account before any clinical access.");
  }catch(e){setUncertain(true);fail(e)}
  finally{setBusy(false)}
 }
 async function revoke(){
  if(!assignment||busy||uncertain)return;
  setBusy(true);setError("");setNotice("");
  try{
   await source(token,encodeURIComponent(assignment.linkRef)+"/revoke",
    "POST",{});
   await refresh();setNotice("The original doctor login assignment was revoked.");
  }catch(e){setUncertain(true);fail(e)}
  finally{setBusy(false)}
 }
 return <HealthSectionCard
  title="Verified doctor login assignment"
  icon={<IconKey size={16} color="#FFFFFF"/>}
  rightSlot={<HealthButton label="Refresh" variant="outline" disabled={busy}
   icon={<IconRefresh size={14} color={CG_HEALTH_COLORS.greenPrimary}/>}
   onPress={()=>{setBusy(true);void refresh().catch(fail).finally(()=>setBusy(false));}}/>}
 >
  <Text style={styles.note}>Only an original Foundation CG14 reviewer can propose or revoke this account match. A staff name or contact alone is not proof of professional identity; doctor acceptance is mandatory.</Text>
  {loading&&<ActivityIndicator color={CG_HEALTH_COLORS.greenPrimary} accessibilityLabel="Checking clinician account"/>}
  {!!error&&<HealthNotice error text={error}/>}
  {!!notice&&<HealthNotice text={notice}/>}
  {!!assignment?<View style={styles.card}>
   <View style={styles.rowBetween}>
    <Text style={styles.cardTitle}>Assigned account: {assignment.accountName}</Text>
    <HealthStatusBadge status={assignment.status}/>
   </View>
   <Text style={styles.note}>State: {assignment.status==="ACTIVE"?
    "Personally accepted":"Awaiting doctor's own acceptance"}</Text>
   <HealthButton label="Revoke original clinician account link" variant="danger"
    disabled={busy||uncertain}
    onPress={()=>Alert.alert(
     "Revoke this doctor's login assignment?",
     "Existing professional and appointment records remain; current access changes.",[
      {text:"Keep assignment",style:"cancel"},
      {text:"Revoke",style:"destructive",onPress:()=>void revoke()}
     ])}/>
  </View>:<View style={styles.stack}>
   <Text style={cgHealthSharedStyles.fieldLabel}>Find eligible staff account</Text>
   <TextInput accessibilityLabel="Find verified doctor's registered staff account"
    style={cgHealthSharedStyles.input} value={search} onChangeText={setSearch}
    maxLength={80} editable={!busy&&!uncertain}
    placeholderTextColor={CG_HEALTH_COLORS.textLight}
    placeholder="Search eligible staff account by name"/>
   <HealthButton label="Find eligible staff accounts" variant="outline"
    disabled={busy||uncertain||search.trim().length<2}
    icon={<IconSearch size={15} color={CG_HEALTH_COLORS.greenPrimary}/>}
    onPress={()=>void lookup()}/>
   {candidates.length>0&&<NativeCustomDropdown
    label="Select eligible staff account"
    options={candidates.map(c=>({value:c.accountRef,label:c.displayName}))}
    value={chosen}
    onChange={setChosen}
    disabled={busy||uncertain}
    searchable
   />}
   <HealthButton label="Propose original doctor account match" variant="primary"
    disabled={busy||uncertain||!chosen}
    icon={<IconCheckCircle size={15} color="#FFFFFF"/>}
    onPress={()=>Alert.alert(
     "Request the doctor's own account acceptance?",
     "The proposed match cannot open clinical records until the doctor accepts.",[
      {text:"Cancel",style:"cancel"},
      {text:"Propose",onPress:()=>void propose()}
     ])}/>
  </View>}
  {uncertain&&<HealthNotice error text="The last change may have committed. Recheck the original assignment rather than submitting another request."/>}
 </HealthSectionCard>;
}
export function NativeClinicianAccountAcceptance({token,
 onExpired}:AcceptanceProps){
 const [proposal,setProposal]=useState<Proposal|null>(null);
 const [busy,setBusy]=useState(false),[error,setError]=useState("");
 const [unknown,setUnknown]=useState(false);
 const reload=useCallback(async()=>{
  const result=await source<{proposal:Proposal|null}>(token,"me/pending");
  setProposal(result.proposal);setUnknown(false);
 },[token]);
 useEffect(()=>{
  let active=true;
  void source<{proposal:Proposal|null}>(token,"me/pending")
   .then(value=>{if(active)setProposal(value.proposal)})
   .catch(()=>{if(active)setProposal(null)});
  return()=>{active=false};
 },[token]);
 if(!proposal)return null;
 async function accept(){
  if(busy||unknown||!proposal)return;
  setBusy(true);setError("");
  try{
   const response=await source<{status:string}>(token,"me/"+
    encodeURIComponent(proposal.linkRef)+"/accept","POST",{});
   if(response.status!=="ACTIVE")
    throw Error("Original personal clinician acceptance was not confirmed.");
   await reload();
  }catch(e){
   setUnknown(true);
   if(e&&typeof e==="object"&&"status" in e&&e.status===401)onExpired();
   setError(e instanceof Error?e.message:
    "Recheck your original clinician account assignment after signing in.");
  }finally{setBusy(false)}
 }
 return <HealthSectionCard
  title="Confirm your doctor account"
  icon={<IconShieldCheck size={16} color="#FFFFFF"/>}
 >
  <Text style={styles.note}>{`A Foundation reviewer proposed linking your own signed-in account to verified professional ${proposal.doctorName}. Accept only if this is your own original doctor registration.`}</Text>
  {!!error&&<HealthNotice error text={error}/>}
  <HealthButton label="Accept my own verified doctor account" variant="primary"
   disabled={busy||unknown}
   icon={<IconCheckCircle size={15} color="#FFFFFF"/>}
   onPress={()=>Alert.alert(
    "Are you the verified doctor?",
    "A recent password sign-in is required. This does not grant new roles or unrelated patient access.",[
     {text:"Not me",style:"cancel"},
     {text:"I am this doctor",onPress:()=>void accept()}
    ])}/>
  {unknown&&<HealthButton label="Recheck my original assignment" variant="outline" disabled={busy}
   icon={<IconRefresh size={15} color={CG_HEALTH_COLORS.greenPrimary}/>}
   onPress={()=>{
    setBusy(true);void reload().catch(e=>
     setError(e instanceof Error?e.message:"Recheck failed."))
     .finally(()=>setBusy(false));
   }}/>}
 </HealthSectionCard>;
}
const styles=StyleSheet.create({
 stack:{gap:10},
 card:{backgroundColor:CG_HEALTH_COLORS.canvas,borderWidth:1,borderColor:CG_HEALTH_COLORS.border,
  borderRadius:12,padding:12,gap:8},
 rowBetween:{flexDirection:"row",alignItems:"center",justifyContent:"space-between",gap:8,flexWrap:"wrap"},
 cardTitle:{fontSize:14,fontWeight:"700",color:CG_HEALTH_COLORS.text,fontFamily:CG_HEALTH_FONT,flexShrink:1},
 note:{fontSize:12.5,color:CG_HEALTH_COLORS.textMuted,lineHeight:18,fontFamily:CG_HEALTH_FONT}
});
