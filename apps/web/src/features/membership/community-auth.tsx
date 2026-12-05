"use client";
import {useRef,useState,type FormEvent} from "react";
import {Eye,EyeOff,KeyRound,Lock,LogIn,Mail,Phone,ShieldCheck,User,UserPlus} from "lucide-react";
type Mode="login"|"signup";
async function call(path:string,body:Record<string,unknown>){
 const r=await fetch("/api/community/"+path,{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(body),cache:"no-store",signal:AbortSignal.timeout(15000)});
 const v=await r.json().catch(()=>null) as {message?:string;status?:string}|null;
 if(!r.ok||!v)throw new Error(v?.message??"Account action was not confirmed.");
 return v;
}
export function CommunityAuth({onSignedIn,heading="Membership account"}:{onSignedIn:()=>Promise<void>;heading?:string}){
 const [mode,setMode]=useState<Mode>("login"),[id,setId]=useState(""),[password,setPassword]=useState("");
 const [first,setFirst]=useState(""),[last,setLast]=useState(""),[mobile,setMobile]=useState(""),[email,setEmail]=useState("");
 const [signupPassword,setSignupPassword]=useState(""),[code,setCode]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState("");
 const [showPassword,setShowPassword]=useState(false),[showSignupPassword,setShowSignupPassword]=useState(false);
 const pending=useRef<{key:string;digest:string}|null>(null);
 const act=async(run:()=>Promise<void>)=>{if(busy)return;setBusy(true);setMessage("");setError("");try{await run();}catch(e){setError(e instanceof Error?e.message:"The result is uncertain. Check before trying again.");}finally{setBusy(false);}};
 const login=(e:FormEvent)=>{e.preventDefault();void act(async()=>{await call("login",{identifier:id,password});setPassword("");await onSignedIn();});};
 const requestCode=()=>void act(async()=>{if(!/^[6-9][0-9]{9}$/.test(mobile))throw new Error("Enter a valid 10-digit Indian mobile number.");await call("signup/start",{mobile});setMessage("Verification code requested. Delivery is not guaranteed; use the code you receive.");});
 const signup=(e:FormEvent)=>{e.preventDefault();void act(async()=>{
  const payload={firstName:first.trim(),lastName:last.trim(),mobile,email:email.trim()||null,password:signupPassword,code};
  const digest=JSON.stringify(payload);if(pending.current?.digest!==digest)pending.current={digest,key:crypto.randomUUID()};
  const result=await call("signup",{...payload,requestKey:pending.current.key});
  if(result.status!=="ACCOUNT_CREATED")throw new Error("Account creation could not be confirmed.");
  pending.current=null;setId(email.trim()||mobile);setSignupPassword("");setCode("");setMode("login");
  setMessage("Account created with your verified contact. Sign in to continue.");
 });};
 return <section className="cg04-panel cg04-auth cg-vol-auth-card">
 <div className="cg-vol-auth-head">
  <span className="cg-vol-auth-badge" aria-hidden="true"><ShieldCheck size={18}/></span>
  <div><h2>{heading}</h2><p>{mode==="login"?"Sign in with your mobile number or email to manage your application.":"Verify your Indian mobile number to create a CareGanga account."}</p></div>
 </div>
 <div className="cg04-buttons cg-vol-auth-tabs" role="tablist" aria-label="Account mode">
  <button type="button" role="tab" aria-selected={mode==="login"} aria-pressed={mode==="login"} disabled={busy} onClick={()=>{setSignupPassword("");setCode("");setMode("login");}}><LogIn size={15} aria-hidden="true"/> Sign in</button>
  <button type="button" role="tab" aria-selected={mode==="signup"} aria-pressed={mode==="signup"} disabled={busy} onClick={()=>{setPassword("");setMode("signup");}}><UserPlus size={15} aria-hidden="true"/> Create account</button>
 </div>
 {error&&<p role="alert" className="cg04-error">{error}</p>}{message&&<p role="status" className="cg-vol-auth-status">{message}</p>}
 {mode==="login"?<form onSubmit={login}>
  <label>Mobile or email<span className="cg-vol-input-wrap"><span className="cg-vol-input-icon" aria-hidden="true"><Phone size={15}/></span><input required autoComplete="username" placeholder="Enter mobile number or email" value={id} onChange={e=>setId(e.target.value)} maxLength={254}/></span></label>
  <label>Password<span className="cg-vol-input-wrap has-trailing"><span className="cg-vol-input-icon" aria-hidden="true"><Lock size={15}/></span><input required type={showPassword?"text":"password"} autoComplete="current-password" placeholder="Enter your password" value={password} onChange={e=>setPassword(e.target.value)}/><button type="button" className="cg-vol-input-eye" aria-label={showPassword?"Hide password":"Show password"} onClick={()=>setShowPassword(v=>!v)}>{showPassword?<EyeOff size={15}/>:<Eye size={15}/>}</button></span></label>
  <button className="cg04-primary cg-vol-auth-submit" disabled={busy}>{busy?"Signing in…":"Sign in"}</button>
 </form>:
 <form onSubmit={signup}>
  <div className="cg-vol-auth-pair">
   <label>First name<span className="cg-vol-input-wrap"><span className="cg-vol-input-icon" aria-hidden="true"><User size={15}/></span><input required autoComplete="given-name" placeholder="First name" value={first} onChange={e=>setFirst(e.target.value)} maxLength={100}/></span></label>
   <label>Last name<span className="cg-vol-input-wrap"><span className="cg-vol-input-icon" aria-hidden="true"><User size={15}/></span><input required autoComplete="family-name" placeholder="Last name" value={last} onChange={e=>setLast(e.target.value)} maxLength={100}/></span></label>
  </div>
  <label>Indian mobile number<span className="cg-vol-input-wrap has-prefix"><span className="cg-vol-input-icon" aria-hidden="true"><Phone size={15}/></span><span className="cg-vol-input-prefix" aria-hidden="true">+91</span><input required autoComplete="tel" placeholder="10-digit mobile number" value={mobile} onChange={e=>setMobile(e.target.value)} maxLength={10} inputMode="tel"/></span></label>
  <label>Email (optional)<span className="cg-vol-input-wrap"><span className="cg-vol-input-icon" aria-hidden="true"><Mail size={15}/></span><input type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={e=>setEmail(e.target.value)} maxLength={254}/></span></label>
  <label>Choose a password<span className="cg-vol-input-wrap has-trailing"><span className="cg-vol-input-icon" aria-hidden="true"><Lock size={15}/></span><input type={showSignupPassword?"text":"password"} autoComplete="new-password" required minLength={8} placeholder="At least 8 characters" value={signupPassword} onChange={e=>setSignupPassword(e.target.value)}/><button type="button" className="cg-vol-input-eye" aria-label={showSignupPassword?"Hide password":"Show password"} onClick={()=>setShowSignupPassword(v=>!v)}>{showSignupPassword?<EyeOff size={15}/>:<Eye size={15}/>}</button></span></label>
  <button type="button" className="cg-vol-auth-otp-btn" disabled={busy} onClick={requestCode}>Request mobile verification code</button>
  <label>Received verification code<span className="cg-vol-input-wrap"><span className="cg-vol-input-icon" aria-hidden="true"><KeyRound size={15}/></span><input required autoComplete="one-time-code" placeholder="Enter OTP code" value={code} onChange={e=>setCode(e.target.value)} maxLength={10} inputMode="numeric"/></span></label>
  <button className="cg04-primary cg-vol-auth-submit" disabled={busy}>{busy?"Creating account…":"Create verified account"}</button>
 </form>}
 </section>;
}
