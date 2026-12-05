"use client";
import { PatientDashboard } from "./patient-dashboard";
import { HistoryNavButtons } from "../health-network/history-nav-buttons";
import Link from "next/link";
import {useCallback,useEffect,useRef,useState} from "react";
import {
 Building2,
 CalendarCheck,
 CheckCircle2,
 Eye,
 EyeOff,
 FileText,
 FlaskConical,
 IdCard,
 Layers,
 Link2,
 Lock,
 LogIn,
 Monitor,
 Phone,
 Pill,
 ShieldCheck,
 ShieldPlus,
 TrendingUp,
 User,
 UserPlus,
 Users,
} from "lucide-react";
import {MyConsultationHistory} from "../appointments/my-consultation-history";
import {MyLabReports} from "../diagnostics/my-lab-reports";
import {PatientPrivateFilesPanel} from "./patient-private-files-panel";
import {PatientPartnerClaims} from "./patient-partner-claims";
import {PatientPrivateDetailsPanel} from "./patient-private-details-panel";
import authStyles from "./patient-portal-auth.module.css";
import dashStyles from "./patient-dashboard.module.css";

type Profile={virtualPatientId:string;firstName:string;lastName:string;
 dateOfBirth:string|null;profileStatus:string;version:number;canLinkAnotherAccount?:boolean;
 consentGranted:boolean;consentVersion:string|null};
type Consent={available:boolean;version:string|null;text:string|null};
type Contact={hasNumber:boolean;verified:boolean;providerConfigured:boolean;maskedContact:string|null};
type Verification={status:string;message?:string};
type ApiError={message?:string};
async function request<T>(path:string,method="GET",body?:Record<string,unknown>):Promise<T>{
 const response=await fetch("/api/patients/"+path,{method,cache:"no-store",
  headers:body?{"Content-Type":"application/json"}:undefined,
  body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(15000)});
 const data:unknown=await response.json().catch(()=>null);
 if(!response.ok){
  const msg=data&&typeof data==="object"&&"message" in data?
   (data as ApiError).message:null;
  throw Error(typeof msg==="string"?msg:"Patient information cannot be confirmed.");
 }
 return data as T;
}
export function PatientProfilePanel({returnTo=null}:{returnTo?:string|null}){
 const [loading,setLoading]=useState(true),[busy,setBusy]=useState(false);
 const [signedIn,setSignedIn]=useState(false);
 const [showPassword,setShowPassword]=useState(false);
 const [rememberMe,setRememberMe]=useState(true);
 const [forgotNotice,setForgotNotice]=useState(false);
 const [profile,setProfile]=useState<Profile|null>(null);
 const [policy,setPolicy]=useState<Consent>({available:false,version:null,text:null});
 const [identifier,setIdentifier]=useState(""),[password,setPassword]=useState("");
 const [signupMode,setSignupMode]=useState(false);
 const [signupFirst,setSignupFirst]=useState(""),[signupLast,setSignupLast]=useState("");
 const [signupMobile,setSignupMobile]=useState(""),[signupEmail,setSignupEmail]=useState("");
 const [signupPassword,setSignupPassword]=useState("");
 const [signupCode,setSignupCode]=useState("");
 const [signupRequestedMobile,setSignupRequestedMobile]=useState("");
 const [devOtpHint,setDevOtpHint]=useState<string|null>(null);
 const [first,setFirst]=useState(""),[last,setLast]=useState("");
 const [dob,setDob]=useState(""),[agree,setAgree]=useState(false);
 const [message,setMessage]=useState("");
 const [contact,setContact]=useState<Contact|null>(null);
 const [verificationCode,setVerificationCode]=useState("");
 const [identityProof,setIdentityProof]=useState<{verificationCode:string;expiresAt:string}|null>(null);
 const [claimDisplay,setClaimDisplay]=useState(""),[claimCode,setClaimCode]=useState("");
 const [claimAgree,setClaimAgree]=useState(false);
 const [secondLogin,setSecondLogin]=useState("");
 const [secondCode,setSecondCode]=useState<{authorizationCode:string;expiresAt:string}|null>(null);
 const [secondAcceptCode,setSecondAcceptCode]=useState("");
 const [secondConfirmed,setSecondConfirmed]=useState(false);
 const pendingRegistration=useRef<{digest:string;key:string}|null>(null);
 const signupCommand=useRef<{digest:string;key:string}|null>(null);
 const clearPrivate=useCallback(()=>{
  setSignedIn(false);setProfile(null);setContact(null);setIdentityProof(null);
  setFirst("");setLast("");setDob("");setAgree(false);setPassword("");
  setVerificationCode("");setClaimDisplay("");setClaimCode("");setClaimAgree(false);
  setSecondLogin("");setSecondCode(null);setSecondAcceptCode("");setSecondConfirmed(false);
  pendingRegistration.current=null;
 },[]);
 const refresh=useCallback(async()=>{
  try{
   const response=await fetch("/api/patients/me",{cache:"no-store",signal:AbortSignal.timeout(15000)});
   if(response.status===401){clearPrivate();return false;}
   if(!response.ok&&response.status!==404)throw Error("Your patient profile could not be checked. Try again.");
   const status=await request<Contact>("mobile/status");
   if(!status||typeof status.verified!=="boolean"||typeof status.hasNumber!=="boolean"||typeof status.providerConfigured!=="boolean")
    throw Error("Your account contact status could not be confirmed.");
   if(response.status===404){clearPrivate();setContact(status);setSignedIn(true);return true;}
   const current=await response.json() as Profile;
   if(!current||typeof current.virtualPatientId!=="string"||!current.virtualPatientId||
    typeof current.firstName!=="string"||typeof current.lastName!=="string"||
    !["PROVISIONAL","VERIFIED"].includes(current.profileStatus)||
    !Number.isSafeInteger(current.version)||typeof current.consentGranted!=="boolean")
    throw Error("Your patient profile could not be confirmed.");
   setContact(status);setSignedIn(true);setProfile(current);
   if(current.profileStatus!=="PROVISIONAL")setIdentityProof(null);
   setFirst(current.firstName);setLast(current.lastName);setDob(current.dateOfBirth??"");
   return true;
  }catch(e){clearPrivate();throw e;}
 },[clearPrivate]);
 useEffect(()=>{
  let active=true;
  void Promise.all([request<Consent>("policy"),refresh()])
   .then(([p])=>{if(active)setPolicy(p);})
   .catch(e=>{if(active)setMessage(e instanceof Error?e.message:
    "Patient information is unavailable.");})
   .finally(()=>{if(active)setLoading(false);});
  return()=>{active=false;};
 },[refresh]);
 async function act(work:()=>Promise<void>){
  if(busy)return;
  setBusy(true);setMessage("");
  try{await work();}
  catch(e){setMessage(e instanceof Error?e.message:"The result could not be confirmed.");}
  finally{setBusy(false);}
 }
 async function requestSignupCode(){
  await act(async()=>{
   const mobile=signupMobile.trim();
   if(!/^[6-9][0-9]{9}$/.test(mobile))
    throw Error("Enter a valid 10-digit Indian mobile number.");
   const result=await request<{status:string;message?:string;devOtpHint?:string}>("signup/start","POST",{mobile});
   if(result.status!=="CODE_REQUESTED_UNCONFIRMED_DELIVERY")
    throw Error("The code request could not be confirmed. Please retry.");
   setSignupRequestedMobile(mobile);
   setDevOtpHint(result.devOtpHint??null);
   setMessage(result.devOtpHint?`Verification code ready (Dev OTP: ${result.devOtpHint}). Enter it below to create your account.`:"A mobile verification code was requested. Delivery is not guaranteed. Enter the received code before creating an account.");
  });
 }
 function redirectIfReturning(){
  if(!returnTo)return false;
  const target=returnTo.includes("step=")?returnTo:returnTo+(returnTo.includes("?")?"&":"?")+"step=patient";
  window.location.assign(target);
  return true;
 }
 async function createAccount(){
  await act(async()=>{
   const payload={firstName:signupFirst.trim(),lastName:signupLast.trim(),
    mobile:signupMobile.trim(),email:signupEmail.trim()||null,
    password:signupPassword,code:signupCode.trim()};
   const signature=JSON.stringify(payload);
   if(signupCommand.current?.digest!==signature)
    signupCommand.current={digest:signature,key:crypto.randomUUID()};
   const result=await request<{status:string;nextStep:string}>("signup","POST",{
    requestKey:signupCommand.current.key,...payload
   });
   if(result.status!=="ACCOUNT_CREATED")
    throw Error("Your account could not be confirmed. Please check the original request.");
   const loginId=payload.email||payload.mobile;
   const loginPwd=payload.password;
   signupCommand.current=null;setSignupPassword("");setSignupCode("");setPassword("");setDevOtpHint(null);
   setIdentifier(loginId);setSignupMode(false);
   try{
    const signed=await request<{signedIn:boolean}>("login","POST",{identifier:loginId,password:loginPwd});
    if(signed?.signedIn===true&&await refresh()){
     window.dispatchEvent(new Event("cg-patient-auth-changed"));
     if(redirectIfReturning())return;
     setMessage("Your CareGanga patient account was created and signed in.");
     return;
    }
   }catch{}
   setMessage("Your CareGanga account was created with a verified contact number. Sign in using your email (if provided) or your own mobile login and password.");
  });
 }
 async function login(){
  await act(async()=>{
   const result=await request<{signedIn:boolean}>("login","POST",{identifier,password});
   setPassword("");pendingRegistration.current=null;
   if(result?.signedIn!==true||!await refresh())throw Error("Sign-in could not be confirmed. Please try again.");
   window.dispatchEvent(new Event("cg-patient-auth-changed"));
   if(redirectIfReturning())return;
   setMessage("Signed in. Your private patient information is available.");
  });
 }
 async function logout(){
  await act(async()=>{
   try{
    const result=await request<{signedOut:boolean}>("logout","POST");
    if(result?.signedOut!==true)throw Error("Sign-out could not be confirmed. Close this page if using a shared device.");
   }finally{clearPrivate();window.dispatchEvent(new Event("cg-patient-auth-changed"));}
   setMessage("Signed out of your patient profile.");
  });
 }
 async function startVerification(){
  await act(async()=>{
   const result=await request<Verification>("mobile/start","POST",{});
   setMessage(result.status==="ALREADY_VERIFIED"?"Your mobile contact is verified.":
    result.status==="CODE_REQUESTED_UNCONFIRMED_DELIVERY"?
    "A verification code was requested. Delivery is not guaranteed; check your phone.":
    "The verification request outcome is uncertain. Check before retrying.");
   await refresh();
  });
 }
 async function confirmVerification(){
  await act(async()=>{
   if(!/^\d{4,10}$/.test(verificationCode))
    throw Error("Enter the verification code received on your phone.");
   const result=await request<Verification>("mobile/confirm","POST",{code:verificationCode});
   if(result.status!=="VERIFIED"){
    setMessage(result.status==="NOT_VERIFIED"?
     "That code could not be verified. Check the code and try again.":
     "Verification status is uncertain. Check current contact status before retrying.");
    return;
   }
   setVerificationCode("");if(!await refresh())throw Error("Sign in again to check your contact status.");
   setMessage("Your account mobile contact is verified.");
  });
 }
 async function register(){
  await act(async()=>{
   const payload={firstName:first,lastName:last,
    dateOfBirth:dob||null,consentVersion:policy.version,consentAccepted:agree};
   const digest=JSON.stringify(payload);
   if(pendingRegistration.current?.digest!==digest)
    pendingRegistration.current={digest,key:crypto.randomUUID()};
   const result=await request<Profile>("registration","POST",{
    requestKey:pendingRegistration.current.key,...payload
   });
   pendingRegistration.current=null;setProfile(result);
   window.dispatchEvent(new Event("cg-patient-auth-changed"));
   setMessage("Your CareGanga patient profile has been created.");
  });
 }
 async function save(){
  if(!profile)return;
  await act(async()=>{
   const result=await request<Profile>("me","PATCH",{
    expectedVersion:profile.version,firstName:first,lastName:last,
    dateOfBirth:dob||null
   });
   setProfile(result);
   window.dispatchEvent(new Event("cg-patient-auth-changed"));
   setMessage("Your patient profile was updated.");
  });
 }
 async function changeConsent(granted:boolean){
  if(!profile)return;
  await act(async()=>{
   const result=await request<Profile>("me/consent","POST",{
    expectedVersion:profile.version,granted,
    consentVersion:granted?policy.version:profile.consentVersion
   });
   setProfile(result);
   setMessage(granted?"Your consent is recorded.":"Your consent withdrawal is recorded.");
  });
 }
 async function claimClinicIntake(){
  await act(async()=>{
   const contactReady=Boolean(contact?.verified||!contact?.providerConfigured);
   if(!policy.available||!claimAgree||!contactReady)
    throw Error("Accept the patient-care consent to claim your patient record.");
   const current=await request<Profile>("me/claim-intake","POST",{
    virtualPatientId:claimDisplay,claimCode,
    consentAccepted:claimAgree,consentVersion:policy.version});
   setProfile(current);setFirst(current.firstName);setLast(current.lastName);
   setDob(current.dateOfBirth??"");setClaimCode("");setClaimAgree(false);
   window.dispatchEvent(new Event("cg-patient-auth-changed"));
   setMessage("Your clinic-created patient record is now linked to your own verified account.");
  });
 }
 async function issueSecondLoginLink(){
  await act(async()=>{
   if(!profile?.canLinkAnotherAccount||!profile.consentGranted)
    throw Error("Your current verified patient account cannot issue a second-login link.");
   const data=await request<{authorizationCode:string;expiresAt:string}>(
    "me/second-account-link-code","POST",{
     recipientIdentifier:secondLogin.trim(),personallyConfirmed:true});
   setSecondCode(data);
   setMessage("A one-time code was issued only for the specific second account login. Share it privately, not by public message.");
  });
 }
 async function acceptSecondLoginLink(){
  await act(async()=>{
   const contactReady=Boolean(contact?.verified||!contact?.providerConfigured);
   if(!secondConfirmed||!contactReady)
    throw Error("Confirm this is your patient identity before linking.");
   const linked=await request<Profile>("me/accept-second-account","POST",{
    authorizationCode:secondAcceptCode.trim().toUpperCase(),
    personallyConfirmed:secondConfirmed});
   setProfile(linked);setFirst(linked.firstName);setLast(linked.lastName);
   setDob(linked.dateOfBirth??"");setSecondAcceptCode("");setSecondConfirmed(false);
   window.dispatchEvent(new Event("cg-patient-auth-changed"));
   setMessage("Your other personal login was linked to your existing verified patient profile. Staff permissions have not changed.");
  });
 }
 async function issueIdentityProof(){
  await act(async()=>{
   const result=await request<{verificationCode:string;expiresAt:string}>(
    "me/identity-verification","POST",{});
   setIdentityProof(result);
   setMessage("Show this one-time code with a valid identity document to assigned healthcare-center staff. The code expires in 15 minutes.");
  });
 }
 if(!loading&&!signedIn){
  return (
   <div className={authStyles.portalShell}>
    {/* Left Half: Emerald Hero + Golden S-Curve Wave */}
    <section className={authStyles.leftHero} aria-label="CareGanga Patient Health Portal">
     <svg className={authStyles.waveSvg} viewBox="0 0 80 600" preserveAspectRatio="none" aria-hidden="true">
      <defs>
       <linearGradient id="cgGoldWave" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stopColor="#EAB308"/>
        <stop offset="50%" stopColor="#FDE047"/>
        <stop offset="100%" stopColor="#CA8A04"/>
       </linearGradient>
      </defs>
      <path d="M 80 0 C 30 160 65 420 12 600 L 80 600 Z" fill="#E6F4EA"/>
      <path d="M 74 0 C 24 160 59 420 6 600" fill="none" stroke="url(#cgGoldWave)" strokeWidth="6"/>
     </svg>

     <div className={authStyles.leftTop}>
      <div className={authStyles.brandHeader}>
       <div className={authStyles.brandLogoWrap}>
        <img src="/careganga-mark.webp" alt="CareGanga Foundation" className={authStyles.brandMark}/>
        <div className={authStyles.brandName}>
         <strong>CareGanga</strong>
         <span>FOUNDATION · Health · Service · Humanity</span>
        </div>
       </div>
       <span className={authStyles.brandDivider} aria-hidden="true"/>
       <div className={authStyles.brandTagline}>
        <strong>Integrated Healthcare Assistance</strong>
        <span>Book · Consult · Test · Treat · Buy · Care — All in One Platform</span>
       </div>
      </div>

      <div>
       <h1 className={authStyles.heroHeadline}>
        Patient <span className={authStyles.heroGold}>Health Portal</span>
       </h1>
       <p className={authStyles.heroSub}>
        Create your CareGanga Patient Account or Sign In to book verified doctors, track appointments &amp; access foundation contributions.
       </p>
      </div>

      <div className={authStyles.featureGrid}>
       <div className={authStyles.featureTile}>
        <CalendarCheck size={20} aria-hidden="true"/>
        <span>Appointments</span>
       </div>
       <div className={authStyles.featureTile}>
        <Users size={20} aria-hidden="true"/>
        <span>Verified Doctors</span>
       </div>
       <div className={authStyles.featureTile}>
        <FlaskConical size={20} aria-hidden="true"/>
        <span>Lab &amp; Diagnostics</span>
       </div>
       <div className={authStyles.featureTile}>
        <Pill size={20} aria-hidden="true"/>
        <span>Pharmacy Orders</span>
       </div>
       <div className={authStyles.featureTile}>
        <TrendingUp size={20} aria-hidden="true"/>
        <span>Foundation Support</span>
       </div>
       <div className={authStyles.featureTile}>
        <FileText size={20} aria-hidden="true"/>
        <span>Health Records</span>
       </div>
      </div>
     </div>

     <div className={authStyles.clinicBackdrop}>
      <img src="/images/health-network-clinic.webp" alt="CareGanga Partner Healthcare Center" className={authStyles.clinicImg}/>
     </div>
    </section>

    {/* Right Half: Floating White Sign-In & Create Account Card */}
    <section className={authStyles.rightPane} aria-label="Patient Sign In and Registration">
     <div className={authStyles.authCard}>
      {returnTo&&(
       <div className={authStyles.returnBanner}>
        <span>Continue your selected appointment</span>
        <Link href={returnTo} className={authStyles.returnLink}>← Return</Link>
       </div>
      )}

      <div className={authStyles.cardHeader}>
       <HistoryNavButtons fallbackBackHref="/health-network" />
       <div className={authStyles.cardIconBox} aria-hidden="true">
        <ShieldPlus size={22}/>
       </div>
       <div>
        <h2 className={authStyles.cardTitle}>
         {signupMode?"Create Patient Account":"Patient Login"}
        </h2>
        <p className={authStyles.cardSubtitle}>CareGanga Private Patient Health Portal</p>
       </div>
      </div>

      <div className={authStyles.modeTabs} role="tablist" aria-label="Account mode">
       <button
        type="button"
        role="tab"
        aria-selected={!signupMode}
        className={!signupMode?authStyles.modeTabActive:authStyles.modeTabInactive}
        onClick={()=>{setSignupMode(false);setMessage("");setForgotNotice(false);}}
       >
        Sign In
       </button>
       <button
        type="button"
        role="tab"
        aria-selected={signupMode}
        className={signupMode?authStyles.modeTabActive:authStyles.modeTabInactive}
        onClick={()=>{setSignupMode(true);setMessage("");setForgotNotice(false);}}
       >
        Create Account
       </button>
      </div>

      {!!message&&(
       <p
        role="alert"
        aria-live="polite"
        className={message.includes("created")||message.includes("requested")||message.includes("Signed")?authStyles.statusSuccess:authStyles.statusMsg}
       >
        {message}
       </p>
      )}

      {signupMode?(
       <form
        className={authStyles.formStack}
        onSubmit={e=>{e.preventDefault();void createAccount();}}
       >
        <div className={authStyles.formGrid2}>
         <div className={authStyles.field}>
          <label className={authStyles.fieldLabel} htmlFor="cg-signup-first">
           <span>First Name</span><span className={authStyles.reqStar}>*</span>
          </label>
          <input
           id="cg-signup-first"
           className={authStyles.compactInput}
           required
           value={signupFirst}
           maxLength={100}
           autoComplete="given-name"
           placeholder="Enter first name"
           onChange={e=>setSignupFirst(e.target.value)}
          />
         </div>

         <div className={authStyles.field}>
          <label className={authStyles.fieldLabel} htmlFor="cg-signup-last">
           <span>Last Name</span><span className={authStyles.reqStar}>*</span>
          </label>
          <input
           id="cg-signup-last"
           className={authStyles.compactInput}
           required
           value={signupLast}
           maxLength={100}
           autoComplete="family-name"
           placeholder="Enter last name"
           onChange={e=>setSignupLast(e.target.value)}
          />
         </div>
        </div>

        <div className={authStyles.field}>
         <label className={authStyles.fieldLabel} htmlFor="cg-signup-mobile">
          <Phone size={12} className={authStyles.icoGreen} aria-hidden="true"/>
          <span>Registered Mobile Number (10 digits)</span><span className={authStyles.reqStar}>*</span>
         </label>
         <div className={authStyles.inputWrap}>
          <input
           id="cg-signup-mobile"
           className={authStyles.compactInput}
           required
           inputMode="numeric"
           pattern="[6-9][0-9]{9}"
           value={signupMobile}
           maxLength={10}
           autoComplete="tel"
           placeholder="10-digit mobile number"
           onChange={e=>{setSignupMobile(e.target.value);setSignupRequestedMobile("");setSignupCode("");}}
          />
          <button
           type="button"
           className={authStyles.sendCodeBtn}
           disabled={busy||!/^[6-9][0-9]{9}$/.test(signupMobile)}
           onClick={()=>void requestSignupCode()}
          >
           {busy?"Sending…":signupRequestedMobile===signupMobile.trim()?"Resend":"Send Code"}
          </button>
         </div>
        </div>

        {!!signupRequestedMobile&&signupRequestedMobile===signupMobile.trim()&&(
         <div className={authStyles.field}>
          <label className={authStyles.fieldLabel} htmlFor="cg-signup-otp" style={{justifyContent:"space-between",width:"100%"}}>
           <span>Verification Code Received (OTP) <span className={authStyles.reqStar}>*</span></span>
           {devOtpHint&&<span style={{background:"#FEF9C3",color:"#713F12",padding:"1px 7px",borderRadius:999,fontSize:"0.68rem",fontWeight:800}}>Dev OTP: {devOtpHint}</span>}
          </label>
          <input
           id="cg-signup-otp"
           className={authStyles.compactInput}
           type="text"
           required
           inputMode="numeric"
           pattern="[0-9]{4,10}"
           maxLength={10}
           autoComplete="one-time-code"
           placeholder="Enter OTP code"
           value={signupCode}
           onChange={e=>setSignupCode(e.target.value)}
          />
         </div>
        )}

        <div className={authStyles.formGrid2}>
         <div className={authStyles.field}>
          <label className={authStyles.fieldLabel} htmlFor="cg-signup-email">
           <span>Email (optional)</span>
          </label>
          <input
           id="cg-signup-email"
           className={authStyles.compactInput}
           type="email"
           value={signupEmail}
           maxLength={254}
           autoComplete="email"
           placeholder="Enter email"
           onChange={e=>setSignupEmail(e.target.value)}
          />
         </div>

         <div className={authStyles.field}>
          <label className={authStyles.fieldLabel} htmlFor="cg-signup-pass">
           <span>Password (min 8 chars)</span><span className={authStyles.reqStar}>*</span>
          </label>
          <div className={authStyles.inputWrap}>
           <input
            id="cg-signup-pass"
            className={authStyles.compactInput}
            style={{paddingRight:34}}
            type={showPassword?"text":"password"}
            required
            minLength={8}
            maxLength={1024}
            autoComplete="new-password"
            placeholder="Choose password"
            value={signupPassword}
            onChange={e=>setSignupPassword(e.target.value)}
           />
           <button
            type="button"
            className={authStyles.eyeBtn}
            aria-label={showPassword?"Hide password":"Show password"}
            onClick={()=>setShowPassword(v=>!v)}
           >
            {showPassword?<EyeOff size={15}/>:<Eye size={15}/>}
           </button>
          </div>
         </div>
        </div>

        <button
         type="submit"
         className={authStyles.primaryCta}
         disabled={busy||!signupFirst.trim()||!signupLast.trim()||
          !/^[6-9][0-9]{9}$/.test(signupMobile)||signupPassword.length<8||
          signupRequestedMobile!==signupMobile.trim()||!/^[0-9]{4,10}$/.test(signupCode)}
        >
         <UserPlus size={16} aria-hidden="true"/>
         <span>{busy?"Creating Account…":"Create Patient Account"}</span>
        </button>

        <button
         type="button"
         className={authStyles.switchLinkBtn}
         disabled={busy}
         onClick={()=>{setSignupPassword("");setSignupCode("");setSignupMode(false);}}
        >
         Already registered? Sign in
        </button>
       </form>
      ):(
       <form
        className={authStyles.formStack}
        onSubmit={e=>{e.preventDefault();void login();}}
       >
        <div className={authStyles.field}>
         <label className={authStyles.fieldLabel} htmlFor="cg-login-id">
          <Phone size={12} className={authStyles.icoGreen} aria-hidden="true"/>
          <span>Registered Mobile Number or Email</span><span className={authStyles.reqStar}>*</span>
         </label>
         <input
          id="cg-login-id"
          className={authStyles.compactInput}
          type="text"
          autoComplete="username"
          required
          value={identifier}
          placeholder="Enter 10-digit mobile number or email"
          onChange={e=>setIdentifier(e.target.value)}
          maxLength={254}
         />
        </div>

        <div className={authStyles.field}>
         <label className={authStyles.fieldLabel} htmlFor="cg-login-pass">
          <Lock size={12} className={authStyles.icoGreen} aria-hidden="true"/>
          <span>Password</span><span className={authStyles.reqStar}>*</span>
         </label>
         <div className={authStyles.inputWrap}>
          <input
           id="cg-login-pass"
           className={authStyles.compactInput}
           style={{paddingRight:34}}
           type={showPassword?"text":"password"}
           autoComplete="current-password"
           required
           placeholder="Enter password"
           value={password}
           onChange={e=>setPassword(e.target.value)}
          />
          <button
           type="button"
           className={authStyles.eyeBtn}
           aria-label={showPassword?"Hide password":"Show password"}
           onClick={()=>setShowPassword(v=>!v)}
          >
           {showPassword?<EyeOff size={15}/>:<Eye size={15}/>}
          </button>
         </div>
        </div>

        <div className={authStyles.optionsRow}>
         <label className={authStyles.rememberLabel}>
          <input
           type="checkbox"
           checked={rememberMe}
           onChange={e=>setRememberMe(e.target.checked)}
          />
          <span>Remember Me</span>
         </label>
         <button
          type="button"
          className={authStyles.forgotBtn}
          onClick={()=>setForgotNotice(v=>!v)}
         >
          Forgot Password?
         </button>
        </div>

        {forgotNotice&&(
         <p className={authStyles.statusSuccess} role="status">
          Password reset is managed by CareGanga Support or center reception. Please{" "}
          <Link href="/contact" style={{color:"#0B6E31",fontWeight:700}}>contact support</Link>{" "}
          if you cannot sign in.
         </p>
        )}

        <button
         disabled={busy||!identifier.trim()||!password}
         type="submit"
         className={authStyles.primaryCta}
        >
         <LogIn size={16} aria-hidden="true"/>
         <span>{busy?"Signing In…":"Sign In & Continue"}</span>
        </button>

        <button
         type="button"
         className={authStyles.switchLinkBtn}
         disabled={busy}
         onClick={()=>{setPassword("");setSignupMode(true);}}
        >
         New patient? Create a CareGanga account
        </button>
       </form>
      )}

      <div className={authStyles.trustStrip}>
       <div className={authStyles.trustItem}>
        <ShieldCheck size={16} className={authStyles.icoGreen} aria-hidden="true"/>
        <span>Secure Login</span>
       </div>
       <div className={authStyles.trustItem}>
        <Layers size={16} className={authStyles.icoGreen} aria-hidden="true"/>
        <span>Private Virtual ID</span>
       </div>
       <div className={authStyles.trustItem}>
        <Monitor size={16} className={authStyles.icoGreen} aria-hidden="true"/>
        <span>Patient Dashboard</span>
       </div>
      </div>
     </div>
    </section>
   </div>
  );
 }
 if(loading){
  return <section className="cg-public-section cg-health-patient-profile" style={{maxWidth:960,margin:"0 auto",padding:"18px 16px"}}>
   <p>Checking your current account…</p>
  </section>;
 }
 const contactReady=Boolean(contact?.verified||!contact?.providerConfigured);
 const identitySection=(
  <div style={{display:"grid",gap:16}}>
   {profile?(
    <div className={dashStyles.fgIdCard}>
     <div className={dashStyles.fgIdTop}>
      <div className={dashStyles.fgIdBrand}>
       <strong>CareGanga Foundation</strong>
       <span>Digital Virtual Patient ID Card</span>
      </div>
      <span className={dashStyles.fgIdStatusBadge}>
       <CheckCircle2 size={14} aria-hidden="true"/>
       <span>{profile.profileStatus==="PROVISIONAL"?"Contact Verified · Center ID Pending":"Verified Patient"}</span>
      </span>
     </div>
     <div className={dashStyles.fgIdBody}>
      <div className={dashStyles.fgIdMeta}>
       <h2 className={dashStyles.fgIdName}>{profile.firstName} {profile.lastName}</h2>
       <span className={dashStyles.fgIdVid}>{profile.virtualPatientId}</span>
       <p className={dashStyles.fgIdSub}>
        {contact?.maskedContact?`Registered Mobile: ${contact.maskedContact} · `:""}
        Patient-Care Consent: {profile.consentGranted?"Granted":"Withdrawn"}
       </p>
      </div>
      <div className={dashStyles.fgIdQrWrap} aria-label="Virtual Patient ID Badge">
       <IdCard size={56} color="#0A4D26" aria-hidden="true"/>
      </div>
     </div>
    </div>
   ):(
    <div className={dashStyles.fgEmptyBox}>
     <IdCard size={28} color="#0A5C2B" aria-hidden="true"/>
     <h3>No CareGanga Patient ID Card Yet</h3>
     <p>
      Create your CareGanga patient profile in the <strong>My Profile</strong> tab to generate your Virtual Patient ID (CGP-...), or claim an existing center-issued record below.
     </p>
    </div>
   )}

   {profile?.profileStatus==="PROVISIONAL"&&(
    <section aria-label="Verify your patient identity at a healthcare center" className={dashStyles.fgCard}>
     <div className={dashStyles.fgCardHead}>
      <h2 className={dashStyles.fgCardHeadTitle}>
       <ShieldCheck size={16} aria-hidden="true"/>
       <span>Verify Patient Identity at a Healthcare Center</span>
      </h2>
     </div>
     <div className={dashStyles.fgCardBody}>
      <p style={{margin:0,fontSize:"0.84rem",color:"#334155"}}>
       Visit an approved CareGanga healthcare center with an identity document and show an authorized receptionist your Virtual Patient ID and one-time code.
      </p>
      <div style={{display:"flex",flexWrap:"wrap",gap:10,alignItems:"center"}}>
       <button type="button" className={dashStyles.fgPrimaryBtn} disabled={busy||!profile.consentGranted}
        onClick={()=>void issueIdentityProof()}>
        {busy?"Checking…":"Get In-Person Verification Code"}
       </button>
       <button type="button" className={dashStyles.fgSecondaryBtn} disabled={busy}
        onClick={()=>void act(async()=>{if(!await refresh())throw Error("Sign in again to check your patient profile.");setMessage("Current identity status refreshed.");})}>
        Refresh Verification Status
       </button>
      </div>
      {identityProof&&(
       <div className={dashStyles.fgConsentBox} role="status">
        <p style={{margin:0,fontSize:"0.84rem"}}>
         Your one-time code: <strong style={{fontFamily:"monospace",letterSpacing:1,color:"#0A4D26"}}>{identityProof.verificationCode}</strong>
         <span> · Expires {new Date(identityProof.expiresAt).toLocaleTimeString("en-IN")}</span>
        </p>
       </div>
      )}
     </div>
    </section>
   )}

   {!profile&&(
    <div className={dashStyles.fgCards2Col}>
     <section aria-label="Claim your clinic-created patient record" className={dashStyles.fgCard}>
      <div className={dashStyles.fgCardHead}>
       <h2 className={dashStyles.fgCardHeadTitle}>
        <Building2 size={16} aria-hidden="true"/>
        <span>Already registered at a healthcare center?</span>
       </h2>
      </div>
      <div className={dashStyles.fgCardBody}>
       <p style={{margin:0,fontSize:"0.82rem",color:"#475569",lineHeight:1.45}}>
        If clinic staff created your provisional patient record, enter your Virtual Patient ID and the private one-time claim code they provided.
       </p>
       <form onSubmit={e=>{e.preventDefault();void claimClinicIntake();}} style={{display:"grid",gap:12}}>
        <div className={dashStyles.fgField}>
         <label className={dashStyles.fgLabel} htmlFor="cg-claim-vid">CareGanga Virtual Patient ID</label>
         <input id="cg-claim-vid" className={dashStyles.fgInput} type="text" required maxLength={20} value={claimDisplay}
          onChange={e=>setClaimDisplay(e.target.value.trim().toUpperCase())}
          placeholder="CGP-XXXXXXXXXXXXXXXX"/>
        </div>
        <div className={dashStyles.fgField}>
         <label className={dashStyles.fgLabel} htmlFor="cg-claim-code">One-time code from your healthcare center</label>
         <input id="cg-claim-code" className={dashStyles.fgInput} type="text" required maxLength={28} value={claimCode}
          onChange={e=>setClaimCode(e.target.value.trim().toUpperCase())}
          placeholder="CGC-XXXXXXXXXXXXXXXXXXXXXXXX"/>
        </div>
        {policy.available?(
         <div className={dashStyles.fgConsentBox}>
          <h3 className={dashStyles.fgConsentTitle}>
           <ShieldCheck size={15} aria-hidden="true"/>
           <span>Patient-care consent</span>
          </h3>
          <p className={dashStyles.fgConsentText}>{policy.text}</p>
          <label className={dashStyles.fgCheckboxLabel}>
           <input type="checkbox" checked={claimAgree} onChange={e=>setClaimAgree(e.target.checked)}/>
           <span>I accept the current patient-care consent and am the person verified at the center.</span>
          </label>
         </div>
        ):<p role="alert" style={{margin:0,fontSize:"0.82rem",color:"#b91c1c"}}>Approved patient-care consent is not configured.</p>}
        <button type="submit" className={dashStyles.fgPrimaryBtn} disabled={busy||!policy.available||!claimAgree||
         !contactReady||!/^CGP-[A-F0-9]{16}$/.test(claimDisplay)||
         !/^CGC-[A-F0-9]{24}$/.test(claimCode)}>
         Claim My Patient Record
        </button>
       </form>
      </div>
     </section>

     <section aria-label="Use approved second account for same verified patient" className={dashStyles.fgCard}>
      <div className={dashStyles.fgCardHead}>
       <h2 className={dashStyles.fgCardHeadTitle}>
        <Link2 size={16} aria-hidden="true"/>
        <span>Already have a profile under another login?</span>
       </h2>
      </div>
      <div className={dashStyles.fgCardBody}>
       <p style={{margin:0,fontSize:"0.82rem",color:"#475569",lineHeight:1.45}}>
        Sign in to your original verified patient account first and generate a recipient-specific one-time link code for this login.
       </p>
       <div className={dashStyles.fgField}>
        <label className={dashStyles.fgLabel} htmlFor="cg-second-code">One-time code from your original patient login</label>
        <input id="cg-second-code" className={dashStyles.fgInput} type="text" value={secondAcceptCode} maxLength={36}
         onChange={e=>setSecondAcceptCode(e.target.value.trim().toUpperCase())}
         placeholder="CGL-XXXXXXXXXXXXXXXXXXXXXXXXXXXXXXXX"/>
       </div>
       <label className={dashStyles.fgCheckboxLabel}>
        <input type="checkbox" checked={secondConfirmed} onChange={e=>setSecondConfirmed(e.target.checked)}/>
        <span>This second login belongs to me, the same individually verified patient; I understand this links my existing private patient records.</span>
       </label>
       <button type="button" className={dashStyles.fgPrimaryBtn} disabled={busy||!contactReady||!secondConfirmed||
        !/^CGL-[A-F0-9]{32}$/.test(secondAcceptCode)}
        onClick={()=>void acceptSecondLoginLink()}>
        Link This Second Personal Account
       </button>
      </div>
     </section>
    </div>
   )}

   {!profile&&contact?.providerConfigured&&!contact?.verified&&(
    <section aria-label="Verify registered account contact" className={dashStyles.fgCard}>
     <div className={dashStyles.fgCardHead}>
      <h2 className={dashStyles.fgCardHeadTitle}>
       <Phone size={16} aria-hidden="true"/>
       <span>Verify Your Account Mobile Contact</span>
      </h2>
     </div>
     <div className={dashStyles.fgCardBody}>
      <p style={{margin:0,fontSize:"0.82rem",color:"#475569"}}>
       A verification code will be sent to your account&apos;s saved contact{contact.maskedContact?" ending "+contact.maskedContact:""}.
      </p>
      <div style={{display:"flex",flexWrap:"wrap",gap:10,alignItems:"flex-end"}}>
       <button type="button" className={dashStyles.fgSecondaryBtn} disabled={busy} onClick={()=>void startVerification()}>
        Request Verification Code
       </button>
       <div className={dashStyles.fgField} style={{flex:"1 1 180px"}}>
        <label className={dashStyles.fgLabel} htmlFor="cg-verify-otp">One-time code</label>
        <input id="cg-verify-otp" className={dashStyles.fgInput} inputMode="numeric" autoComplete="one-time-code" value={verificationCode}
         onChange={e=>setVerificationCode(e.target.value)} maxLength={10} placeholder="Enter OTP"/>
       </div>
       <button type="button" className={dashStyles.fgPrimaryBtn} disabled={busy||!/^\d{4,10}$/.test(verificationCode)}
        onClick={()=>void confirmVerification()}>
        Verify Code
       </button>
      </div>
     </div>
    </section>
   )}

   {profile?.profileStatus==="VERIFIED"&&profile.consentGranted&&
    profile.canLinkAnotherAccount&&(
    <section aria-label="Link another personal account" className={dashStyles.fgCard}>
     <div className={dashStyles.fgCardHead}>
      <h2 className={dashStyles.fgCardHeadTitle}>
       <Link2 size={16} aria-hidden="true"/>
       <span>Use This Patient Profile from Another Account You Own</span>
      </h2>
     </div>
     <div className={dashStyles.fgCardBody}>
      <p style={{margin:0,fontSize:"0.82rem",color:"#475569"}}>
       Only link a second CareGanga login belonging to you, the same verified person. Enter its unique login email or mobile number.
      </p>
      <div className={dashStyles.fgField}>
       <label className={dashStyles.fgLabel} htmlFor="cg-second-login">Other personal account&apos;s login</label>
       <input id="cg-second-login" className={dashStyles.fgInput} type="text" maxLength={254} value={secondLogin}
        autoComplete="off" onChange={e=>{setSecondLogin(e.target.value);setSecondCode(null);}}
        placeholder="Second account's email or mobile"/>
      </div>
      <button type="button" className={dashStyles.fgPrimaryBtn} disabled={busy||secondLogin.trim().length<6}
       onClick={()=>void issueSecondLoginLink()}>
       Issue Private One-Time Link Code
      </button>
      {secondCode&&(
       <div className={dashStyles.fgConsentBox} role="status">
        <p style={{margin:0,fontSize:"0.82rem"}}>
         Only enter this code when signed in to that exact second account:{" "}
         <strong style={{fontFamily:"monospace",color:"#0A4D26"}}>{secondCode.authorizationCode}</strong>.
         Expires {new Date(secondCode.expiresAt).toLocaleTimeString("en-IN")}.
        </p>
       </div>
      )}
     </div>
    </section>
   )}
  </div>
 );
 const profileSection=(
  <div style={{display:"grid",gap:16}}>
   <section className={dashStyles.fgCard} aria-label="Personal information">
    <div className={dashStyles.fgCardHead}>
     <h2 className={dashStyles.fgCardHeadTitle}>
      <User size={16} aria-hidden="true"/>
      <span>Personal Information</span>
     </h2>
     {profile&&(
      <span style={{fontSize:"0.74rem",fontWeight:700,background:"rgba(255,255,255,0.16)",padding:"3px 10px",borderRadius:999}}>
       {profile.virtualPatientId}
      </span>
     )}
    </div>
    <form className={dashStyles.fgCardBody} onSubmit={e=>{e.preventDefault();void (profile?save():register());}}>
     <div className={dashStyles.fgFormGrid2}>
      <div className={dashStyles.fgField}>
       <label className={dashStyles.fgLabel} htmlFor="cg-prof-first">First Name *</label>
       <input id="cg-prof-first" className={dashStyles.fgInput} required value={first} maxLength={100}
        placeholder="Enter first name" onChange={e=>setFirst(e.target.value)}/>
      </div>
      <div className={dashStyles.fgField}>
       <label className={dashStyles.fgLabel} htmlFor="cg-prof-last">Last Name *</label>
       <input id="cg-prof-last" className={dashStyles.fgInput} required value={last} maxLength={100}
        placeholder="Enter last name" onChange={e=>setLast(e.target.value)}/>
      </div>
      <div className={dashStyles.fgField}>
       <label className={dashStyles.fgLabel} htmlFor="cg-prof-dob">Date of Birth (Optional)</label>
       <input id="cg-prof-dob" className={dashStyles.fgInput} type="date" value={dob}
        onChange={e=>setDob(e.target.value)} max={new Date().toISOString().slice(0,10)}/>
      </div>
      {contact?.maskedContact&&(
       <div className={dashStyles.fgField}>
        <label className={dashStyles.fgLabel} htmlFor="cg-prof-mobile">Registered Mobile</label>
        <input id="cg-prof-mobile" className={dashStyles.fgInput} type="text" value={contact.maskedContact} disabled
         style={{background:"#f8fafc",color:"#475569"}}/>
       </div>
      )}
     </div>
     {!profile&&(
      <div className={dashStyles.fgConsentBox}>
       <h3 className={dashStyles.fgConsentTitle}>
        <ShieldCheck size={15} aria-hidden="true"/>
        <span>Patient-care consent</span>
       </h3>
       {policy.available?(
        <>
         <p className={dashStyles.fgConsentText}>{policy.text}</p>
         <label className={dashStyles.fgCheckboxLabel}>
          <input type="checkbox" checked={agree} onChange={e=>setAgree(e.target.checked)}/>
          <span>I have read and agree to the patient-care consent above.</span>
         </label>
        </>
       ):(
        <p role="alert" style={{margin:0,fontSize:"0.82rem",color:"#b91c1c"}}>
         Approved patient-consent text is not configured. Registration is temporarily unavailable.
        </p>
       )}
      </div>
     )}
     <div>
      <button type="submit" className={dashStyles.fgPrimaryBtn}
       disabled={busy||(!profile&&(!policy.available||!agree||!contactReady))}>
       {busy?"Saving…":profile?"Save Patient Details":"Create My Patient Profile"}
      </button>
     </div>
    </form>
   </section>
   {profile&&(
    <section aria-label="Manage patient-care consent" className={dashStyles.fgCard}>
     <div className={dashStyles.fgCardHead}>
      <h2 className={dashStyles.fgCardHeadTitle}>
       <ShieldCheck size={16} aria-hidden="true"/>
       <span>Patient-Care Consent</span>
      </h2>
     </div>
     <div className={dashStyles.fgCardBody}>
      <div className={dashStyles.fgConsentBox}>
       <p style={{margin:0,fontSize:"0.82rem",color:"#334155"}}>
        You can withdraw your permission for new patient-care information sharing at any time. Past legally retained records remain protected.
       </p>
       {!profile.consentGranted&&policy.available&&(
        <p className={dashStyles.fgConsentText}>{policy.text}</p>
       )}
      </div>
      <div>
       <button type="button" className={profile.consentGranted?dashStyles.fgSecondaryBtn:dashStyles.fgPrimaryBtn}
        disabled={busy||(!policy.available&&!profile.consentGranted)}
        onClick={()=>void changeConsent(!profile.consentGranted)}>
        {profile.consentGranted?"Withdraw Patient-Care Consent":"Grant Patient-Care Consent"}
       </button>
      </div>
     </div>
    </section>
   )}
  </div>
 );
 return <PatientDashboard
  returnTo={returnTo}
  profile={profile}
  maskedMobile={contact?.maskedContact??null}
  message={message}
  onLogout={()=>void logout()}
  profileSection={profileSection}
  identitySection={identitySection}
 />;
}
