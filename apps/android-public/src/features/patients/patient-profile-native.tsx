import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {
 ActivityIndicator,AppState,BackHandler,Pressable,ScrollView,StyleSheet,
 Text,TextInput,View,useWindowDimensions
} from "react-native";
import {SafeAreaView} from "react-native-safe-area-context";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import QRCode from "qrcode";
import {NativeConsultationHistory} from "../appointments/native-consultation-history";
import {NativePatientPrivateDetails} from "./native-patient-private-details";
import {NativePatientDatePicker} from "./native-patient-date-picker";
import {NativePatientPrivateFiles} from "./native-patient-private-files";
import {NativePatientPartnerClaims} from "./native-patient-partner-claims";
import {NativeMyLabReports} from "./native-my-lab-reports";
import {careGangaPublicTheme as theme} from "../../../../../packages/design-tokens/src/index";

const KEY="cg_public_patient_only_session";
const base=process.env.EXPO_PUBLIC_API_URL;
type Patient={virtualPatientId:string;firstName:string;lastName:string;
 dateOfBirth:string|null;profileStatus:string;version:number;canLinkAnotherAccount?:boolean;
 consentGranted:boolean;consentVersion:string|null};
type Policy={available:boolean;version:string|null;text:string|null};
type Contact={hasNumber:boolean;verified:boolean;providerConfigured:boolean;maskedContact:string|null};
type Verification={status:string;message?:string};
function endpoint(path:string){
 if(!base||!/^https?:\/\//.test(base)||
  (process.env.NODE_ENV==="production"&&!base.startsWith("https://")))
  throw Error("CareGanga patient records are not configured.");
 return new URL(path,base).toString();
}
async function invoke<T>(path:string,method="GET",body?:Record<string,unknown>,
 token?:string|null):Promise<{status:number;data:T|null}>{
 const r=await fetch(endpoint(path),{method,cache:"no-store",
  signal:AbortSignal.timeout(10000),
  headers:{...(token?{Authorization:"Bearer "+token}:{}),
   ...(body?{"Content-Type":"application/json"}:{})},
  body:body?JSON.stringify(body):undefined});
 if(r.status===401)return {status:401,data:null};
 if(r.status===404)return {status:404,data:null};
 if(!r.ok){
  const value:unknown=await r.json().catch(()=>null);
  const message=value&&typeof value==="object"&&"message" in value&&
   typeof value.message==="string"&&value.message.length<220?
   value.message:"Patient information could not be confirmed. Try again.";
  throw Error(message);
 }
 return {status:r.status,data:await r.json() as T};
}
function ScannableQrView({value,size=84}:{value:string;size?:number}){
 const qr=useMemo(()=>{
  try{return QRCode.create(value,{errorCorrectionLevel:"M"});}
  catch{return null;}
 },[value]);
 if(!qr)return null;
 const n=qr.modules.size;
 const cell=Math.max(2,Math.floor(size/n));
 const total=cell*n;
 const rows:number[][]= [];
 for(let r=0;r<n;r++){
  const row:number[]=[];
  for(let c=0;c<n;c++)row.push(qr.modules.get(r,c)?1:0);
  rows.push(row);
 }
 return (
  <View style={{backgroundColor:"#FFFFFF",padding:6,borderRadius:8,alignSelf:"flex-start"}} accessibilityLabel={`QR Code for ${value}`}>
   <View style={{width:total,height:total}}>
    {rows.map((row,r)=>(
     <View key={r} style={{flexDirection:"row",height:cell}}>
      {row.map((on,c)=>(
       <View key={c} style={{width:cell,height:cell,backgroundColor:on?"#0A4D26":"#FFFFFF"}}/>
      ))}
     </View>
    ))}
   </View>
  </View>
 );
}
type TabId="dashboard"|"appointments"|"reports"|"invoices"|"profile"|"idcard";
export function PatientProfileNative({onExit,onBookAppointment}:{onExit:()=>void;onBookAppointment?:()=>void}){
 const {width}=useWindowDimensions();
 const isTiny=width<360;
 const isTablet=width>=640;
 const [token,setToken]=useState<string|null>(null);
 const [activeTab,setActiveTab]=useState<TabId>("appointments");
 const [policy,setPolicy]=useState<Policy>({available:false,version:null,text:null});
 const [profile,setProfile]=useState<Patient|null>(null);
 const [identifier,setIdentifier]=useState(""),[password,setPassword]=useState("");
 const [signupOpen,setSignupOpen]=useState(false);
 const [signupFirst,setSignupFirst]=useState(""),[signupLast,setSignupLast]=useState("");
 const [signupMobile,setSignupMobile]=useState(""),[signupEmail,setSignupEmail]=useState("");
 const [signupPassword,setSignupPassword]=useState("");
 const [signupCode,setSignupCode]=useState("");
 const [signupRequestedMobile,setSignupRequestedMobile]=useState("");
 const [first,setFirst]=useState(""),[last,setLast]=useState(""),[dob,setDob]=useState("");
 const [agreed,setAgreed]=useState(false);
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [message,setMessage]=useState("");
 const [contact,setContact]=useState<Contact|null>(null);
 const [verificationCode,setVerificationCode]=useState("");
 const [identityProof,setIdentityProof]=useState<{verificationCode:string;expiresAt:string}|null>(null);
 const [claimDisplay,setClaimDisplay]=useState(""),[claimCode,setClaimCode]=useState("");
 const [claimAgree,setClaimAgree]=useState(false);
 const [otherLogin,setOtherLogin]=useState("");
 const [otherLink,setOtherLink]=useState<{authorizationCode:string;expiresAt:string}|null>(null);
 const [secondLinkCode,setSecondLinkCode]=useState("");
 const [secondConfirmed,setSecondConfirmed]=useState(false);
 const [verifyBookingInput,setVerifyBookingInput]=useState("");
 const [verifyResult,setVerifyResult]=useState<{bookingId:string;doctorName:string;centerName:string;startAt:string;timeZone:string;bookingStatus:string;collectionStatus:string;consultationFeeMinor:string}|null>(null);
 const [verifyError,setVerifyError]=useState("");
 const [verifyBusy,setVerifyBusy]=useState(false);
 const pendingRegistration=useRef<{digest:string;key:string}|null>(null);
 const signupCommand=useRef<{digest:string;key:string}|null>(null);
 const load=useCallback(async(auth:string)=>{
  const me=await invoke<{displayName:string}>("/api/identity/me","GET",undefined,auth);
  if(me.status===401)return false;
  const result=await invoke<Patient>("/api/v1/patients/me","GET",undefined,auth);
  if(result.status===401)return false;
  const p=result.data;
  const status=await invoke<Contact>("/api/identity/mobile/status","GET",undefined,auth);
  if(status.status===401)return false;
  setContact(status.data);
  setProfile(p);
  if(p?.profileStatus!=="PROVISIONAL")setIdentityProof(null);
  if(p){setFirst(p.firstName);setLast(p.lastName);setDob(p.dateOfBirth??"");}
  return true;
 },[]);
 const clear=useCallback(()=>{
  setToken(null);setProfile(null);setContact(null);setIdentityProof(null);setPassword("");setAgreed(false);
  setOtherLink(null);setSecondLinkCode("");setSecondConfirmed(false);
  pendingRegistration.current=null;
  void SecureStore.deleteItemAsync(KEY).catch(()=>undefined);
 },[]);
 useEffect(()=>{
  let active=true;
  void (async()=>{
   try{
    const p=await invoke<Policy>("/api/v1/patients/consent-policy");
    if(active&&p.data)setPolicy(p.data);
    const saved=await SecureStore.getItemAsync(KEY);
    if(saved&&active){
     const valid=await load(saved);
     if(!active)return;
     if(valid)setToken(saved);else clear();
    }
   }catch{if(active)setMessage("Patient details could not be checked. Try again.");}
   finally{if(active)setLoading(false);}
  })();
  return()=>{active=false;};
 },[clear,load]);
 useEffect(()=>{
  const sub=BackHandler.addEventListener("hardwareBackPress",()=>{onExit();return true;});
  return()=>sub.remove();
 },[onExit]);
 useEffect(()=>{
  if(!token)return;
  const sub=AppState.addEventListener("change",state=>{
   if(state!=="active")return;
   void load(token).then(ok=>{if(!ok)clear();}).catch(()=>{
    setProfile(null);setMessage("Current patient access could not be verified.");
   });
  });
  return()=>sub.remove();
 },[token,load,clear]);
 async function run(work:()=>Promise<void>){
  if(busy)return;
  setBusy(true);setMessage("");
  try{await work();}
  catch(e){setMessage(e instanceof Error?e.message:
   "The result is uncertain. Refresh before retrying.");}
  finally{setBusy(false);}
 }
 function requestSignupCode(){
  void run(async()=>{
   const mobile=signupMobile.trim();
   if(!/^[6-9][0-9]{9}$/.test(mobile))
    throw Error("Enter a valid 10-digit Indian mobile number.");
   const response=await invoke<{status:string}>("/api/identity/patients/start",
    "POST",{mobile});
   if(response.data?.status!=="CODE_REQUESTED_UNCONFIRMED_DELIVERY")
    throw Error("The SMS code request could not be verified.");
   setSignupRequestedMobile(mobile);
   setMessage("A code was requested. Delivery is not guaranteed; enter the received SMS code.");
  });
 }
 function signup(){
  void run(async()=>{
   const payload={firstName:signupFirst.trim(),lastName:signupLast.trim(),
    mobile:signupMobile.trim(),email:signupEmail.trim()||null,
    password:signupPassword,code:signupCode.trim()};
   const signature=JSON.stringify(payload);
   if(signupCommand.current?.digest!==signature)
    signupCommand.current={digest:signature,key:Crypto.randomUUID()};
   const r=await invoke<{status:string;nextStep:string}>(
    "/api/identity/patients/register","POST",{
     requestKey:signupCommand.current.key,...payload
    });
   if(r.data?.status!=="ACCOUNT_CREATED")
    throw Error("Account registration could not be confirmed.");
   signupCommand.current=null;setSignupPassword("");setSignupCode("");setPassword("");
   setIdentifier(payload.email||payload.mobile);setSignupOpen(false);
   setMessage("Patient account created with verified contact. Sign in using your email (if provided) or your mobile login and password. A shared phone does not link private patient records.");
  });
 }
 function signIn(){
  void run(async()=>{
   const r=await invoke<{sessionToken:string;expiresAt:string}>("/api/identity/login","POST",
    {identifier,password,deviceLabel:"CareGanga Patient Android"});
   const issued=r.data?.sessionToken;
   if(!issued||Date.parse(r.data?.expiresAt??"")<=Date.now())
    throw Error("The account or password could not be confirmed.");
   const valid=await load(issued);
   if(!valid)throw Error("Your password session could not be confirmed.");
   await SecureStore.setItemAsync(KEY,issued);
   setToken(issued);setPassword("");pendingRegistration.current=null;
   setMessage("Signed in to your private patient profile.");
  });
 }
 function signOut(){
  if(!token)return;
  void run(async()=>{
   const response=await invoke<{signedOut:boolean}>("/api/identity/logout","POST",{},token);
   if(!response.data?.signedOut)throw Error("Sign-out was not confirmed. Please retry.");
   clear();setMessage("Signed out of your patient profile.");
  });
 }
 function startVerification(){
  if(!token)return;
  void run(async()=>{
   const r=await invoke<Verification>("/api/identity/mobile/verify/start","POST",{},token);
   setMessage(r.data?.status==="CODE_REQUESTED_UNCONFIRMED_DELIVERY"?
    "A code was requested. Receipt is not guaranteed. Check your phone.":
    r.data?.status==="ALREADY_VERIFIED"?"Your account contact is verified.":
    "Verification request status is uncertain. Check status before retrying.");
   await load(token);
  });
 }
 function confirmVerification(){
  if(!token)return;
  void run(async()=>{
   if(!/^\d{4,10}$/.test(verificationCode))throw Error("Enter the verification code.");
   const r=await invoke<Verification>("/api/identity/mobile/verify/confirm","POST",
    {code:verificationCode},token);
   if(r.data?.status!=="VERIFIED"){
    setMessage(r.data?.status==="NOT_VERIFIED"?
     "That code could not be verified. Check your entry.":
     "Mobile verification result is uncertain. Check status before retrying.");
    return;
   }
   setVerificationCode("");await load(token);
   setMessage("Your account contact is verified.");
  });
 }
 function register(){
  if(!token)return;
  void run(async()=>{
   const payload={firstName:first,lastName:last,dateOfBirth:dob||null,
    consentVersion:policy.version,consentAccepted:agreed};
   const digest=JSON.stringify(payload);
   if(pendingRegistration.current?.digest!==digest)
    pendingRegistration.current={digest,key:Crypto.randomUUID()};
   const r=await invoke<Patient>("/api/v1/patients/registration","POST",{
    requestKey:pendingRegistration.current.key,...payload
   },token);
   if(!r.data)throw Error("Registration could not be confirmed.");
   pendingRegistration.current=null;setProfile(r.data);setMessage("Your Virtual Patient ID was created.");
  });
 }
 function save(){
  if(!profile||!token)return;
  void run(async()=>{
   const r=await invoke<Patient>("/api/v1/patients/me","PATCH",{
    expectedVersion:profile.version,firstName:first,lastName:last,
    dateOfBirth:dob||null
   },token);
   if(!r.data)throw Error("Profile update could not be confirmed.");
   setProfile(r.data);setMessage("Patient details saved.");
  });
 }
 function consent(){
  if(!profile||!token)return;
  void run(async()=>{
   const granted=!profile.consentGranted;
   const r=await invoke<Patient>("/api/v1/patients/me/consent","POST",{
    expectedVersion:profile.version,granted,
    consentVersion:granted?policy.version:profile.consentVersion
   },token);
   if(!r.data)throw Error("Consent change could not be confirmed.");
   setProfile(r.data);setMessage(granted?"Consent was recorded.":"Consent withdrawal was recorded.");
  });
 }
 function claimClinicIntake(){
  if(!token)return;
  void run(async()=>{
   const contactReady=Boolean(contact?.verified||!contact?.providerConfigured);
   if(!contactReady||!policy.available||!claimAgree)
    throw Error("Accept the current patient-care consent.");
   const r=await invoke<Patient>("/api/v1/patients/me/claim-intake","POST",{
    virtualPatientId:claimDisplay,claimCode,
    consentAccepted:claimAgree,consentVersion:policy.version},token);
   if(!r.data)throw Error("The original center claim could not be verified.");
   setProfile(r.data);setFirst(r.data.firstName);setLast(r.data.lastName);
   setDob(r.data.dateOfBirth??"");setClaimCode("");setClaimAgree(false);
   setMessage("Your original clinic patient record was linked to this verified account.");
  });
 }
 function issueIdentityProof(){
  if(!token||!profile||profile.profileStatus!=="PROVISIONAL")return;
  void run(async()=>{
   const r=await invoke<{verificationCode:string;expiresAt:string}>(
    "/api/v1/patients/me/identity-verification","POST",{},token);
   if(!r.data)throw Error("The identity verification code was not issued.");
   setIdentityProof(r.data);
   setMessage("Show this one-time code and your identity document to authorized center staff. Expires in 15 minutes.");
  });
 }
 function issueSecondLoginLink(){
  if(!token||!profile?.canLinkAnotherAccount)return;
  void run(async()=>{
   const r=await invoke<{authorizationCode:string;expiresAt:string}>(
    "/api/v1/patients/me/second-account-link-code","POST",{
     recipientIdentifier:otherLogin.trim(),personallyConfirmed:true},token);
   if(!r.data)throw Error("A private account link code could not be confirmed.");
   setOtherLink(r.data);
   setMessage("The code is only for your other named login. Share it privately; family members must use their own patient profiles.");
  });
 }
 function acceptSecondLoginLink(){
  if(!token)return;
  void run(async()=>{
   const contactReady=Boolean(contact?.verified||!contact?.providerConfigured);
   if(!secondConfirmed||!contactReady)
    throw Error("Confirm this is your own patient identity.");
   const r=await invoke<Patient>("/api/v1/patients/me/accept-second-account",
    "POST",{authorizationCode:secondLinkCode.trim().toUpperCase(),
     personallyConfirmed:true},token);
   if(!r.data)throw Error("The original patient link result could not be verified.");
   setProfile(r.data);setFirst(r.data.firstName);setLast(r.data.lastName);
   setDob(r.data.dateOfBirth??"");
   setSecondLinkCode("");setSecondConfirmed(false);
   setMessage("Your second personal login was linked to your original verified patient profile. No staff permissions were copied.");
  });
 }
 function checkIdentityStatus(){
  if(!token)return;
  void run(async()=>{
   const ok=await load(token);
   if(!ok)throw Error("Your account is no longer authorized.");
   setMessage("Your current patient identity status was refreshed.");
  });
 }
 const contactReady=Boolean(contact?.verified||!contact?.providerConfigured);
 const button=(label:string,onPress:()=>void,disabled=false,variant:"primary"|"secondary"|"outline"="primary")=>(
  <Pressable accessibilityRole="button" accessibilityState={{disabled}}
   disabled={disabled}
   style={[
    variant==="primary"?styles.action:variant==="secondary"?styles.actionMint:styles.actionOutline,
    disabled&&styles.disabled
   ]}
   onPress={onPress}>
   <Text style={variant==="primary"?styles.actionText:styles.actionDarkText}>{label}</Text>
  </Pressable>
 );
 const field=(label:string,value:string,set:(s:string)=>void,secure=false)=>(
  <View style={styles.field}><Text style={styles.label}>{label}</Text>
   <TextInput accessibilityLabel={label} value={value} onChangeText={set}
    secureTextEntry={secure} autoCapitalize="none"
    autoComplete={secure?"off":"off"} importantForAutofill="no" textContentType="none"
    style={styles.input}/></View>
 );
 async function runBookingVerify(){
  if(!token||verifyBusy)return;
  const q=verifyBookingInput.trim().toLowerCase();
  if(!q){setVerifyError("Enter a Booking ID to verify.");setVerifyResult(null);return;}
  setVerifyBusy(true);setVerifyError("");setVerifyResult(null);
  try{
   const r=await invoke<{items?:{bookingId:string;bookingRef:string;doctorName:string;centerName:string;startAt:string;timeZone:string;bookingStatus:string;collectionStatus:string;consultationFeeMinor:string}[]}>("/api/v1/appointments/consultations/me","GET",undefined,token);
   const list=Array.isArray(r.data?.items)?r.data.items:[];
   const match=list.find(x=>x.bookingId.toLowerCase()===q||x.bookingRef.toLowerCase()===q);
   if(!match)setVerifyError("No matching booking was found under your signed-in patient account.");
   else setVerifyResult(match);
  }catch{
   setVerifyError("Unable to verify booking status right now.");
  }finally{setVerifyBusy(false);}
 }
 const tabs:{id:TabId|"book";label:string}[]=[
  {id:"dashboard",label:"My Dashboard"},
  {id:"book",label:"Book Appointment"},
  {id:"appointments",label:"My Appointments"},
  {id:"reports",label:"My Reports"},
  {id:"invoices",label:"Invoices & Receipts"},
  {id:"profile",label:"My Profile"},
  {id:"idcard",label:"Patient ID Card"}
 ];
 const effectiveTab:TabId=!profile&&activeTab==="appointments"?"profile":activeTab;
 return <SafeAreaView style={styles.page}>
  <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
   <View style={styles.topRow}>
    {button("← Back to CareGanga",onExit,false,"outline")}
    {!!token&&button("Sign out",signOut,busy,"outline")}
   </View>
   <View style={styles.heroCard}>
    <View style={styles.heroHeaderRow}>
     <View style={{flex:1}}>
      <Text accessibilityRole="header" style={styles.heroTitle}>CareGanga Patient Health Portal</Text>
      <Text style={styles.heroSub}>
       {profile?`${profile.firstName} ${profile.lastName} · ${profile.virtualPatientId}`:"Your private appointments, reports, receipts & Virtual Patient ID."}
      </Text>
     </View>
     {profile&&(
      <View style={styles.statusPill}>
       <Text style={styles.statusPillText}>{profile.profileStatus==="VERIFIED"?"VERIFIED":"ACTIVE"}</Text>
      </View>
     )}
    </View>
   </View>
   {!!message&&(
    <View style={styles.noticeBox}>
     <Text accessibilityRole="alert" style={styles.noticeText}>{message}</Text>
    </View>
   )}
   {loading?<ActivityIndicator accessibilityLabel="Checking your current session" color="#0A5C2B"/>:
    !token?<View style={styles.fgCard}>
     <View style={styles.fgCardHead}>
      <Text style={styles.fgCardHeadText}>{signupOpen?"Create Patient Account":"Patient Sign In"}</Text>
     </View>
     <View style={styles.fgCardBody}>
      {signupOpen?<>
       {field("First name",signupFirst,setSignupFirst)}
       {field("Last name",signupLast,setSignupLast)}
       {field("Registered mobile (10 digits)",signupMobile,v=>{setSignupMobile(v);setSignupRequestedMobile("");setSignupCode("");})}
       {field("Email (optional)",signupEmail,setSignupEmail)}
       {field("Choose a password (at least eight characters)",signupPassword,setSignupPassword,true)}
       <Text style={styles.muted}>Prove you own this mobile before creating an account. This does not verify clinical identity.</Text>
       {button("Send SMS verification code",requestSignupCode,busy||!/^[6-9][0-9]{9}$/.test(signupMobile),"secondary")}
       {signupRequestedMobile===signupMobile.trim()&&field("Received SMS code (4–10 digits)",signupCode,setSignupCode)}
       {button(busy?"Checking…":"Create patient account",signup,
        busy||signupFirst.trim().length<2||!signupLast.trim()||
        !/^[6-9][0-9]{9}$/.test(signupMobile)||signupPassword.length<8||
        signupRequestedMobile!==signupMobile.trim()||!/^[0-9]{4,10}$/.test(signupCode))}
       {button("Already registered? Sign in",()=>setSignupOpen(false),busy,"outline")}
      </>:<>
       {field("Registered mobile number or email",identifier,setIdentifier)}
       {field("Password",password,setPassword,true)}
       {button(busy?"Checking…":"Sign in",signIn,busy||!identifier.trim()||!password)}
       {button("New patient? Create an account",()=>setSignupOpen(true),busy,"secondary")}
      </>}
     </View>
    </View>:<>
     {/* 7-Tab CareGanga Patient Navigation Bar */}
     <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.tabRow}>
      {tabs.map(tab=>{
       const selected=tab.id!=="book"&&effectiveTab===tab.id;
       return (
        <Pressable
         key={tab.id}
         accessibilityRole="tab"
         accessibilityState={{selected}}
         style={[styles.tabBtn,selected&&styles.tabBtnActive]}
         onPress={()=>{
          if(tab.id==="book"){
           if(onBookAppointment)onBookAppointment();
           else onExit();
          }else{
           setActiveTab(tab.id);
          }
         }}
        >
         <Text style={[styles.tabBtnText,selected&&styles.tabBtnTextActive]}>{tab.label}</Text>
        </Pressable>
       );
      })}
     </ScrollView>

     {effectiveTab==="dashboard"&&(
      <View style={styles.fgCard}>
       <View style={styles.fgCardHead}>
        <Text style={styles.fgCardHeadText}>My Health &amp; Booking Overview</Text>
       </View>
       <View style={styles.fgCardBody}>
        {profile?(
         <>
          <Text style={styles.subtitle}>Welcome, {profile.firstName} {profile.lastName}</Text>
          <Text style={styles.muted}>Virtual Patient ID: {profile.virtualPatientId} · Consent: {profile.consentGranted?"Granted":"Withdrawn"}</Text>
          <View style={styles.quickGrid}>
           {button("Book Appointment",()=>{if(onBookAppointment)onBookAppointment();else onExit();})}
           {button("My Appointments",()=>setActiveTab("appointments"),false,"secondary")}
           {button("Patient ID Card",()=>setActiveTab("idcard"),false,"outline")}
          </View>
         </>
        ):(
         <View style={styles.emptyBox}>
          <Text style={styles.subtitle}>Complete Your Patient Profile</Text>
          <Text style={styles.muted}>Create your CareGanga patient profile to book appointments, access consultation slips, and receive your Virtual Patient ID.</Text>
          {button("Go to My Profile",()=>setActiveTab("profile"))}
         </View>
        )}
       </View>
      </View>
     )}

     {effectiveTab==="appointments"&&(
      <View style={styles.sectionStack}>
       {profile?(
        <>
         <View style={styles.fgCard}>
          <View style={styles.fgCardHead}>
           <Text style={styles.fgCardHeadText}>Verify Appointment / Booking Status</Text>
          </View>
          <View style={styles.fgCardBody}>
           <Text style={styles.muted}>Enter your Booking ID (e.g. CG-APT-...) to verify live consultation status and payment confirmation.</Text>
           {field("Booking ID",verifyBookingInput,setVerifyBookingInput)}
           {button(verifyBusy?"Verifying…":"Verify Booking Status",()=>void runBookingVerify(),verifyBusy||!verifyBookingInput.trim(),"secondary")}
           {!!verifyError&&<Text accessibilityRole="alert" style={{color:"#DC2626",fontSize:12.5,fontWeight:"600"}}>{verifyError}</Text>}
           {verifyResult&&(
            <View style={styles.consentBox}>
             <Text style={styles.consentTitle}>Verified: {verifyResult.bookingId} ({verifyResult.bookingStatus})</Text>
             <Text style={styles.consentText}>{verifyResult.doctorName} · {verifyResult.centerName}</Text>
             <Text style={styles.consentText}>
              {new Date(verifyResult.startAt).toLocaleString("en-IN",{timeZone:verifyResult.timeZone,dateStyle:"medium",timeStyle:"short"})} · Fee ₹{(Number(verifyResult.consultationFeeMinor)/100).toFixed(0)} · {verifyResult.collectionStatus}
             </Text>
            </View>
           )}
          </View>
         </View>
         <NativeConsultationHistory key={profile.virtualPatientId}/>
        </>
       ):(
        <View style={styles.emptyBox}>
         <Text style={styles.subtitle}>Complete Your Patient Profile to View Appointments</Text>
         <Text style={styles.muted}>Create your CareGanga patient profile once to view past and upcoming appointments and download consultation slips.</Text>
         {button("Complete My Profile",()=>setActiveTab("profile"))}
        </View>
       )}
      </View>
     )}

     {effectiveTab==="reports"&&(
      <View style={styles.sectionStack}>
       {profile?(
        <>
         {profile.consentGranted&&<NativeMyLabReports token={token} onExpired={clear}/>}
         <NativePatientPrivateFiles token={token} consentGranted={profile.consentGranted} onExpired={clear}/>
        </>
       ):(
        <View style={styles.emptyBox}>
         <Text style={styles.subtitle}>Complete Your Patient Profile to View Reports</Text>
         <Text style={styles.muted}>Create your CareGanga patient profile to upload private medical files and view lab reports.</Text>
         {button("Complete My Profile",()=>setActiveTab("profile"))}
        </View>
       )}
      </View>
     )}

     {effectiveTab==="invoices"&&(
      <View style={styles.sectionStack}>
       {profile?(
        <NativePatientPartnerClaims token={token} consentGranted={profile.consentGranted} onExpired={clear}/>
       ):(
        <View style={styles.emptyBox}>
         <Text style={styles.subtitle}>Complete Your Patient Profile to View Invoices &amp; Receipts</Text>
         <Text style={styles.muted}>Create your CareGanga patient profile to access your consultation payment receipts and Foundation claims.</Text>
         {button("Complete My Profile",()=>setActiveTab("profile"))}
        </View>
       )}
      </View>
     )}

     {effectiveTab==="profile"&&(
      <View style={styles.sectionStack}>
       <View style={styles.fgCard}>
        <View style={styles.fgCardHead}>
         <Text style={styles.fgCardHeadText}>Personal Information</Text>
         {profile&&<Text style={styles.vidHeaderPill}>{profile.virtualPatientId}</Text>}
        </View>
        <View style={styles.fgCardBody}>
         {field("First name *",first,setFirst)}
         {field("Last name *",last,setLast)}
         <NativePatientDatePicker value={dob} onChange={setDob} disabled={busy}/>
         {!profile&&(
          <View style={styles.consentBox}>
           <Text style={styles.consentTitle}>Patient-care consent</Text>
           <Text style={styles.consentText}>{policy.available?policy.text:"Approved consent details are unavailable. Registration is disabled."}</Text>
           {policy.available&&button(agreed?"✓ Consent Accepted":"Accept Patient-Care Consent",()=>setAgreed(!agreed),false,agreed?"primary":"outline")}
          </View>
         )}
         {button(busy?"Saving…":profile?"Save Patient Details":"Create My Patient Profile",
          profile?save:register,busy||!first.trim()||!last.trim()||
          (!profile&&(!policy.available||!agreed||!contactReady)))}
        </View>
       </View>

       {profile&&(
        <>
         <NativePatientPrivateDetails token={token} consentGranted={profile.consentGranted} onExpired={clear}/>
         <View style={styles.fgCard}>
          <View style={styles.fgCardHead}>
           <Text style={styles.fgCardHeadText}>Patient-Care Consent</Text>
          </View>
          <View style={styles.fgCardBody}>
           <View style={styles.consentBox}>
            <Text style={styles.consentText}>You can withdraw your permission for new patient-care information sharing at any time. Past legally retained records remain protected.</Text>
            {!profile.consentGranted&&policy.available&&<Text style={styles.consentText}>{policy.text}</Text>}
           </View>
           {button(profile.consentGranted?"Withdraw Patient-Care Consent":"Grant Patient-Care Consent",
            consent,busy||(!profile.consentGranted&&!policy.available),profile.consentGranted?"outline":"primary")}
          </View>
         </View>
        </>
       )}
      </View>
     )}

     {effectiveTab==="idcard"&&(
      <View style={styles.sectionStack}>
       {profile?(
        <View style={[styles.idCard,isTiny&&{padding:12}]}>
         <View style={styles.idCardTop}>
          <View style={{flex:1,minWidth:0}}>
           <Text style={styles.idCardBrand}>CareGanga Foundation</Text>
           <Text style={styles.idCardSub}>Digital Virtual Patient ID Card</Text>
          </View>
          <View style={styles.idCardBadge}>
           <Text style={styles.idCardBadgeText}>{profile.profileStatus==="PROVISIONAL"?"CONTACT VERIFIED":"VERIFIED PATIENT"}</Text>
          </View>
         </View>
         <View style={[styles.idCardBody,isTiny&&{flexDirection:"column",alignItems:"flex-start"}]}>
          <View style={{flex:1,minWidth:0,gap:8}}>
           <Text style={[styles.idCardName,isTiny&&{fontSize:16}]}>{profile.firstName} {profile.lastName}</Text>
           <View style={styles.idCardVidWrap}>
            <Text selectable style={styles.idCardVid}>{profile.virtualPatientId}</Text>
           </View>
           <Text style={styles.idCardMeta}>
            {contact?.maskedContact?`Mobile: ${contact.maskedContact} · `:""}Consent: {profile.consentGranted?"Granted":"Withdrawn"}
           </Text>
          </View>
          <ScannableQrView value={profile.virtualPatientId} size={isTiny?76:88}/>
         </View>
        </View>
       ):(
        <View style={styles.emptyBox}>
         <Text style={styles.subtitle}>No CareGanga Patient ID Card Yet</Text>
         <Text style={styles.muted}>Create your patient profile in My Profile to generate your Virtual Patient ID (CGP-...), or claim a center-issued record below.</Text>
        </View>
       )}

       {profile?.profileStatus==="PROVISIONAL"&&(
        <View style={styles.fgCard}>
         <View style={styles.fgCardHead}>
          <Text style={styles.fgCardHeadText}>Verify Patient Identity at a Healthcare Center</Text>
         </View>
         <View style={styles.fgCardBody}>
          <Text style={styles.muted}>Visit an approved center with an identity document and show your Virtual Patient ID and one-time code to assigned staff.</Text>
          {button("Get One-Time Clinic Verification Code",issueIdentityProof,busy||!profile.consentGranted)}
          {identityProof&&(
           <View style={styles.consentBox}>
            <Text selectable style={styles.consentTitle}>{identityProof.verificationCode}</Text>
            <Text style={styles.muted}>Expires {new Date(identityProof.expiresAt).toLocaleTimeString("en-IN")}</Text>
           </View>
          )}
          {button("Refresh Identity Status",checkIdentityStatus,busy,"outline")}
         </View>
        </View>
       )}

       {!profile&&(
        <View style={isTablet?{flexDirection:"row",gap:12,alignItems:"flex-start"}:styles.sectionStack}>
         <View style={[styles.fgCard,isTablet&&{flex:1}]}>
          <View style={styles.fgCardHead}>
           <Text style={styles.fgCardHeadText}>Already registered at a healthcare center?</Text>
          </View>
          <View style={styles.fgCardBody}>
           <Text style={styles.muted}>Ask the authorized receptionist to check your identity document and give you the one-time claim code.</Text>
           {field("CareGanga Virtual Patient ID (CGP-...)",claimDisplay,v=>setClaimDisplay(v.trim().toUpperCase()))}
           {field("One-time claim code (CGC-...)",claimCode,v=>setClaimCode(v.trim().toUpperCase()))}
           <View style={styles.consentBox}>
            <Text style={styles.consentText}>{policy.available?policy.text:"Approved patient consent is not configured for account claims."}</Text>
            {policy.available&&button(claimAgree?"✓ Consent Accepted":"I accept patient-care consent",()=>setClaimAgree(!claimAgree),busy,claimAgree?"primary":"outline")}
           </View>
           {button("Claim My Patient Record",claimClinicIntake,
            busy||!contactReady||!policy.available||!claimAgree||
            !/^CGP-[A-F0-9]{16}$/.test(claimDisplay)||!/^CGC-[A-F0-9]{24}$/.test(claimCode))}
          </View>
         </View>

          <View style={[styles.fgCard,isTablet&&{flex:1}]}>
           <View style={styles.fgCardHead}>
            <Text style={styles.fgCardHeadText}>Already have a profile under another login?</Text>
           </View>
          <View style={styles.fgCardBody}>
           <Text style={styles.muted}>Use a private recipient-specific code issued while signed in to your original verified patient account.</Text>
           {field("One-time link code (CGL-...)",secondLinkCode,v=>setSecondLinkCode(v.trim().toUpperCase()))}
           {button(secondConfirmed?"✓ Same Person Confirmed":"I am the same individually verified patient",()=>setSecondConfirmed(!secondConfirmed),busy,secondConfirmed?"primary":"outline")}
           {button("Link This Second Personal Account",acceptSecondLoginLink,
            busy||!contactReady||!secondConfirmed||!/^CGL-[A-F0-9]{32}$/.test(secondLinkCode))}
          </View>
         </View>
        </View>
       )}

       {!profile&&contact?.providerConfigured&&!contact?.verified&&(
        <View style={styles.fgCard}>
         <View style={styles.fgCardHead}>
          <Text style={styles.fgCardHeadText}>Verify Account Mobile Contact</Text>
         </View>
         <View style={styles.fgCardBody}>
          <Text style={styles.muted}>The code is sent to your saved contact{contact.maskedContact?" ending "+contact.maskedContact:""}.</Text>
          {button("Request verification code",startVerification,busy,"secondary")}
          {field("One-time code",verificationCode,setVerificationCode)}
          {button("Verify code",confirmVerification,busy||!/^\d{4,10}$/.test(verificationCode))}
         </View>
        </View>
       )}

       {profile?.profileStatus==="VERIFIED"&&profile.consentGranted&&profile.canLinkAnotherAccount&&token&&(
        <View style={styles.fgCard}>
         <View style={styles.fgCardHead}>
          <Text style={styles.fgCardHeadText}>Link Another Personal Account</Text>
         </View>
         <View style={styles.fgCardBody}>
          <Text style={styles.muted}>Only authorize another account personally controlled by you, the same verified person.</Text>
          {field("Second account's email or mobile login",otherLogin,v=>{setOtherLogin(v);setOtherLink(null);})}
          {button("Issue 15-minute link code",issueSecondLoginLink,busy||otherLogin.trim().length<6)}
          {otherLink&&(
           <View style={styles.consentBox}>
            <Text selectable style={styles.consentTitle}>Private code: {otherLink.authorizationCode}</Text>
            <Text style={styles.muted}>Expires {new Date(otherLink.expiresAt).toLocaleTimeString("en-IN")}. Sign into that exact second account to accept.</Text>
           </View>
          )}
         </View>
        </View>
       )}
      </View>
     )}
    </>}
  </ScrollView>
 </SafeAreaView>;
}
const styles=StyleSheet.create({
 page:{flex:1,backgroundColor:"#F4F7F6"},
 content:{padding:14,paddingBottom:48,gap:12,width:"100%",maxWidth:780,alignSelf:"center"},
 topRow:{flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8,flexWrap:"wrap"},
 heroCard:{backgroundColor:"#0A4D26",borderRadius:14,padding:16,gap:6},
 heroHeaderRow:{flexDirection:"row",justifyContent:"space-between",alignItems:"flex-start",gap:10},
 heroTitle:{fontSize:19,fontWeight:"800",color:"#FFFFFF"},
 heroSub:{fontSize:12.5,color:"#DCFCE7",lineHeight:18},
 statusPill:{backgroundColor:"#16A34A",paddingHorizontal:10,paddingVertical:4,borderRadius:999},
 statusPillText:{color:"#FFFFFF",fontSize:11,fontWeight:"800"},
 noticeBox:{backgroundColor:"#EAF7EE",borderWidth:1,borderColor:"#C3E6CB",borderRadius:10,padding:12},
 noticeText:{color:"#0A4D26",fontSize:13,fontWeight:"600"},
 tabRow:{gap:8,paddingVertical:4},
 tabBtn:{paddingHorizontal:14,paddingVertical:9,borderRadius:999,borderWidth:1,borderColor:"#CBD5E1",backgroundColor:"#FFFFFF"},
 tabBtnActive:{backgroundColor:"#0A5C2B",borderColor:"#0A5C2B"},
 tabBtnText:{fontSize:12.5,fontWeight:"700",color:"#334155"},
 tabBtnTextActive:{color:"#FFFFFF"},
 sectionStack:{gap:12},
 fgCard:{backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#E2E8F0",borderRadius:12,overflow:"hidden"},
 fgCardHead:{backgroundColor:"#0A4D26",paddingHorizontal:14,paddingVertical:11,flexDirection:"row",justifyContent:"space-between",alignItems:"center",gap:8},
 fgCardHeadText:{color:"#FFFFFF",fontSize:14.5,fontWeight:"700"},
 vidHeaderPill:{color:"#FFFFFF",fontSize:11.5,fontWeight:"700",backgroundColor:"rgba(255,255,255,0.16)",paddingHorizontal:8,paddingVertical:3,borderRadius:999},
 fgCardBody:{padding:14,gap:12},
 quickGrid:{flexDirection:"row",flexWrap:"wrap",gap:8,marginTop:4},
 consentBox:{backgroundColor:"#F4F8F5",borderWidth:1,borderColor:"#C3E6CB",borderRadius:10,padding:12,gap:8},
 consentTitle:{fontSize:13.5,fontWeight:"700",color:"#0A4D26"},
 consentText:{fontSize:12.5,lineHeight:18,color:"#334155"},
 emptyBox:{borderWidth:1.5,borderStyle:"dashed",borderColor:"#CBD5E1",backgroundColor:"#F8FAF9",borderRadius:12,padding:20,gap:10,alignItems:"center"},
 idCard:{backgroundColor:"#0A4D26",borderRadius:14,padding:18,gap:12,borderWidth:1,borderColor:"#136F3A"},
 idCardTop:{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",alignItems:"flex-start",gap:8,borderBottomWidth:1,borderBottomColor:"rgba(255,255,255,0.18)",paddingBottom:10},
 idCardBody:{flexDirection:"row",flexWrap:"wrap",justifyContent:"space-between",alignItems:"center",gap:12},
 idCardBrand:{fontSize:15,fontWeight:"800",color:"#FFFFFF"},
 idCardSub:{fontSize:11.5,color:"#DCFCE7"},
 idCardBadge:{backgroundColor:"rgba(255,255,255,0.16)",paddingHorizontal:9,paddingVertical:4,borderRadius:999,borderWidth:1,borderColor:"rgba(255,255,255,0.28)"},
 idCardBadgeText:{color:"#FFFFFF",fontSize:10.5,fontWeight:"800"},
 idCardName:{fontSize:19,fontWeight:"800",color:"#FFFFFF"},
 idCardVidWrap:{alignSelf:"flex-start",backgroundColor:"rgba(255,255,255,0.14)",paddingHorizontal:10,paddingVertical:5,borderRadius:6,borderWidth:1,borderColor:"rgba(255,255,255,0.24)"},
 idCardVid:{fontSize:13.5,fontWeight:"700",color:"#FFFFFF",letterSpacing:0.8},
 idCardMeta:{fontSize:12,color:"#DCFCE7"},
 subtitle:{fontSize:15.5,fontWeight:"700",color:"#0F172A"},
 muted:{fontSize:12.5,lineHeight:18,color:"#475569"},
 field:{gap:5},
 label:{color:"#334155",fontSize:12.5,fontWeight:"700"},
 input:{borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,minHeight:46,paddingHorizontal:12,color:"#0F172A",backgroundColor:"#FFFFFF",fontSize:14},
 action:{borderRadius:8,backgroundColor:"#0A5C2B",paddingHorizontal:16,paddingVertical:11,minHeight:44,alignItems:"center",justifyContent:"center"},
 actionMint:{borderRadius:8,backgroundColor:"#EAF7EE",borderWidth:1,borderColor:"#C3E6CB",paddingHorizontal:16,paddingVertical:11,minHeight:44,alignItems:"center",justifyContent:"center"},
 actionOutline:{borderRadius:8,backgroundColor:"#FFFFFF",borderWidth:1,borderColor:"#0A5C2B",paddingHorizontal:14,paddingVertical:10,minHeight:44,alignItems:"center",justifyContent:"center"},
 actionText:{fontWeight:"700",color:"#FFFFFF",fontSize:13.5},
 actionDarkText:{fontWeight:"700",color:"#0A5C2B",fontSize:13.5},
 disabled:{opacity:0.45}
});
