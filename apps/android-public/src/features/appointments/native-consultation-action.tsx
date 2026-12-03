import {useEffect,useRef,useState} from "react";
import {BackHandler,Pressable,StyleSheet,Text,TextInput,View,useWindowDimensions} from "react-native";
import * as SecureStore from "expo-secure-store";
import * as Crypto from "expo-crypto";
import {NativeConsultationContribution} from "./native-consultation-contribution";
import {NativeAppointmentDocuments} from "./native-appointment-documents";
import {careGangaPublicTheme as theme} from "../../../../../packages/design-tokens/src/index";
const base=process.env.EXPO_PUBLIC_API_URL;
const KEY="cg_public_patient_only_session";
type Hold={holdRef:string;status:string;expiresAt:string;
 consultationFeeMinor:string;feeVersion:number};
type Booking={bookingRef:string;bookingId:string;doctorRef:string;startAt:string;centerRef:string;version:number;bookingStatus:string;
 consultationFeeMinor:string;collectionStatus:string};
type AppliedReschedule={applied:boolean;bookingId:string;doctorRef:string|null;
 centerRef:string|null;startAt:string|null;currentBooking:Booking};
type Props={doctorRef:string;centerRef:string;doctorName:string;centerName:string;
 startAt:string;endAt:string;feeMinor:string;feeVersion:number;timeZone:string;
 reschedule?:{bookingRef:string;expectedVersion:number};onSelectionLock?:(locked:boolean)=>void;onPatientProfile?:()=>void};
async function post<T>(path:string,data:Record<string,unknown>,token:string):Promise<T>{
 if(!base||!/^https?:\/\//.test(base)||
  (process.env.NODE_ENV==="production"&&!base.startsWith("https://")))
  throw Error("CareGanga consultations are not configured.");
 const r=await fetch(new URL("/api/v1/appointments/consultations/"+path,base),{
  method:"POST",cache:"no-store",signal:AbortSignal.timeout(12000),
  headers:{"Content-Type":"application/json",Authorization:"Bearer "+token},
  body:JSON.stringify(data)});
 const result:unknown=await r.json().catch(()=>null);
 if(!r.ok)throw Object.assign(new Error(result&&typeof result==="object"&&"message" in result&&
  typeof result.message==="string"?result.message:
  r.status===401?"Sign in to your patient account to continue.":
  r.status===409?"The selected time or fee changed. Refresh the original schedule.":
  "The reservation outcome is uncertain. Check your appointments."),{status:r.status});
 return result as T;
}
async function original<T>(path:string,token:string):Promise<T|null>{
 if(!base||!/^https?:\/\//.test(base)||
  (process.env.NODE_ENV==="production"&&!base.startsWith("https://")))
  throw Error("CareGanga consultations are not configured.");
 const response=await fetch(new URL("/api/v1/appointments/consultations/"+path,base),{
  method:"GET",cache:"no-store",signal:AbortSignal.timeout(12000),
  headers:{Authorization:"Bearer "+token}});
 if(response.status===404)return null;
 if(!response.ok)throw Error("The original appointment outcome is not confirmed. Check again.");
 return response.json() as Promise<T>;
}
export function NativeConsultationAction(p:Props){
 const {width}=useWindowDimensions();
 const isTiny=width<360;
 const [hasToken,setHasToken]=useState<boolean|null>(null);
 const [authMode,setAuthMode]=useState<"signin"|"signup">("signin");
 const [authId,setAuthId]=useState(""),[authPwd,setAuthPwd]=useState("");
 const [sFirst,setSFirst]=useState(""),[sLast,setSLast]=useState("");
 const [sMobile,setSMobile]=useState(""),[sEmail,setSEmail]=useState("");
 const [sPwd,setSPwd]=useState(""),[sCode,setSCode]=useState("");
 const [sRequestedMobile,setSRequestedMobile]=useState("");
 const [sConsent,setSConsent]=useState(true);
 const [authBusy,setAuthBusy]=useState(false);
 const signupCmd=useRef<{digest:string;key:string}|null>(null);
 const [hold,setHold]=useState<Hold|null>(null);
 const [review,setReview]=useState(false);
 const [booking,setBooking]=useState<Booking|null>(null);
 const [busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(false);
 const [message,setMessage]=useState("");
 const [reasonForVisit,setReasonForVisit]=useState("");
 const confirmedReason=useRef<string|null>(null);
 const [staffExpanded,setStaffExpanded]=useState(false);
 const [staffBusy,setStaffBusy]=useState(false);
 const [staffCode,setStaffCode]=useState<{centerRef:string;authorizationCode:string;expiresAt:string}|null>(null);
 const [staffMessage,setStaffMessage]=useState("");
 const holdKey=useRef<string|null>(null),confirmKey=useRef<string|null>(null);
 const slipKey=useRef<string|null>(null);
 useEffect(()=>{
  void SecureStore.getItemAsync(KEY).then(v=>setHasToken(Boolean(v))).catch(()=>setHasToken(false));
 },[]);
 useEffect(()=>{p.onSelectionLock?.(busy||uncertain||!!hold&&!booking);},[busy,uncertain,hold,booking,p.onSelectionLock]);
 // Hardware Back follows the same review-to-edit path as Public Web.
 // While a remote write is pending or uncertain, never silently leave and
 // invite a second reservation with a different idempotency key.
 useEffect(()=>{
  const sub=BackHandler.addEventListener("hardwareBackPress",()=>{
   if(busy||uncertain)return true;
   if(review){setReview(false);return true;}
   return false;
  });
  return()=>sub.remove();
 },[busy,uncertain,review]);
 const label=(s:string,run:()=>void)=>(
  <Pressable accessibilityRole="button" disabled={busy||uncertain}
   accessibilityState={{disabled:busy||uncertain}}
   style={[style.button,(busy||uncertain)&&{opacity:0.5}]}
   onPress={run}><Text style={style.buttonText}>{s}</Text></Pressable>
 );
 async function token(){
  const t=await SecureStore.getItemAsync(KEY);
  if(!t){
   setHasToken(false);
   throw Object.assign(new Error("Sign in or create a patient account below to reserve this appointment."),{status:401});
  }
  return t;
 }
 async function ensurePatientProfile(patientToken:string,fallbackFirst?:string,fallbackLast?:string){
  if(!base)return;
  const me=await fetch(new URL("/api/v1/patients/me",base),{
   cache:"no-store",signal:AbortSignal.timeout(10000),
   headers:{Authorization:"Bearer "+patientToken}
  });
  if(me.ok)return;
  if(me.status!==404)return;
  const polRes=await fetch(new URL("/api/v1/patients/consent-policy",base),{
   cache:"no-store",signal:AbortSignal.timeout(10000)
  });
  if(!polRes.ok)return;
  const pol=(await polRes.json().catch(()=>null)) as {available?:boolean;version?:string|null}|null;
  if(!pol?.available||!pol.version)return;
  const first=(fallbackFirst||sFirst||"CareGanga").trim();
  const last=(fallbackLast||sLast||"Patient").trim();
  await fetch(new URL("/api/v1/patients/registration",base),{
   method:"POST",cache:"no-store",signal:AbortSignal.timeout(10000),
   headers:{Authorization:"Bearer "+patientToken,"Content-Type":"application/json"},
   body:JSON.stringify({
    requestKey:Crypto.randomUUID(),
    firstName:first,lastName:last,dateOfBirth:null,
    consentVersion:pol.version,consentAccepted:true
   })
  });
 }
 async function inlineSignIn(){
  if(authBusy||!base)return;
  setAuthBusy(true);setMessage("");
  try{
   const r=await fetch(new URL("/api/identity/login",base),{
    method:"POST",cache:"no-store",signal:AbortSignal.timeout(10000),
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({identifier:authId.trim(),password:authPwd})
   });
   const d=(await r.json().catch(()=>null)) as {accessToken?:string;message?:string}|null;
   if(!r.ok||!d?.accessToken)throw Error(d?.message||"Sign-in failed. Check your mobile/email and password.");
   await SecureStore.setItemAsync(KEY,d.accessToken);
   await ensurePatientProfile(d.accessToken);
   setAuthPwd("");setHasToken(true);
   setMessage("Signed in. Tap Reserve consultation time to continue your booking.");
  }catch(e){setMessage(e instanceof Error?e.message:"Sign-in failed.");}
  finally{setAuthBusy(false);}
 }
 async function inlineRequestCode(){
  if(authBusy||!base)return;
  const m=sMobile.trim();
  if(!/^[6-9][0-9]{9}$/.test(m)){setMessage("Enter a valid 10-digit Indian mobile number.");return;}
  setAuthBusy(true);setMessage("");
  try{
   const r=await fetch(new URL("/api/identity/public/patient-signup/start",base),{
    method:"POST",cache:"no-store",signal:AbortSignal.timeout(10000),
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({mobile:m})
   });
   const d=(await r.json().catch(()=>null)) as {status?:string;devOtpHint?:string;message?:string}|null;
   if(!r.ok||d?.status!=="CODE_REQUESTED_UNCONFIRMED_DELIVERY")
    throw Error(d?.message||"Could not request verification code.");
   setSRequestedMobile(m);
   setMessage(d.devOtpHint?`Verification code ready (Dev OTP: ${d.devOtpHint}). Enter it below.`:"Verification code sent to your mobile.");
  }catch(e){setMessage(e instanceof Error?e.message:"Could not request code.");}
  finally{setAuthBusy(false);}
 }
 async function inlineSignup(){
  if(authBusy||!base)return;
  if(!sConsent){setMessage("Please accept the CareGanga Patient-Care Consent.");return;}
  setAuthBusy(true);setMessage("");
  try{
   const payload={firstName:sFirst.trim(),lastName:sLast.trim(),mobile:sMobile.trim(),email:sEmail.trim()||null,password:sPwd,code:sCode.trim()};
   const sig=JSON.stringify(payload);
   if(signupCmd.current?.digest!==sig)signupCmd.current={digest:sig,key:Crypto.randomUUID()};
   const reg=await fetch(new URL("/api/identity/public/patient-signup",base),{
    method:"POST",cache:"no-store",signal:AbortSignal.timeout(10000),
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({requestKey:signupCmd.current.key,...payload})
   });
   const regData=(await reg.json().catch(()=>null)) as {status?:string;message?:string}|null;
   if(!reg.ok||regData?.status!=="ACCOUNT_CREATED")
    throw Error(regData?.message||"Account could not be created.");
   const loginId=payload.email||payload.mobile;
   const loginRes=await fetch(new URL("/api/identity/login",base),{
    method:"POST",cache:"no-store",signal:AbortSignal.timeout(10000),
    headers:{"Content-Type":"application/json"},
    body:JSON.stringify({identifier:loginId,password:payload.password})
   });
   const loginData=(await loginRes.json().catch(()=>null)) as {accessToken?:string}|null;
   if(!loginRes.ok||!loginData?.accessToken)
    throw Error("Account created. Please sign in with your mobile/email and password.");
   await SecureStore.setItemAsync(KEY,loginData.accessToken);
   await ensurePatientProfile(loginData.accessToken,payload.firstName,payload.lastName);
   signupCmd.current=null;setSPwd("");setSCode("");setHasToken(true);
   setMessage("Account & patient profile created! Tap Reserve consultation time to confirm your booking.");
  }catch(e){setMessage(e instanceof Error?e.message:"Signup could not be completed.");}
  finally{setAuthBusy(false);}
 }
 /** Best-effort CG19 issue after true CG15 booking commit only.
  * Never expose document bytes or call a patient PDF a payment receipt.
  * Unknown CG19 status does not invalidate or duplicate a confirmed booking.
  */
 async function issuePatientSlip(ref:string,patientToken:string):
  Promise<"ISSUED"|"CHECK_STATUS">{
  if(!base||!/^https?:\/\//.test(base)||!/^[-a-f0-9]{36}$/i.test(ref))
   return "CHECK_STATUS";
  if(process.env.NODE_ENV==="production"&&!base.startsWith("https://"))
   return "CHECK_STATUS";
  const endpoint="/api/v1/appointments/slips/me/"+ref;
  try{
   const current=await fetch(new URL(endpoint+"/status",base),{
    cache:"no-store",signal:AbortSignal.timeout(12000),
    headers:{Authorization:"Bearer "+patientToken}});
   if(!current.ok)return "CHECK_STATUS";
   const status:unknown=await current.json();
   if(status&&typeof status==="object"&&"status" in status&&
    status.status==="ISSUED"&&"canDownload" in status&&
    status.canDownload===true)return "ISSUED";
   if(!status||typeof status!=="object"||!("status" in status)||
    status.status!=="NOT_ISSUED")return "CHECK_STATUS";
   if(!slipKey.current)slipKey.current=Crypto.randomUUID();
   const issued=await fetch(new URL(endpoint+"/issue",base),{
    method:"POST",cache:"no-store",signal:AbortSignal.timeout(12000),
    headers:{Authorization:"Bearer "+patientToken,
     "Content-Type":"application/json"},
    body:JSON.stringify({requestKey:slipKey.current})});
   if(!issued.ok)return "CHECK_STATUS";
   const result:unknown=await issued.json();
   return result&&typeof result==="object"&&"status" in result&&
    result.status==="ISSUED"&&"confirmed" in result&&
    result.confirmed===true?"ISSUED":"CHECK_STATUS";
  }catch{return "CHECK_STATUS";}
 }
 async function reschedule(){
  if(!p.reschedule||busy||uncertain)return;
  setBusy(true);setMessage("");
  if(!confirmKey.current)confirmKey.current=Crypto.randomUUID();
  try{
   const t=await token();
   const result=await post<Booking>("me/"+p.reschedule.bookingRef+"/reschedule",{
    requestKey:confirmKey.current,expectedVersion:p.reschedule.expectedVersion,
    doctorRef:p.doctorRef,centerRef:p.centerRef,startAt:p.startAt,endAt:p.endAt,
    acceptedFeeMinor:p.feeMinor,acceptedFeeVersion:p.feeVersion,
    paymentMode:"PAY_AT_CENTER"},t);
   setBooking(result);setMessage("Your original appointment was rescheduled, with payment due at the center.");
  }catch(e){
   const status=e&&typeof e==="object"&&"status" in e?e.status:null;
   setUncertain(!(typeof status==="number"&&status>=400&&status<500));
   setMessage(e instanceof Error?e.message:
    "The reschedule result is uncertain. Check original booking.");
  }finally{setBusy(false);}
 }
 async function reserve(){
  if(busy||uncertain)return;
  setBusy(true);setMessage("");
  if(!holdKey.current)holdKey.current=Crypto.randomUUID();
  try{
   const t=await token();
   const result=await post<Hold>("holds",{requestKey:holdKey.current,
    doctorRef:p.doctorRef,centerRef:p.centerRef,startAt:p.startAt,endAt:p.endAt,
    acceptedFeeMinor:p.feeMinor,acceptedFeeVersion:p.feeVersion,paymentMode:"PAY_AT_CENTER"},t);
   if(result.status!=="HELD"||Date.parse(result.expiresAt)<=Date.now())
    throw Error("This time is no longer reserved. Refresh the doctor schedule.");
   setHold(result);setReview(false);setUncertain(false);
   setMessage("Time reserved temporarily. Confirm before it expires.");
  }catch(e){
   const status=e&&typeof e==="object"&&"status" in e?e.status:null;
   setUncertain(!(typeof status==="number"&&status>=400&&status<500));
   setMessage(e instanceof Error?e.message:"Reservation status is uncertain.");
  }finally{setBusy(false);}
 }
 async function confirm(){
  if(busy||uncertain||!hold||!review)return;
  if(Date.parse(hold.expiresAt)<=Date.now()){
   setReview(false);setMessage("Temporary reservation expired. Choose a current time.");return;
  }
  setBusy(true);setMessage("");
  if(!confirmKey.current){
   confirmKey.current=Crypto.randomUUID();
   confirmedReason.current=reasonForVisit.trim();
  }
  try{
   const t=await token();
   const result=await post<Booking>("confirm",{
    requestKey:confirmKey.current,holdRef:hold.holdRef,
    acceptedFeeMinor:hold.consultationFeeMinor,acceptedFeeVersion:hold.feeVersion,
    paymentMode:"PAY_AT_CENTER",
    ...(confirmedReason.current?{reasonForVisit:confirmedReason.current}:{})},t);
   setBooking(result);setReview(false);setUncertain(false);
   const slip=await issuePatientSlip(result.bookingRef,t);
   setMessage(slip==="ISSUED"?
    "Appointment confirmed. Your private consultation slip is issued. Pay at your center.":
    "Appointment confirmed. Payment is due at the center. Check My Consultations for private slip status.");
  }catch(e){
   const status=e&&typeof e==="object"&&"status" in e?e.status:null;
   setUncertain(!(typeof status==="number"&&status>=400&&status<500));
   setMessage(e instanceof Error?e.message:"Confirmation is uncertain.");
  }finally{setBusy(false);}
 }
 async function authorizeCenterStaff(){
  if(staffBusy)return;
  setStaffBusy(true);setStaffMessage("");setStaffCode(null);
  try{
   const t=await token();
   if(!t)throw Error("Sign in to your patient account.");
   if(!base||!/^https?:\/\//.test(base)||
    (process.env.NODE_ENV==="production"&&!base.startsWith("https://")))
    throw Error("The secure patient API is not configured.");
    const response=await fetch(new URL("/api/v1/patients/me/assisted-booking-code",base),{
     method:"POST",cache:"no-store",signal:AbortSignal.timeout(12000),
     headers:{Authorization:"Bearer "+t,"Content-Type":"application/json"},
     body:JSON.stringify({centerRef:p.centerRef})});
    const data:unknown=await response.json().catch(()=>null);
    if(!response.ok||!data||typeof data!=="object"||
     !("authorizationCode" in data)||typeof data.authorizationCode!=="string"||
     !("expiresAt" in data)||typeof data.expiresAt!=="string")
     throw Error("The receptionist code cannot be confirmed.");
    setStaffCode({centerRef:p.centerRef,authorizationCode:data.authorizationCode,
     expiresAt:data.expiresAt});
    setStaffMessage("One-time booking consent was issued for this exact center.");
  }catch(e){setStaffMessage(e instanceof Error?e.message:
   "Patient verification or center authorization is unavailable.");}
  finally{setStaffBusy(false);}
 }
 async function recover(){
  if(busy)return;
  setBusy(true);setMessage("");
  try{
   const t=await token();
   if(confirmKey.current&&!p.reschedule){
    const found=await original<Booking>(
     "confirmations/by-request/"+confirmKey.current,t);
    if(found){setBooking(found);setUncertain(false);setHold(null);
     const slip=await issuePatientSlip(found.bookingRef,t);
     setMessage("The original appointment was confirmed: "+found.bookingId+
      (slip==="ISSUED"?". Private slip issued.":
       ". Check My Consultations for private slip status."));return;}
   }
   if(holdKey.current&&!p.reschedule){
    const found=await original<Hold>("holds/by-request/"+holdKey.current,t);
    if(found?.status==="HELD"&&Date.parse(found.expiresAt)>Date.now()){
     setHold(found);setReview(false);setUncertain(false);
     setMessage("The original time is still reserved. Confirm using the same request.");return;
    }
    if(found?.status==="CONSUMED"){
     setUncertain(true);setMessage("The original hold was used. Check the same booking again before any action.");return;
    }
    if(found?.status==="EXPIRED"||found?.status==="CANCELLED"){
     holdKey.current=null;confirmKey.current=null;setHold(null);setReview(false);setUncertain(false);
     setMessage("Previous hold expired. Select a current time.");return;
    }
    setHold(null);setReview(false);setUncertain(false);
    setMessage("No committed hold was found. Retrying uses the same original request key.");return;
   }
   if(p.reschedule){
    if(!confirmKey.current)throw Error("No original reschedule request key is available.");
    const applied=await original<AppliedReschedule>(
     "me/"+p.reschedule.bookingRef+"/reschedule/by-request/"+confirmKey.current,t);
    if(applied?.applied){
     setBooking(applied.currentBooking);setUncertain(false);
     setMessage("Your original reschedule was accepted. Current booking details are shown.");
     return;
    }
    const current=await original<Booking>("me/"+p.reschedule.bookingRef,t);
    if(current?.bookingStatus==="CONFIRMED"&&
     current.version===p.reschedule.expectedVersion){
     setUncertain(false);
     setMessage("No matching reschedule was recorded. Retrying uses the same original request key.");
     return;
    }
    setMessage("This booking changed without a matching request result. Refresh before taking another action.");
    return;
   }
   setMessage("The original booking reference is unavailable. Refresh the selected time.");
  }catch(e){setUncertain(true);setMessage(e instanceof Error?e.message:"Original appointment status is uncertain.");}
  finally{setBusy(false);}
 }
 return <View style={style.box}>
  <Text accessibilityRole="header" style={style.heading}>{p.doctorName}</Text>
  <Text style={style.text}>{p.centerName}</Text>
  <Text style={style.text}>{new Date(p.startAt).toLocaleString("en-IN",{
   timeZone:p.timeZone,dateStyle:"medium",timeStyle:"short"})}</Text>
  <Text style={style.text}>Consultation fee ₹{(Number(p.feeMinor)/100).toFixed(2)} · Pay at center.</Text>
  {!!message&&<Text accessibilityRole="alert" style={style.text}>{message}</Text>}
  {!booking&&!uncertain&&!p.reschedule&&!review&&<View style={{gap:4}}>
   <Text style={style.text}>Reason for visit (optional, private)</Text>
   <TextInput multiline value={reasonForVisit} maxLength={300}
    editable={!busy&&!confirmKey.current}
    accessibilityLabel="Optional private reason for consultation"
    placeholder="Brief reason, only if you wish" onChangeText={setReasonForVisit}
    style={style.reasonInput}/>
   <Text style={style.text}>Stored with your patient-care consent and encryption,
    not printed on the appointment slip or sent in notifications.</Text>
  </View>}
  {booking?<View style={{gap:10}}>
   <View style={style.confirmedBox}>
    <Text accessibilityRole="header" style={style.confirmedTitle}>
     Confirmed booking: {booking.bookingId}</Text>
    <Text style={style.text}>Payment due at center. Your consultation slip is ready below.</Text>
   </View>
   <NativeConsultationContribution bookingRef={booking.bookingRef}/>
   <NativeAppointmentDocuments bookingRef={booking.bookingRef} bookingStatus={booking.bookingStatus}/>
  </View>:
   uncertain?<View style={{gap:8}}>
    <Text style={style.text}>
     The original action may have succeeded. Check it before making another request.
    </Text>
    <Pressable accessibilityRole="button" disabled={busy}
     style={[style.button,busy&&{opacity:0.5}]}
     onPress={()=>void recover()}>
     <Text style={style.buttonText}>Check original request status</Text>
    </Pressable>
   </View>:
   p.reschedule?label(busy?"Checking…":"Accept fee and reschedule",()=>void reschedule()):
   hold?(review?<View style={{gap:8}}>
    <Text accessibilityRole="header" style={style.heading}>Review appointment</Text>
    <Text style={style.text}>Doctor: {p.doctorName}</Text>
    <Text style={style.text}>Center: {p.centerName}</Text>
    <Text style={style.text}>Date and time: {new Date(p.startAt).toLocaleString(
     "en-IN",{timeZone:p.timeZone,dateStyle:"medium",timeStyle:"short"})}</Text>
    <Text style={style.text}>Approved consultation fee:
     ₹{(Number(hold.consultationFeeMinor)/100).toFixed(2)}.
     Your patient share depends on the real assistance policy.</Text>
    <Text accessibilityLiveRegion="polite" style={style.text}>Reserved until {new Date(hold.expiresAt).toLocaleString("en-IN")} — not yet booked.</Text>
    <Text style={style.heading}>Foundation assistance &amp; patient amount</Text>
    <NativeConsultationContribution holdRef={hold.holdRef}/>
    <Text style={style.text}>Optional private reason:
     {reasonForVisit.trim()?" Included with this consultation":" Not provided"}</Text>
    {label("Confirm appointment — pay at center",()=>void confirm())}
    {label("Back to edit the reason",()=>setReview(false))}

   </View>:label("Review appointment & fee",()=>setReview(true))):
   hasToken===false?(
    <View style={style.inlineAuthBox}>
     <View style={style.authTabRow}>
      <Pressable accessibilityRole="tab" accessibilityState={{selected:authMode==="signin"}}
       style={[style.authTab,authMode==="signin"&&style.authTabActive]}
       onPress={()=>setAuthMode("signin")}>
       <Text style={[style.authTabText,authMode==="signin"&&style.authTabTextActive]}>Sign In</Text>
      </Pressable>
      <Pressable accessibilityRole="tab" accessibilityState={{selected:authMode==="signup"}}
       style={[style.authTab,authMode==="signup"&&style.authTabActive]}
       onPress={()=>setAuthMode("signup")}>
       <Text style={[style.authTabText,authMode==="signup"&&style.authTabTextActive]}>New Patient Signup</Text>
      </Pressable>
     </View>
     {authMode==="signin"?(
      <View style={{gap:8}}>
       <TextInput style={style.authInput} placeholder="Mobile number or email" placeholderTextColor="#94A3B8"
        autoCapitalize="none" value={authId} onChangeText={setAuthId}/>
       <TextInput style={style.authInput} placeholder="Password" placeholderTextColor="#94A3B8"
        secureTextEntry autoCapitalize="none" value={authPwd} onChangeText={setAuthPwd}/>
       <Pressable accessibilityRole="button" disabled={authBusy||!authId.trim()||!authPwd}
        style={[style.button,(authBusy||!authId.trim()||!authPwd)&&{opacity:0.5}]}
        onPress={()=>void inlineSignIn()}>
        <Text style={style.buttonText}>{authBusy?"Signing in…":"Sign In & Continue Booking"}</Text>
       </Pressable>
      </View>
     ):(
      <View style={{gap:8}}>
       <View style={[style.nameRow,isTiny&&{flexDirection:"column"}]}>
        <TextInput style={[style.authInput,{flex:1}]} placeholder="First name *" placeholderTextColor="#94A3B8" value={sFirst} onChangeText={setSFirst}/>
        <TextInput style={[style.authInput,{flex:1}]} placeholder="Last name *" placeholderTextColor="#94A3B8" value={sLast} onChangeText={setSLast}/>
       </View>
       <TextInput style={style.authInput} placeholder="10-digit mobile *" placeholderTextColor="#94A3B8"
        keyboardType="number-pad" maxLength={10} value={sMobile}
        onChangeText={v=>{setSMobile(v);setSRequestedMobile("");setSCode("");}}/>
       <TextInput style={style.authInput} placeholder="Email (optional)" placeholderTextColor="#94A3B8"
        autoCapitalize="none" value={sEmail} onChangeText={setSEmail}/>
       <TextInput style={style.authInput} placeholder="Password (min 8 chars) *" placeholderTextColor="#94A3B8"
        secureTextEntry autoCapitalize="none" value={sPwd} onChangeText={setSPwd}/>
       <Pressable accessibilityRole="button" disabled={authBusy||!/^[6-9][0-9]{9}$/.test(sMobile.trim())}
        style={[style.outlineBtn,(authBusy||!/^[6-9][0-9]{9}$/.test(sMobile.trim()))&&{opacity:0.5}]}
        onPress={()=>void inlineRequestCode()}>
        <Text style={style.outlineBtnText}>Send Verification Code</Text>
       </Pressable>
       {sRequestedMobile===sMobile.trim()&&(
        <TextInput style={style.authInput} placeholder="Enter verification code *" placeholderTextColor="#94A3B8"
         keyboardType="number-pad" maxLength={10} value={sCode} onChangeText={setSCode}/>
       )}
       <Pressable accessibilityRole="checkbox" accessibilityState={{checked:sConsent}}
        onPress={()=>setSConsent(v=>!v)} style={style.consentToggle}>
        <Text style={style.text}>{sConsent?"☑":"☐"} I accept CareGanga Patient-Care Consent</Text>
       </Pressable>
       <Pressable accessibilityRole="button"
        disabled={authBusy||sFirst.trim().length<2||!sLast.trim()||!/^[6-9][0-9]{9}$/.test(sMobile.trim())||sPwd.length<8||sRequestedMobile!==sMobile.trim()||!/^\d{4,10}$/.test(sCode)||!sConsent}
        style={[style.button,(authBusy||sFirst.trim().length<2||!sLast.trim()||!/^[6-9][0-9]{9}$/.test(sMobile.trim())||sPwd.length<8||sRequestedMobile!==sMobile.trim()||!/^\d{4,10}$/.test(sCode)||!sConsent)&&{opacity:0.5}]}
        onPress={()=>void inlineSignup()}>
        <Text style={style.buttonText}>{authBusy?"Creating account…":"Create Account & Continue"}</Text>
       </Pressable>
      </View>
     )}
    </View>
   ):
   label(busy?"Checking…":"Reserve consultation time",()=>void reserve())}
  {hold&&!booking&&!uncertain&&label("Check current reservation status",()=>void recover())}
  {!booking&&!uncertain&&!hold&&!p.reschedule&&<> 
  {p.onPatientProfile&&label("Sign in or complete patient registration",p.onPatientProfile)}
  <Pressable accessibilityRole="button" accessibilityState={{expanded:staffExpanded}} onPress={()=>setStaffExpanded(v=>!v)} style={style.secondary}>
   <Text style={style.heading}>{staffExpanded?"Hide reception booking help":"Need help booking at reception?"}</Text>
  </Pressable>
  {staffExpanded&&<>
  <Text style={style.text}>At this healthcare center, you can choose to have
   assigned reception staff book one consultation using a patient-issued code.</Text>
  <Pressable accessibilityRole="button" disabled={staffBusy}
   style={[style.button,staffBusy&&{opacity:0.5}]}
   onPress={()=>void authorizeCenterStaff()}>
   <Text style={style.buttonText}>
    {staffBusy?"Checking…":"Give center one-time booking permission"}</Text>
  </Pressable>
  {!!staffMessage&&<Text accessibilityRole="alert" style={style.text}>{staffMessage}</Text>}
  {staffCode&&staffCode.centerRef===p.centerRef&&
   <Text selectable style={style.text}>Show your Virtual Patient ID
   and code {staffCode.authorizationCode} only to assigned staff at this center.
   Expires {new Date(staffCode.expiresAt).toLocaleTimeString("en-IN")}.</Text>}
  </>}
  </>}
 </View>;
}
const style=StyleSheet.create({
 box:{padding:12,gap:8,borderWidth:1,borderColor:"#E2E8F0",borderRadius:12,
 backgroundColor:"#FFFFFF"},
 text:{fontSize:13,color:"#1E293B",lineHeight:18},
 heading:{fontSize:15,fontWeight:"700",color:"#0A4D26"},
 confirmedBox:{backgroundColor:"#EAF7EE",borderWidth:1,borderColor:"#C3E6CB",borderRadius:10,padding:12,gap:4},
 confirmedTitle:{fontSize:15,fontWeight:"800",color:"#0A4D26"},
 inlineAuthBox:{backgroundColor:"#F4F8F5",borderWidth:1,borderColor:"#C3E6CB",borderRadius:10,padding:12,gap:10},
 authTabRow:{flexDirection:"row",gap:8},
 authTab:{flex:1,minHeight:40,borderRadius:8,borderWidth:1,borderColor:"#CBD5E1",backgroundColor:"#FFFFFF",alignItems:"center",justifyContent:"center",paddingHorizontal:8},
 authTabActive:{backgroundColor:"#0A5C2B",borderColor:"#0A5C2B"},
 authTabText:{fontSize:12.5,fontWeight:"700",color:"#334155",textAlign:"center"},
 authTabTextActive:{color:"#FFFFFF"},
 nameRow:{flexDirection:"row",gap:8},
 authInput:{minHeight:44,borderWidth:1,borderColor:"#CBD5E1",borderRadius:8,backgroundColor:"#FFFFFF",paddingHorizontal:12,color:"#0F172A",fontSize:13.5},
 outlineBtn:{minHeight:42,borderRadius:8,borderWidth:1,borderColor:"#0A5C2B",backgroundColor:"#FFFFFF",alignItems:"center",justifyContent:"center",paddingHorizontal:12},
 outlineBtnText:{fontSize:13,fontWeight:"700",color:"#0A5C2B",textAlign:"center"},
 consentToggle:{paddingVertical:4},
 secondary:{minHeight:44,justifyContent:"center",padding:8},
 reasonInput:{minHeight:64,padding:10,borderRadius:8,borderWidth:1,
  borderColor:"#CBD5E1",color:"#0F172A",textAlignVertical:"top",backgroundColor:"#FFFFFF"},
 button:{minHeight:44,backgroundColor:"#0A5C2B",padding:12,borderRadius:8,
 alignItems:"center",justifyContent:"center"},
 buttonText:{fontSize:13,fontWeight:"700",color:"#FFFFFF",textAlign:"center"}
});
