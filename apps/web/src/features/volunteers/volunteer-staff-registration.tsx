"use client";
import {useEffect,useRef,useState,type FormEvent} from "react";
import type {CG04VolunteerApplication,CG04VolunteerEvidenceClass,CG04VolunteerEvidenceStatus} from "@careganga/api-contracts";
import {FileText,UserPlus} from "lucide-react";
type Option={value:string;label:string};
type Options={states:Option[];districts:Option[];departments:Option[];availabilities:string[]};
type Form={firstName:string;lastName:string;mobile:string;email:string;dob:string;gender:string;blood:string;address:string;city:string;state:string;district:string;pin:string;department:string;availability:string;referral:string;experience:string;identity:string;consent:boolean};
const empty:Form={firstName:"",lastName:"",mobile:"",email:"",dob:"",gender:"",blood:"",address:"",city:"",state:"",district:"",pin:"",department:"",availability:"",referral:"",experience:"",identity:"Voter ID Card",consent:false};
const root="/api/volunteers/staff-registration";
const hex=()=>Array.from(crypto.getRandomValues(new Uint8Array(32)),x=>x.toString(16).padStart(2,"0")).join("");
const options=(values:string[])=>values.map(value=>({value,label:value}));
const human=(v:string)=>v.replaceAll("_"," ").toLowerCase().replace(/\b[a-z]/g,c=>c.toUpperCase());
const fileKinds:CG04VolunteerEvidenceClass[]=["VOLUNTEER_IDENTITY_PROOF","VOLUNTEER_IDENTITY_BACK","VOLUNTEER_PORTRAIT","VOLUNTEER_PAN_FRONT","VOLUNTEER_PAN_BACK"];
async function req<T>(path:string,body?:Record<string,unknown>,key?:string):Promise<T>{
 const r=await fetch(path,{method:body?"POST":"GET",cache:"no-store",signal:AbortSignal.timeout(30000),headers:{...(body?{"Content-Type":"application/json"}:{}),...(key?{"x-volunteer-registration":key}:{})},body:body?JSON.stringify(body):undefined});
 const result=await r.json().catch(()=>null);
 if(!r.ok||!result)throw Object.assign(Error(typeof result?.message==="string"?result.message:"Volunteer registration could not be confirmed."),{status:r.status});return result as T;
}
export function VolunteerStaffRegistration({onCancel,onSaved,onBusyChange}:{onCancel:()=>void;onSaved:(number:string)=>void;onBusyChange:(busy:boolean)=>void}){
 const [d,setD]=useState<Form>(empty),[opts,setOpts]=useState<Options|null>(null),[districts,setDistricts]=useState<Option[]>([]),[files,setFiles]=useState<Partial<Record<CG04VolunteerEvidenceClass,File>>>({}),[busy,setBusy]=useState(false),[error,setError]=useState(""),[progress,setProgress]=useState(""),[pinHint,setPinHint]=useState(""),[replaceKind,setReplaceKind]=useState<CG04VolunteerEvidenceClass|null>(null);
 const [whatsappOptIn,setWhatsappOptIn]=useState(false);
 const pending=useRef<{key:string;requestKey:string;submitKey:string;whatsappOptIn:boolean;record?:CG04VolunteerApplication;uploadKeys:Partial<Record<CG04VolunteerEvidenceClass,string>>;uploaded:Partial<Record<CG04VolunteerEvidenceClass,boolean>>}|null>(null),running=useRef(false),alive=useRef(true);
 useEffect(()=>{alive.current=true;let active=true;void req<Options>("/api/public/volunteers/options").then(v=>{if(active)setOpts(v);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;alive.current=false;};},[]);
 useEffect(()=>{setDistricts([]);if(!d.state)return;let active=true;void req<Options>("/api/public/volunteers/options?stateRef="+encodeURIComponent(d.state)).then(v=>{if(active)setDistricts(v.districts);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[d.state]);
 useEffect(()=>{if(!/^[1-9][0-9]{5}$/.test(d.pin)||pending.current){setPinHint("");return;}let active=true;const timer=window.setTimeout(()=>{void req<{matches:{stateRef:string;districtRef:string;state:string;district:string}[]}>("/api/public/volunteers/options?pin="+d.pin).then(v=>{if(!active)return;const m=v.matches.length===1?v.matches[0]:null;if(m){setD(x=>x.pin===d.pin&&!x.state&&!x.district?{...x,state:m.stateRef,district:m.districtRef}:x);setPinHint(m.district+", "+m.state+" · check the selected location.");}else setPinHint("Select the state and district manually.");}).catch(()=>{if(active)setPinHint("PIN lookup unavailable. Select the location manually.");});},400);return()=>{active=false;clearTimeout(timer);};},[d.pin]);
 const locked=busy||!!pending.current;
 const change=(k:keyof Form,v:string|boolean)=>setD(x=>k==="state"?{...x,state:String(v),district:""}:{...x,[k]:v});
 const field=(label:string,k:keyof Form,required=true,type="text",max=120,full=false)=><label className={full?"cg-va-form-full":undefined}>{label}{required?" *":""}<input required={required} type={type} maxLength={max} value={String(d[k])} disabled={locked} onChange={e=>change(k,e.target.value)} {...(k==="mobile"?{inputMode:"numeric" as const,pattern:"[6-9][0-9]{9}",placeholder:"10-digit number"}:k==="pin"?{inputMode:"numeric" as const,pattern:"[1-9][0-9]{5}",placeholder:"6-digit PIN"}:k==="dob"?{min:"1900-01-01",max:new Date().toISOString().slice(0,10)}:k==="address"?{minLength:5,placeholder:"House / street / village (min 5 chars)"}:k==="city"?{minLength:2}:{})}/></label>;
 const select=(label:string,k:keyof Form,items:Option[],required=true,full=false)=><label className={full?"cg-va-form-full":undefined}>{label}{required?" *":""}<select required={required} value={String(d[k])} disabled={locked} onChange={e=>change(k,e.target.value)}><option value="">{required?"Select "+label.toLowerCase():"Select (Optional)"}</option>{items.map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>;
 const pickFile=(kind:CG04VolunteerEvidenceClass,f:File|undefined)=>{if(!f)return;const portrait=kind==="VOLUNTEER_PORTRAIT";if(f.size<1||f.size>(portrait?5242880:10485760)||!(portrait?["image/jpeg","image/png","image/webp"]:["image/jpeg","image/png","image/webp","application/pdf"]).includes(f.type)){setError("Choose a supported "+(portrait?"photo under 5 MB.":"document under 10 MB."));return;}setError("");setFiles(x=>({...x,[kind]:f}));if(replaceKind===kind)setReplaceKind(null);};
 const fileField=(kind:CG04VolunteerEvidenceClass,label:string,required=false)=><label className="cg-va-file-input">{label}{required?" *":""}<input type="file" required={required&&!files[kind]} disabled={busy||!!pending.current&&replaceKind!==kind} accept={kind==="VOLUNTEER_PORTRAIT"?"image/jpeg,image/png,image/webp":"image/jpeg,image/png,image/webp,application/pdf"} onChange={e=>pickFile(kind,e.target.files?.[0])}/>{files[kind]&&<small>{files[kind]?.name}{pending.current?.uploaded[kind]?" · Secured":""}</small>}{files[kind]&&!locked&&<button type="button" className="cg-va-link" onClick={()=>setFiles(x=>({...x,[kind]:undefined}))}>Remove</button>}</label>;
 const send=async(e:FormEvent)=>{e.preventDefault();if(running.current)return;setError("");if(!d.consent||!files.VOLUNTEER_IDENTITY_PROOF){setError("Confirm applicant consent and select the front identity document.");return;}running.current=true;setBusy(true);onBusyChange(true);
  try{
   if(!pending.current)pending.current={key:"vg_"+hex(),requestKey:crypto.randomUUID(),submitKey:crypto.randomUUID(),whatsappOptIn,uploadKeys:{},uploaded:{}};
   const p=pending.current;
   if(!p.record){setProgress("Creating volunteer application…");
    const draft={requestKey:p.requestKey,firstName:d.firstName,lastName:d.lastName,dateOfBirth:d.dob,gender:d.gender,bloodGroup:d.blood||null,address:d.address,city:d.city,village:"",pinCode:d.pin,stateRef:d.state,districtRef:d.district,branchRef:null,departmentRef:d.department,availability:d.availability,skills:[],experience:d.experience,referral:d.referral,consent:true,profile:{identityType:d.identity}};
    const saved=await req<{record:CG04VolunteerApplication}>(root,{contact:{mobile:d.mobile,email:d.email},draft,sessionKey:p.key});p.record=saved.record;
   }
   const app=p.record;
   for(const kind of fileKinds){const f=files[kind];if(!f||p.uploaded[kind])continue;setProgress("Securing "+human(kind.replace(/^VOLUNTEER_/,""))+"…");
    const sha256=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",await f.arrayBuffer())),x=>x.toString(16).padStart(2,"0")).join("");
    const requestKey=p.uploadKeys[kind]??(p.uploadKeys[kind]=crypto.randomUUID());
    const intent=await req<CG04VolunteerEvidenceStatus>(root+"/intents",{applicationRef:app.ref,applicationVersion:app.version,requestKey,classification:kind,mime:f.type,sizeBytes:f.size,sha256},p.key);
    if(intent.cleanVerified){p.uploaded[kind]=true;continue;}
    if(intent.status!=="UPLOAD_READY"||!intent.uploadUrl||!intent.uploadHeaders){if(["REJECTED","EXPIRED"].includes(intent.status)){delete p.uploadKeys[kind];setReplaceKind(kind);}throw Error("Document upload is not ready. Retry the same registration.");}
    const upload=await fetch(intent.uploadUrl,{method:"PUT",headers:intent.uploadHeaders,body:f,signal:AbortSignal.timeout(30000)});
    if(!upload.ok&&![409,412].includes(upload.status))throw Error("Document transfer failed. Retry the same registration.");
    const checked=await req<CG04VolunteerEvidenceStatus>(root+"/intents/"+intent.uploadRef+"/confirm",{},p.key);
    if(!checked.cleanVerified){if(["REJECTED","EXPIRED"].includes(checked.status)){delete p.uploadKeys[kind];setReplaceKind(kind);}throw Error("Document security verification is not confirmed. Retry or replace the rejected file.");}
    p.uploaded[kind]=true;
   }
   setProgress("Submitting for independent review…");
   const result=await req<{reference:string;status:string}>(root+"/"+app.ref+"/submit",{requestKey:p.submitKey,expectedVersion:app.version,whatsappOptIn:p.whatsappOptIn},p.key);
   if(!result.reference||!result.status)throw Error("Submission not confirmed. Retry the same registration.");
   pending.current=null;if(alive.current)onSaved(app.applicationNumber);
  }catch(e){if(!pending.current?.record&&e&&typeof e==="object"&&"status" in e&&e.status===400)pending.current=null;if(alive.current)setError(e instanceof Error?e.message:"Registration could not be confirmed.");}finally{running.current=false;if(alive.current){setBusy(false);onBusyChange(false);}}
 };
 return <form className="cg-va-add-form" onSubmit={send}>
  <div className="cg-va-add-grid">{field("First Name","firstName",true,"text",100)}{field("Last Name","lastName",false,"text",100)}{field("Mobile","mobile",true,"tel",10)}{field("Email","email",true,"email",254)}{field("Date of Birth","dob",true,"date",10)}{select("Gender","gender",options(["Male","Female","Other"]))}{select("Blood Group","blood",options(["A+","A-","B+","B-","AB+","AB-","O+","O-"]),false)}{field("Address","address",true,"text",1000,true)}{field("City / Village","city")}{field("PIN Code","pin",true,"text",6)}{pinHint&&<small className="cg-va-form-full">{pinHint}</small>}{select("State","state",opts?.states??[])}{select("District","district",districts)}{select("Preferred Department","department",opts?.departments??[])}{select("Availability","availability",(opts?.availabilities??[]).map(value=>({value,label:human(value)})))}{field("Referred By","referral",false,"text",100)}{field("Skills & Experience","experience",false,"text",1000)}</div>
  <section className="cg-va-add-docs"><h3><FileText size={17}/> Identity &amp; Verification Documents</h3><div className="cg-va-add-grid">{select("Identity Document Type","identity",options(["Voter ID Card","Aadhaar Card","PAN Card","Passport","Driving Licence","Ration Card","Other"]),true,true)}{fileField("VOLUNTEER_IDENTITY_PROOF",d.identity+" Front",true)}{fileField("VOLUNTEER_IDENTITY_BACK",d.identity+" Back")}{fileField("VOLUNTEER_PORTRAIT","Profile Photo")}{fileField("VOLUNTEER_PAN_FRONT","PAN Front (Optional)")}{fileField("VOLUNTEER_PAN_BACK","PAN Back (Optional)")}</div></section>
  <label className="cg-va-add-consent"><input type="checkbox" checked={whatsappOptIn} disabled={locked} onChange={e=>setWhatsappOptIn(e.target.checked)}/> I confirm the applicant expressly agreed to receive application updates on WhatsApp (optional).</label><label className="cg-va-add-consent"><input type="checkbox" required checked={d.consent} disabled={locked} onChange={e=>change("consent",e.target.checked)}/> I confirm the applicant authorized this registration and use of their identity documents for Foundation review. Contact details remain unverified.</label>
  {error&&<p className="cg04-error" role="alert">{error}</p>}{progress&&<p className="cg-va-muted" role="status">{progress}</p>}
  <footer className="cg-va-modal-footer"><button type="button" disabled={busy} onClick={()=>{if(!pending.current||window.confirm("This registration may have an unfinished draft. Close without submitting?"))onCancel();}}>Cancel</button><button type="submit" className="cg04-primary" disabled={busy||!opts||!d.consent||!files.VOLUNTEER_IDENTITY_PROOF||!!replaceKind}><UserPlus size={15}/>{busy?"Submitting…":pending.current?"Retry Add Volunteer":"Add Volunteer"}</button></footer>
 </form>;
}
