"use client";
import {useEffect,useRef,useState,type FormEvent,type ReactNode} from "react";
import {ArrowLeft,ArrowRight,Briefcase,Building2,Calendar,CheckCircle2,ChevronDown,ClipboardList,Clock,Droplet,FileText,Globe,GraduationCap,HeartHandshake,Home,Layers,Mail,MapPin,Phone,Send,ShieldCheck,Shirt,Sparkles,Upload,User,Users} from "lucide-react";
import type {CG04VolunteerApplication,CG04VolunteerEvidenceClass,CG04VolunteerEvidenceStatus} from "@careganga/api-contracts";
import type {PublicIntro} from "../cms-public-content/cms-public-source";
import {HealthSelect} from "../health-network/health-select";
import {VolunteerSelfService} from "./volunteer-self-service";
import {PublicVolunteerVerification} from "./public-volunteer-verification";
import "./volunteer-reference.css";

type Option={value:string;label:string};
type Options={states:Option[];districts:Option[];departments:Option[];availabilities:string[]};
type Match={stateRef:string;districtRef:string;state:string;district:string};
type Draft={name:string;dob:string;gender:string;bloodGroup:string;tshirtSize:string;mobile:string;email:string;pin:string;state:string;district:string;block:string;village:string;address:string;referral:string;identity:string;education:string;occupation:string;skills:string;department:string;location:string;availability:string;days:string;motivation:string;consent:boolean};
const empty=():Draft=>({name:"",dob:"",gender:"",bloodGroup:"",tshirtSize:"",mobile:"",email:"",pin:"",state:"",district:"",block:"",village:"",address:"",referral:"",identity:"",education:"",occupation:"",skills:"",department:"",location:"",availability:"",days:"",motivation:"",consent:false});
const monthOptions:Option[]=[["01","January"],["02","February"],["03","March"],["04","April"],["05","May"],["06","June"],["07","July"],["08","August"],["09","September"],["10","October"],["11","November"],["12","December"]].map(([value,label])=>({value,label}));
const currentYear=new Date().getFullYear();
const yearOptions:Option[]=Array.from({length:currentYear-1924},(_,i)=>{const y=String(currentYear-i);return {value:y,label:y};});
const bloodGroupOptions:Option[]=["A+","A-","B+","B-","AB+","AB-","O+","O-"].map(v=>({value:v,label:v}));
const tshirtSizeOptions:Option[]=["S","M","L","XL","XXL"].map(v=>({value:v,label:v}));
const steps=["Personal Details","Documents & Profile","Volunteer Details","Review & Submit"];
const documents:[CG04VolunteerEvidenceClass,string][]=[["VOLUNTEER_PORTRAIT","Profile Photo"],["VOLUNTEER_IDENTITY_PROOF","Identity Proof — Front Side"],["VOLUNTEER_IDENTITY_BACK","Identity Proof — Back Side"],["VOLUNTEER_PAN_FRONT","PAN Card — Front Side"],["VOLUNTEER_PAN_BACK","PAN Card — Back Side"]];
const base="/api/community/volunteers/guest";
const api=async<T,>(path:string,body?:Record<string,unknown>):Promise<T>=>{
 const r=await fetch(path,{method:body?"POST":"GET",cache:"no-store",headers:body?{"Content-Type":"application/json"}:undefined,body:body?JSON.stringify(body):undefined,signal:AbortSignal.timeout(25000)});
 const d=await r.json().catch(()=>null);if(!r.ok||!d)throw Object.assign(Error(typeof d?.message==="string"?d.message:"The request could not be confirmed. Please try again."),{status:r.status});return d as T;
};
const label=(items:Option[],v:string)=>items.find(x=>x.value===v)?.label??"";
const choices=(items:string[])=>items.map(v=>({value:v,label:v}));
const availability=choices(["FULL_TIME","PART_TIME","WEEKENDS"]).map((x,i)=>({...x,label:["Full-time","Part-time","Weekends"][i]}));
const key=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),b=>b.toString(16).padStart(2,"0")).join("");
export function VolunteerRegistration({intro}:{intro?:PublicIntro|null}){
 const [mode,setMode]=useState<"APPLY"|"VERIFY"|"EXISTING">("APPLY"),[step,setStep]=useState(0),[d,setD]=useState<Draft>(empty),[opts,setOpts]=useState<Options|null>(null),[districts,setDistricts]=useState<Option[]>([]),[files,setFiles]=useState<Partial<Record<CG04VolunteerEvidenceClass,File>>>({}),[photo,setPhoto]=useState(""),[error,setError]=useState(""),[postal,setPostal]=useState(""),[busy,setBusy]=useState(false),[progress,setProgress]=useState(""),[result,setResult]=useState<{applicationNumber:string;status:string;appliedAt:string}|null>(null),[tracked,setTracked]=useState<CG04VolunteerApplication[]>([]);
 const [claimOpen,setClaimOpen]=useState(false),[claimCode,setClaimCode]=useState(""),[claimPassword,setClaimPassword]=useState(""),[claimNotice,setClaimNotice]=useState(""),[claimBusy,setClaimBusy]=useState(false),[claimed,setClaimed]=useState(false),[failedDoc,setFailedDoc]=useState<CG04VolunteerEvidenceClass|null>(null),[pendingDoc,setPendingDoc]=useState<{kind:CG04VolunteerEvidenceClass;ref:string}|null>(null);
 const [whatsappOptIn,setWhatsappOptIn]=useState(false);
 const [issuedDocs,setIssuedDocs]=useState<{cardRef:string;canDownload:boolean;documents?:string[]}[]>([]);
 const [dobMonth,setDobMonth]=useState(""),[dobDay,setDobDay]=useState(""),[dobYear,setDobYear]=useState(""),[referralOpen,setReferralOpen]=useState(false);
 const request=useRef<{sessionKey:string;requestKey:string;submitKey:string;whatsappOptIn:boolean;record?:CG04VolunteerApplication;uploadKeys:Partial<Record<CG04VolunteerEvidenceClass,string>>;uploaded:Partial<Record<CG04VolunteerEvidenceClass,boolean>>}|null>(null),running=useRef(false);
 const set=(k:keyof Draft,v:string|boolean)=>setD(old=>({...old,[k]:v}));
 const daysInMonth=dobMonth&&dobYear?new Date(Number(dobYear),Number(dobMonth),0).getDate():dobMonth?new Date(2024,Number(dobMonth),0).getDate():31;
 const dayOptions:Option[]=Array.from({length:daysInMonth},(_,i)=>{const day=String(i+1).padStart(2,"0");return {value:day,label:String(i+1)};});
 const updateDob=(nextMonth:string,nextDay:string,nextYear:string)=>{
  const maxDay=nextMonth&&nextYear?new Date(Number(nextYear),Number(nextMonth),0).getDate():nextMonth?new Date(2024,Number(nextMonth),0).getDate():31;
  const clampedDay=nextDay&&Number(nextDay)>maxDay?String(maxDay).padStart(2,"0"):nextDay;
  setDobMonth(nextMonth);setDobDay(clampedDay);setDobYear(nextYear);
  set("dob",nextMonth&&clampedDay&&nextYear?`${nextYear}-${nextMonth}-${clampedDay}`:"");
 };
 useEffect(()=>{let active=true;void api<Options>("/api/public/volunteers/options").then(o=>{if(active)setOpts(o)}).catch(()=>{if(active)setError("Registration options are unavailable. Refresh the page to retry.");});return()=>{active=false;};},[]);
 useEffect(()=>{if(!d.state){setDistricts([]);return;}let active=true;setDistricts([]);void api<Options>("/api/public/volunteers/options?stateRef="+encodeURIComponent(d.state)).then(o=>{if(active)setDistricts(o.districts);}).catch(()=>{if(active)setError("Districts are unavailable. Please retry.");});return()=>{active=false;};},[d.state]);
 useEffect(()=>{if(!/^[1-9][0-9]{5}$/.test(d.pin)){setPostal("");return;}let active=true;const timer=window.setTimeout(()=>{setPostal("Checking PIN code…");void api<{matches:Match[]}>("/api/public/volunteers/options?pin="+d.pin).then(r=>{if(!active)return;if(r.matches.length===1){const m=r.matches[0];setD(x=>x.pin===d.pin&&!x.state&&!x.district?{...x,state:m.stateRef,district:m.districtRef}:x);setPostal("PIN found: "+m.district+", "+m.state+". Please check your selection.");}else setPostal("Select your state and district manually.");}).catch(()=>{if(active)setPostal("PIN lookup unavailable. Choose your location manually.");});},400);return()=>{active=false;clearTimeout(timer);};},[d.pin]);
 useEffect(()=>{const file=files.VOLUNTEER_PORTRAIT;if(!file){setPhoto("");return;}const url=URL.createObjectURL(file);setPhoto(url);return()=>URL.revokeObjectURL(url);},[files.VOLUNTEER_PORTRAIT]);
 const field=(name:string,k:keyof Draft,type="text",max=120,required=true,full=false,icon?:ReactNode,placeholder?:string,prefix?:string)=><label className={full?"cg-vol-full":undefined}>{name}{required&&<span className="cg-vol-required"> *</span>}<span className={`cg-vol-input-wrap${prefix?" has-prefix":""}`}>{icon&&<span className="cg-vol-input-icon" aria-hidden="true">{icon}</span>}{prefix&&<span className="cg-vol-input-prefix" aria-hidden="true">{prefix}</span>}<input required={required} type={type} maxLength={max} placeholder={placeholder} value={String(d[k])} disabled={busy||!!request.current} onChange={e=>set(k,e.target.value)} {...(k==="mobile"?{inputMode:"numeric" as const,pattern:"[6-9][0-9]{9}"}:k==="pin"?{inputMode:"numeric" as const,pattern:"[1-9][0-9]{5}"}:k==="dob"?{min:"1900-01-01",max:new Date().toISOString().slice(0,10)}:{})}/></span></label>;
 const select=(name:string,k:keyof Draft,items:Option[],full=false,required=true,icon?:ReactNode,placeholder?:string)=><label className={full?"cg-vol-full":undefined}>{name}{required&&<span className="cg-vol-required"> *</span>}<div className="cg-vol-select-wrap"><HealthSelect value={String(d[k])} options={required?items:[{value:"",label:placeholder??`-- Select ${name} --`},...items]} disabled={busy||!!request.current} ariaLabel={name} icon={icon} placeholder={placeholder??`-- Select ${name} --`} onChange={v=>k==="state"?setD(x=>({...x,state:v,district:""})):set(k,v)}/></div></label>;
 const area=(name:string,k:keyof Draft,max:number,required=true,icon?:ReactNode,placeholder?:string)=><label className="cg-vol-full">{name}{required&&<span className="cg-vol-required"> *</span>}<span className="cg-vol-input-wrap is-textarea">{icon&&<span className="cg-vol-input-icon" aria-hidden="true">{icon}</span>}<textarea required={required} placeholder={placeholder} value={String(d[k])} maxLength={max} disabled={busy||!!request.current} onChange={e=>set(k,e.target.value)}/></span><small className="cg-vol-count">{String(d[k]).length}/{max}</small></label>;
 const pick=(kind:CG04VolunteerEvidenceClass,file?:File)=>{if(!file)return false;const image=kind==="VOLUNTEER_PORTRAIT";if(file.size<1||file.size>(image?5242880:10485760)||!(image?["image/jpeg","image/png","image/webp"]:["image/jpeg","image/png","image/webp","application/pdf"]).includes(file.type)){setError("Choose a supported "+(image?"photo under 5 MB.":"document under 10 MB."));return false;}setError("");setFiles(x=>({...x,[kind]:file}));return true;};
 const fileBox=(kind:CG04VolunteerEvidenceClass,title:string)=><div className="cg-vol-upload"><label>{title}<span className="cg-vol-required"> *</span><span className="cg-vol-drop">{kind==="VOLUNTEER_PORTRAIT"&&photo?<img src={photo} alt="Profile photo preview"/>:files[kind]?<strong>✓ {files[kind]?.name}</strong>:<span>Choose file</span>}<input type="file" aria-label={title} accept={kind==="VOLUNTEER_PORTRAIT"?"image/jpeg,image/png,image/webp":"image/jpeg,image/png,image/webp,application/pdf"} disabled={busy||!!request.current} onChange={e=>{pick(kind,e.target.files?.[0]);e.target.value="";}}/></span></label>{files[kind]&&!request.current&&<button type="button" className="cg-vol-remove" onClick={()=>setFiles(x=>({...x,[kind]:undefined}))}>Remove</button>}</div>;
 const reset=async()=>{if(running.current||claimBusy)return;if(!window.confirm("Start a separate volunteer application? This browser will stop showing the previous private application. Save its reference first. This will not cancel a submitted application."))return;setBusy(true);try{await api(base+"/applications/session/new",{});}catch(e){setError(e instanceof Error?e.message:"Could not start another application.");setBusy(false);return;}setWhatsappOptIn(false);setIssuedDocs([]);setClaimOpen(false);setClaimCode("");setClaimPassword("");setClaimNotice("");setClaimed(false);setFailedDoc(null);setPendingDoc(null);request.current=null;setD(empty());setDobMonth("");setDobDay("");setDobYear("");setReferralOpen(false);setFiles({});setResult(null);setTracked([]);setError("");setProgress("");setStep(0);setBusy(false);};
 const track=async(fromLink=false)=>{setError("");try{const r=await api<{items:CG04VolunteerApplication[]}>(base+"/applications");setTracked(r.items);const submitted=r.items.find(a=>a.submittedAt&&a.status!=="DRAFT");if(submitted?.submittedAt){setResult({applicationNumber:submitted.applicationNumber,status:submitted.reviewStatus??submitted.status,appliedAt:submitted.submittedAt});const docs=await api<{items:{cardRef:string;canDownload:boolean;documents?:string[]}[]}>(base+"/documents/me").catch(()=>({items:[]}));setIssuedDocs(docs.items.filter(d=>d.canDownload));}else if(!result)setError(r.items.length?"An unfinished application exists. Contact the Foundation for assistance with resuming it.":"No submitted application was found in this browser session.");}catch(e){if(e&&typeof e==="object"&&"status" in e&&e.status===401){const signed=await fetch("/api/community/mobile/status",{cache:"no-store",signal:AbortSignal.timeout(10000)}).then(r=>r.ok).catch(()=>false);if(fromLink||signed){setMode("EXISTING");return;}}setError(e instanceof Error?e.message:"Application status unavailable.");}};
 useEffect(()=>{if(new URLSearchParams(window.location.search).get("track")==="1")void track(true);},[]);
 const claim=async(complete:boolean)=>{
  if(claimBusy)return;setClaimBusy(true);setError("");setClaimNotice("");
  try{const r=await api<{status:string}>(base+"/claim/"+(complete?"complete":"start"),complete?{code:claimCode,password:claimPassword}:{});
   if(complete){if(r.status!=="ACCOUNT_CREATED")throw Error("Account setup was not confirmed.");setClaimed(true);setClaimCode("");setClaimPassword("");setClaimNotice("Your account is ready. Sign in to view your application and activate it after approval.");}
   else setClaimNotice("A verification code was requested for the submitted mobile number. Delivery is not guaranteed.");
  }catch(e){setError(e instanceof Error?e.message:"Account setup could not be confirmed.");}finally{setClaimBusy(false);}
 };
 const discardUpload=async()=>{const p=pendingDoc;if(!p||!request.current||running.current||busy)return;running.current=true;setBusy(true);setError("");try{await api(base+"/documents/intents/"+p.ref+"/discard",{});delete request.current.uploadKeys[p.kind];delete request.current.uploaded[p.kind];setFailedDoc(p.kind);setPendingDoc(null);setProgress("");}catch(e){setError(e instanceof Error?e.message:"Could not clear the unfinished upload. Retry the original file.");}finally{running.current=false;setBusy(false);}};
 const send=async()=>{
  if(running.current||!d.consent||failedDoc)return;running.current=true;setBusy(true);setError("");setPendingDoc(null);
  try{
   if(!request.current)request.current={sessionKey:"vg_"+key(),requestKey:crypto.randomUUID(),submitKey:crypto.randomUUID(),whatsappOptIn,uploadKeys:{},uploaded:{}};
   const current=request.current;
   if(!current.record){
    setProgress("Creating your application…");
    const names=d.name.trim().split(/\s+/),firstName=names.shift()??"",lastName=names.join(" ");
    const draft={requestKey:current.requestKey,firstName,lastName,dateOfBirth:d.dob,gender:d.gender,bloodGroup:d.bloodGroup||null,address:d.address,city:d.village.trim()||d.block,village:d.village,pinCode:d.pin,stateRef:d.state,districtRef:d.district,branchRef:null,departmentRef:d.department,availability:d.availability,skills:[],experience:d.skills.trim(),referral:d.referral,consent:true,profile:{blockMunicipality:d.block,education:d.education,occupation:d.occupation,identityType:d.identity,workingLocation:label(opts?.states??[],d.location),workingDays:d.days,motivation:d.motivation}};
    // Preserve the original optional skills and experience text without inventing structured skills.
    const saved=await api<{record:CG04VolunteerApplication}>(base+"/applications/guest-registration",{contact:{mobile:d.mobile,email:d.email},draft,sessionKey:current.sessionKey});
    current.record=saved.record;
   }
   const app=current.record;
   for(const [kind,title] of documents){
    if(current.uploaded[kind])continue;
    const f=files[kind];if(!f)throw Error("Choose "+title+" before submitting.");
    setProgress("Securing "+title+"…");
    const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await f.arrayBuffer())),b=>b.toString(16).padStart(2,"0")).join("");
    const requestKey=current.uploadKeys[kind]??(current.uploadKeys[kind]=crypto.randomUUID());
    const intent=await api<CG04VolunteerEvidenceStatus>(base+"/documents/intents",{applicationRef:app.ref,applicationVersion:app.version,requestKey,classification:kind,mime:f.type,sizeBytes:f.size,sha256});
    if(intent.cleanVerified){current.uploaded[kind]=true;continue;}
    if(intent.uploadRef)setPendingDoc({kind,ref:intent.uploadRef});
    if(intent.status!=="UPLOAD_READY"||!intent.uploadUrl||!intent.uploadHeaders){if(["REJECTED","EXPIRED"].includes(intent.status)){delete current.uploadKeys[kind];setFailedDoc(kind);setPendingDoc(null);}throw Error(title+" could not be secured. Retry the application.");}
    const stored=await fetch(intent.uploadUrl,{method:"PUT",headers:intent.uploadHeaders,body:f,signal:AbortSignal.timeout(30000)});
    if(!stored.ok&&![409,412].includes(stored.status))throw Error(title+" could not be transferred. Please retry.");
    const verified=await api<CG04VolunteerEvidenceStatus>(base+"/documents/intents/"+intent.uploadRef+"/confirm",{});
    if(!verified.cleanVerified){if(["REJECTED","EXPIRED"].includes(verified.status)){delete current.uploadKeys[kind];setFailedDoc(kind);setPendingDoc(null);}throw Error(title+" has not passed secure verification. Please retry.");}
    current.uploaded[kind]=true;setPendingDoc(null);
   }
   setProgress("Submitting your application…");
   const submitted=await api<{reference:string;status:string;submittedAt:string}>(base+"/applications/"+app.ref+"/submit",{requestKey:current.submitKey,expectedVersion:app.version,whatsappOptIn:current.whatsappOptIn});
   setResult({applicationNumber:app.applicationNumber,status:submitted.status,appliedAt:submitted.submittedAt});setFiles({});setProgress("");
  }catch(e){if(!request.current?.record&&e&&typeof e==="object"&&"status" in e&&e.status===400)request.current=null;setError(e instanceof Error?e.message:"Application submission could not be confirmed. Retry the same application.");}
  finally{running.current=false;setBusy(false);}
 };
 const advance=(e:FormEvent)=>{
  e.preventDefault();setError("");
  if(step===0){
   if(!d.dob){setError("Please select your complete Date of Birth (Month, Day, and Year).");return;}
   if(!d.gender){setError("Please select your Gender.");return;}
   if(!d.state||!d.district){setError("Please select your State and District.");return;}
  }
  if(step===1){
   if(!d.identity){setError("Please select your Identity Proof Type.");return;}
   if(documents.some(([kind])=>!files[kind])){setError("Upload your profile photo and both sides of the required documents.");return;}
   if(!d.education||!d.occupation){setError("Please select your Education Qualification and Current Occupation.");return;}
  }
  if(step===2){
   if(!d.department){setError("Please select your Preferred Department.");return;}
   if(!d.location){setError("Please select your Preferred Working Location.");return;}
   if(!d.days){setError("Please select your Preferred Working Days.");return;}
  }
  if(step===3){void send();return;}
  setStep(s=>s+1);
 };
 const summary=(title:string,n:number,rows:[string,string][]) => <section className="cg-vol-summary"><header><strong>{title}</strong><button type="button" disabled={busy||!!request.current} onClick={()=>setStep(n)}>Edit</button></header><dl>{rows.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||"—"}</dd></div>)}</dl></section>;
 const download=()=>{if(!result)return;const href=URL.createObjectURL(new Blob(["CareGanga Foundation\nVolunteer Application\nApplication number: "+result.applicationNumber+"\nStatus: "+result.status+"\nApplied: "+new Date(result.appliedAt).toLocaleString("en-IN")],{type:"text/plain"}));const a=document.createElement("a");a.href=href;a.download="CareGanga-volunteer-application.txt";a.click();setTimeout(()=>URL.revokeObjectURL(href),1000);};
 const howItWorks:[string,string][]=[["Share your details","Your name, contact and address, so we can reach you."],["Upload documents","A profile photo and identity proof for your volunteer ID card."],["Pick how you'd like to help","Preferred department, location, availability and working days."],["Review & submit","Our team reviews your application and issues your volunteer ID once approved."]];
 const stepIcons=[User,Upload,ClipboardList,Send];
 const ActiveStepIcon=stepIcons[step]??User;
 const hero=<header className="cg-vol-hero"><div className="cg-vol-hero-inner">
  <div className="cg-vol-hero-copy">
   <span className="cg-vol-hero-badge"><Users size={13} aria-hidden="true"/> {intro?.eyebrow||"BECOME A VOLUNTEER"}</span>
   <h1>Serve With<span>Your Heart</span></h1>
   <p>{intro?.body||"Join CareGanga Foundation’s growing family of changemakers. Your time, compassion, and energy can transform lives across riverbank communities."}</p>
   <div className="cg-vol-hero-highlights">
    <div><strong>Free</strong><small>Registration</small></div>
    <div><strong>4 Steps</strong><small>Guided Intake</small></div>
    <div><strong>Official</strong><small>Volunteer ID</small></div>
   </div>
   <p className="cg-vol-hero-note"><CheckCircle2 size={15} aria-hidden="true"/> Registration is free. It takes about 5 minutes.</p>
  </div>
  <div className="cg-vol-hero-aside">
   <div className="cg-vol-hero-glass">
    <span className="cg-vol-hero-glass-icon" aria-hidden="true"><HeartHandshake size={21}/></span>
    <div><strong>Community Relief</strong><p>Direct impact across cleanliness drives, healthcare camps, &amp; flood relief.</p></div>
   </div>
   <div className="cg-vol-how">
    <h2>HOW IT WORKS</h2>
    <ol>{howItWorks.map(([title,desc],idx)=><li key={title}><span>{idx+1}</span><div><strong>{title}</strong><p>{desc}</p></div></li>)}</ol>
   </div>
  </div>
 </div></header>;
 if(mode==="EXISTING")return <div className="cg-vol-stage"><div className="cg-vol-existing"><button type="button" onClick={()=>setMode("APPLY")}>← New volunteer application</button></div><VolunteerSelfService intro={intro}/></div>;
 return <div className="cg-vol-public-shell">{hero}<div className="cg-vol-stage"><section className="cg-vol-reference-public cg-vol-guest" aria-label="Volunteer registration">
  <div className="cg-vol-guest-tabs" role="tablist"><button type="button" role="tab" aria-selected={mode==="APPLY"} onClick={()=>setMode("APPLY")} disabled={busy}><span className="cg-vol-tab-icon" aria-hidden="true"><FileText size={17}/></span><span><strong>Application Form</strong><small>Register as a new volunteer</small></span></button><button type="button" role="tab" aria-selected={mode==="VERIFY"} onClick={()=>setMode("VERIFY")} disabled={busy}><span className="cg-vol-tab-icon" aria-hidden="true"><ShieldCheck size={17}/></span><span><strong>Verify Volunteer</strong><small>Explore roles &amp; verify your ID card</small></span></button></div>
  {mode==="VERIFY"?<PublicVolunteerVerification/>:result?<div className="cg-vol-success"><span className="cg-vol-check">✓</span><h1>Volunteer Application Submitted!</h1><h3>Thank you for joining CareGanga Foundation.</h3><p>Your volunteer application has been successfully received. Current status: {result.status.replaceAll("_"," ")}.</p><div className="cg-vol-receipt"><div><small>Application Number</small><strong>{result.applicationNumber}</strong></div><div><small>Registration Type</small><strong>Volunteer · Free</strong></div><div><small>Applied On</small><strong>{new Date(result.appliedAt).toLocaleDateString("en-IN")}</strong></div></div><section className="cg-vol-summary"><header><strong>What’s Next?</strong></header><p>Our team will review your details and documents. You may set up account access now or later; no login or verification was required to submit.</p></section><div className="cg-vol-actions"><button type="button" onClick={download}>Download Application Summary</button><button type="button" onClick={()=>window.print()}>Print</button><button type="button" onClick={()=>void track()}>Track Application Status</button></div>{issuedDocs.length>0&&<section className="cg-vol-summary"><header><strong>Your approved documents</strong></header>{issuedDocs.map(d=><div key={d.cardRef} className="cg-vol-actions"><a href={base+"/documents/cards/"+d.cardRef+"/download"}>Download Volunteer ID Card</a>{(d.documents??[]).filter(k=>["CERTIFICATE","WELCOME"].includes(k)).map(k=><a key={k} href={base+"/documents/cards/"+d.cardRef+"/documents/"+k+"/download"}>{k==="CERTIFICATE"?"Download Volunteer Certificate":"Download Welcome Letter"}</a>)}</div>)}</section>}{tracked.map(a=><p key={a.ref}>{a.applicationNumber} · {a.status.replaceAll("_"," ")}</p>)}{error&&<p role="alert">{error}</p>}<button type="button" onClick={()=>claimed?setMode("EXISTING"):setClaimOpen(x=>!x)}>{claimed?"Sign in to view application":"Set Up Account Access (Optional)"}</button>{claimOpen&&!claimed&&<section className="cg-vol-summary"><header><strong>Secure account access</strong></header><p>Verify your mobile number only if you want to set up your account after submitting. This is not required for the Foundation to review your application.</p><div className="cg-vol-guest-fields"><button type="button" disabled={claimBusy} onClick={()=>void claim(false)}>Request code</button><label>Received code<input value={claimCode} inputMode="numeric" maxLength={10} onChange={e=>setClaimCode(e.target.value)}/></label><label>Choose password<input type="password" autoComplete="new-password" value={claimPassword} onChange={e=>setClaimPassword(e.target.value)}/></label><button type="button" disabled={claimBusy||claimPassword.length<8||!/^\d{4,10}$/.test(claimCode)} onClick={()=>void claim(true)}>Set up account</button></div></section>}{claimNotice&&<p role="status">{claimNotice}</p>}<button type="button" disabled={claimBusy||busy} onClick={()=>void reset()}>Register Another Volunteer</button></div>:<>
  <div className="cg-vol-banner"><div className="cg-vol-banner-head"><span className="cg-vol-banner-icon" aria-hidden="true"><Users size={19}/></span><div><h1>Volunteer Registration</h1><p>Be the Change. Join Hands for a Better Tomorrow.</p></div></div><span>FREE</span></div>
  <nav className="cg-vol-guest-steps" aria-label="Application steps">{steps.map((s,i)=><div key={s} aria-current={step===i?"step":undefined}><span className={i<=step?"cg-vol-step-done":""}>{i<step?"✓":i+1}</span><small>{s}</small></div>)}</nav>
  <div className="cg-vol-section-title"><div className="cg-vol-section-head"><span className="cg-vol-section-icon" aria-hidden="true"><ActiveStepIcon size={17}/></span><div><h2>{steps[step]}</h2><p>{["Please fill in your correct personal information.","Please upload your photo and identity proof.","Tell us about your availability and interest.","Please check all your details carefully before submitting your volunteer application."][step]}</p></div></div><strong>STEP {step+1} OF 4</strong></div>
  <form onSubmit={advance}><div className="cg-vol-guest-fields">{error&&<p className="cg04-error cg-vol-full" role="alert">{error}</p>}
  {step===0&&<>
   {field("Full Name (as per ID)","name","text",160,true,true,<User size={15}/>,"Enter your full name")}
   <div className="cg-vol-dob-group">
    <span className="cg-vol-field-label">Date of Birth<span className="cg-vol-required"> *</span></span>
    <div className="cg-vol-dob-grid">
     <HealthSelect value={dobMonth} options={monthOptions} disabled={busy||!!request.current} ariaLabel="Date of Birth Month" placeholder="Month" onChange={v=>updateDob(v,dobDay,dobYear)}/>
     <HealthSelect value={dobDay} options={dayOptions} disabled={busy||!!request.current} ariaLabel="Date of Birth Day" placeholder="Day" onChange={v=>updateDob(dobMonth,v,dobYear)}/>
     <HealthSelect value={dobYear} options={yearOptions} disabled={busy||!!request.current} ariaLabel="Date of Birth Year" placeholder="Year" onChange={v=>updateDob(dobMonth,dobDay,v)}/>
    </div>
   </div>
   {select("Gender","gender",choices(["Male","Female","Other"]),false,true,<Users size={15}/>,"Select gender")}
   {select("Blood Group (Optional)","bloodGroup",bloodGroupOptions,false,false,<Droplet size={15}/>,"-- Select Blood Group --")}
   {select("T-shirt Size (Optional)","tshirtSize",tshirtSizeOptions,false,false,<Shirt size={15}/>,"-- Select T-shirt Size --")}
   {field("Mobile Number","mobile","tel",10,true,false,<Phone size={15}/>,"Enter your mobile number","+91")}
   {field("Email Address","email","email",254,true,false,<Mail size={15}/>,"Enter your email address")}
   {field("PIN Code","pin","text",6,true,true,<MapPin size={15}/>,"Enter 6-digit PIN code")}
   <small className="cg-vol-full cg-vol-pin-hint" role="status"><Sparkles size={13} aria-hidden="true"/> {postal||"Enter 6-digit PIN code to auto-fill State & District"}</small>
   {select("State","state",opts?.states??[],false,true,<MapPin size={15}/>,"-- Select State --")}
   {select("District","district",districts,false,true,<Building2 size={15}/>,d.state?"-- Select District --":"Select State first")}
   {field("Block / Municipality","block","text",120,true,false,<Building2 size={15}/>,"Enter block / municipality")}
   {field("Village / Town","village","text",120,false,false,<Home size={15}/>,"Enter your village / town")}
   {area("Full Address","address",200,true,<Home size={15}/>,"Enter your complete address")}
   <div className={`cg-vol-full cg-vol-referral${referralOpen?" is-open":""}`}>
    <button type="button" className="cg-vol-referral-toggle" aria-expanded={referralOpen} onClick={()=>setReferralOpen(x=>!x)}>
     <span className="cg-vol-referral-head">
      <span className="cg-vol-referral-icon" aria-hidden="true"><Users size={18}/></span>
      <span><strong>Referred By (Optional)</strong><small>If someone referred you, please enter their Member ID or Referral Code.</small></span>
     </span>
     <ChevronDown size={18} className="cg-vol-referral-chevron" aria-hidden="true"/>
    </button>
    {referralOpen&&<div className="cg-vol-referral-body">{field("Member ID or Referral Code","referral","text",100,false,true,<Users size={15}/>,"Enter Member ID or Referral Code")}</div>}
   </div>
  </>}
  {step===1&&<>
   {fileBox("VOLUNTEER_PORTRAIT","Profile Photo")}
   <div className="cg-vol-photo-guide"><strong>Photo Guidelines:</strong><p>Recent passport size photo, clear front view, no sunglasses, light background, max size 5 MB.</p></div>
   <section className="cg-vol-full cg-vol-document-section"><h3>Identity Proof *</h3>{select("Identity Proof Type","identity",choices(["Voter ID Card","Aadhaar Card","Driving Licence","Passport"]),true,true,<FileText size={15}/>,"-- Select Identity Proof --")}<div className="cg-vol-pair">{fileBox("VOLUNTEER_IDENTITY_PROOF","Front Side")}{fileBox("VOLUNTEER_IDENTITY_BACK","Back Side")}</div></section>
   <section className="cg-vol-full cg-vol-document-section"><h3>PAN Card *</h3><div className="cg-vol-pair">{fileBox("VOLUNTEER_PAN_FRONT","Front Side")}{fileBox("VOLUNTEER_PAN_BACK","Back Side")}</div></section>
   <section className="cg-vol-full cg-vol-document-section"><h3>Additional Information</h3><div className="cg-vol-pair">{select("Education Qualification","education",choices(["Below 10th","10th Pass","12th Pass","Diploma","Graduate","Postgraduate","Other"]),false,true,<GraduationCap size={15}/>,"-- Select Education --")}{select("Current Occupation","occupation",choices(["Student","Employed","Self-employed","Farmer","Homemaker","Retired","Other"]),false,true,<Briefcase size={15}/>,"-- Select Occupation --")}{area("Skills & Experience (Optional)","skills",300,false,<ClipboardList size={15}/>,"Describe any relevant skills or experience")}</div></section>
  </>}
  {step===2&&<>
   {select("Preferred Department","department",opts?.departments??[],true,true,<Layers size={15}/>,"-- Select Department --")}
   {select("Preferred Working Location","location",opts?.states??[],true,true,<Globe size={15}/>,"-- Select Working Location --")}
   <fieldset className="cg-vol-full cg-vol-availability"><legend>Availability *</legend>{availability.map(x=><label key={x.value}><input type="radio" name="availability" required checked={d.availability===x.value} disabled={busy||!!request.current} onChange={()=>set("availability",x.value)}/>{x.label}</label>)}</fieldset>
   {select("Preferred Working Days","days",choices(["Monday - Friday","Saturday - Sunday","All Days","Flexible"]),true,true,<Clock size={15}/>,"-- Select Working Days --")}
   {area("Why do you want to join CareGanga Foundation?","motivation",500,true,<HeartHandshake size={15}/>,"Tell us what inspires you to volunteer with CareGanga Foundation")}
  </>}
  {step===3&&<div className="cg-vol-full">{summary("Personal Details",0,[["Full Name",d.name],["Date of Birth",d.dob],["Gender",d.gender],["Blood Group",d.bloodGroup],["T-shirt Size",d.tshirtSize],["Mobile Number","+91 "+d.mobile],["Email Address",d.email],["State",label(opts?.states??[],d.state)],["District",label(districts,d.district)],["Block / Municipality",d.block],["Village / Town",d.village],["Full Address",d.address],["PIN Code",d.pin],["Referred By",d.referral]])}{summary("Documents & Profile",1,[...documents.map(([k,t])=>[t,files[k]?.name??""] as [string,string]),["Identity Type",d.identity],["Education Qualification",d.education],["Current Occupation",d.occupation],["Skills & Experience",d.skills]])}{summary("Volunteer Details",2,[["Preferred Department",label(opts?.departments??[],d.department)],["Preferred Working Location",label(opts?.states??[],d.location)],["Availability",label(availability,d.availability)],["Working Days",d.days],["Reason for joining",d.motivation]])}<p>Application updates will be sent to your supplied email address.</p><label className="cg-vol-consent"><input type="checkbox" checked={whatsappOptIn} disabled={busy||!!request.current} onChange={e=>setWhatsappOptIn(e.target.checked)}/> Receive application and document updates on my WhatsApp number (optional).</label><label className="cg-vol-consent"><input type="checkbox" required checked={d.consent} disabled={busy||!!request.current} onChange={e=>set("consent",e.target.checked)}/> I agree to the Foundation processing my volunteer application and private identity documents for independent review.</label>{pendingDoc&&!busy&&<button type="button" onClick={()=>void discardUpload()}>Discard unfinished upload and choose a replacement</button>}{failedDoc&&<label>Replace rejected document<input type="file" disabled={busy} accept={failedDoc==="VOLUNTEER_PORTRAIT"?"image/jpeg,image/png,image/webp":"image/jpeg,image/png,image/webp,application/pdf"} onChange={e=>{if(pick(failedDoc,e.target.files?.[0]))setFailedDoc(null);e.target.value="";}}/></label>}{progress&&<p role="status">{progress}</p>}</div>}
  </div><footer className="cg-vol-guest-footer"><button type="button" className="cg-vol-btn-back" disabled={busy||step===0||!!request.current} onClick={()=>setStep(s=>s-1)}><ArrowLeft size={15} aria-hidden="true"/> Back</button><button type="submit" className="cg-vol-btn-next" disabled={busy||step===3&&(!d.consent||!!failedDoc)}>{busy?"Submitting…":step===3?request.current?"Retry Volunteer Application":"Submit Volunteer Application":"Continue"} {!busy&&<ArrowRight size={15} aria-hidden="true"/>}</button></footer></form>
  {request.current&&!busy&&error&&<div className="cg-vol-existing"><button type="button" onClick={()=>void reset()}>Start a new volunteer application</button></div>}
  <div className="cg-vol-existing cg-vol-existing-bar"><button type="button" disabled={busy} onClick={()=>setMode("EXISTING")}>Already have a volunteer account? Sign in</button><span aria-hidden="true">·</span><button type="button" disabled={busy} onClick={()=>void track()}>Track submitted application</button></div>
  </>}
 </section></div></div>;
}
