"use client";
import React, { useCallback, useEffect, useMemo, useState } from "react";
import {useRouter} from "next/navigation";
import Link from "next/link";
import {
  Building2,
  MapPin,
  Calendar,
  Network,
  Phone,
  Mail,
  UploadCloud,
  CheckCircle2,
  Clock,
  Copy,
  FileText,
  Users,
  Briefcase,
  ArrowRight,
  ArrowLeft,
  X,
  Save,
  ShieldCheck,
  Monitor,
  Check,
  ChevronRight
} from "lucide-react";
import { CustomDropdown, DropdownOption } from "../../shared/custom-dropdown";
import { BranchEvidenceUploader } from "./branch-evidence-uploader";
import { BranchApprovalInbox } from "./branch-approval-inbox";
import { BranchEvidenceHistory } from "./branch-evidence-history";
import "./branch-wizard.css";

type Draft = {
  recordRef: string;
  branchName: string;
  branchType: string;
  status: string;
  currentStep: number;
  version: number;
  updatedAt: string;
};

type Detail = Draft & {
  stages: Record<string, Record<string, unknown>>;
  managerRef: string | null;
  managerName: string | null;
  geographyRef: string | null;
};

type Option = { value: string; label: string; kind?: string };
type Area = { areaRef: string; name: string; level: string; status: string; parentRef:string|null };
type Pending = { action: "BRANCH_DRAFT_CREATE" | "BRANCH_DRAFT_SAVE"; requestKey: string; path:string;method:"POST"|"PATCH";body:Record<string,unknown>;nextStep:number };
type RegistrationStatus = {
  status: string;
  branch: { branchCode: string; status: string } | null;
  submissions: { revision: number; status: string; caseRef: string | null }[];
  approval: {
    reference: string;
    status: string;
    revision: number;
    history: { action: string; remarks: string; at: string }[];
  } | null;
  message?: string;
};

const WIZARD_STEPS = [
  { id: 1, label: "Basic Information", desc: "Enter the basic details about the branch." },
  { id: 2, label: "Location & Contact", desc: "Provide address, coordinates and contact details." },
  { id: 3, label: "Official Photo & Registration", desc: "Upload official registration proofs and photos." },
  { id: 4, label: "Agreement & Documents", desc: "Attach signed partnership agreements and documentation." },
  { id: 5, label: "Appointment & Management", desc: "Assign branch manager and leadership responsibility." },
  { id: 6, label: "Staff / Volunteers / Projects", desc: "Configure branch departments and operational scope." },
  { id: 7, label: "Review & Submit", desc: "Review complete registration snapshot and submit for approval." }
];

const BRANCH_TYPE_OPTIONS: DropdownOption[] = [
  { value: "Branch Office", label: "Branch Office" },
  { value: "Regional Office", label: "Regional Office" },
  { value: "Head Office", label: "Head Office" },
  { value: "District Hub", label: "District Hub" },
  { value: "City Center", label: "City Center" }
];

async function api<T>(path: string, method: "GET" | "POST" | "PATCH" = "GET", body?: object): Promise<T> {
  let result: Response;
  try {
    result = await fetch("/api/foundation" + path, {
      method,
      cache: "no-store",
      ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {})
    });
  } catch {
    throw Error("The save result is unknown. Check the original request before retrying.");
  }
  const data: unknown = await result.json().catch(() => null);
  if (!result.ok) {
    const message =
      data && typeof data === "object" && "message" in data && typeof data.message === "string"
        ? data.message
        : "This information cannot be verified right now.";
    throw Object.assign(new Error(message), { status: result.status });
  }
  return data as T;
}

const fresh = () => crypto.randomUUID();
function string(value: unknown) {
  return typeof value === "string" ? value : "";
}
function ids(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((v): v is string => typeof v === "string") : [];
}

export function BranchDraftPanel({
  canManage,
  canReview,
  embedded = false,
  dedicatedRoute=false,
  onExit
}: {
  canManage: boolean;
  canReview: boolean;
  embedded?: boolean;
  dedicatedRoute?: boolean;
  onExit?: () => void;
}) {
  const router=useRouter();
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [nextOffset, setNextOffset] = useState<number | null>(null);
  const [selected, setSelected] = useState<Detail | null>(null);
  const [step, setStep] = useState(1);
  const [registrationView,setRegistrationView]=useState<"wizard"|"drafts"|"approvals">("wizard");

  // Step 1 & 2 Form Fields
  const [draftName, setDraftName] = useState("");
  const [branchType, setBranchType] = useState("Branch Office");
  const [openingDate, setOpeningDate] = useState("");
  const [officialPhone, setOfficialPhone] = useState("");
  const [officialEmail, setOfficialEmail] = useState("");
  const [selectedState,setSelectedState]=useState("");
  const [selectedDistrict,setSelectedDistrict]=useState("");
  const [address, setAddress] = useState("");
  const [pin, setPin] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [geographyRef, setGeographyRef] = useState("");

  // Step 3 & 4 Files
  const [stagePhotos, setStagePhotos] = useState<string[]>([]);
  const [stageLogos, setStageLogos] = useState<string[]>([]);
  const [registrationFiles, setRegistrationFiles] = useState<string[]>([]);
  const [agreementFiles, setAgreementFiles] = useState<string[]>([]);
  const [documentPhotos, setDocumentPhotos] = useState<string[]>([]);

  // Step 5 & 6
  const [manager, setManager] = useState("");
  const [departments, setDepartments] = useState<string[]>([]);

  // Step 7 Review
  const [ack, setAck] = useState(false);

  // Metadata options
  const [areas, setAreas] = useState<Area[]>([]);
  const [managerOptions, setManagerOptions] = useState<Option[]>([]);
  const areaById=useMemo(()=>new Map(areas.map(a=>[a.areaRef,a])),[areas]);
  function ancestor(ref:string,level:string){let current=areaById.get(ref);for(let i=0;i<8&&current;i++){if(current.level===level)return current;current=current.parentRef?areaById.get(current.parentRef):undefined;}return undefined;}
  const effectiveState=selectedState||ancestor(geographyRef,"STATE")?.areaRef||"";
  const effectiveDistrict=selectedDistrict||ancestor(geographyRef,"DISTRICT")?.areaRef||"";
  const blocks=areas.filter(a=>a.level==="BLOCK"&&(!effectiveState||ancestor(a.areaRef,"STATE")?.areaRef===effectiveState)&&(!effectiveDistrict||ancestor(a.areaRef,"DISTRICT")?.areaRef===effectiveDistrict));
  const [departmentOptions, setDepartmentOptions] = useState<Option[]>([]);

  // Operations
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [submitKey, setSubmitKey] = useState("");
  const [submissionNotice, setSubmissionNotice] = useState("");
  const [submissionBusy, setSubmissionBusy] = useState(false);
  const [registrationStatus, setRegistrationStatus] = useState<RegistrationStatus | null>(null);

  const load = useCallback(async (offset = 0) => {
    const items = await api<{ drafts: Draft[]; nextOffset: number | null }>("/branches/drafts?offset=" + offset);
    setDrafts((prev) => (offset === 0 ? items.drafts : [...prev, ...items.drafts]));
    setNextOffset(items.nextOffset);
  }, []);

  useEffect(() => {
    if(registrationView!=="drafts"){setLoading(false);return;}
    let alive = true;
    setLoading(true);
    void load()
      .catch(() => {
        if (alive) {
          setDrafts([]);
          setError("Branch drafts cannot be verified.");
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [load,registrationView]);

  useEffect(() => {
    if (!canManage) return;
    let alive = true;
    void Promise.allSettled([
      (async()=>{let offset:number|null=0;const records:Area[]=[];do{const page:{areas:Area[];nextOffset:number|null}=await api("/geography?offset="+offset);records.push(...page.areas.filter(a=>a.status==="ACTIVE"));offset=page.nextOffset;}while(alive&&offset!==null&&offset<=50000);if(alive)setAreas(records);})(),
      api<{ options: Option[] }>("/branches/managers/options").then((x) => {
        if (alive) setManagerOptions(x.options);
      }),
      api<{ options: Option[] }>("/branches/department-options").then((x) => {
        if (alive) setDepartmentOptions(x.options);
      })
    ]).then((results) => {
      if (alive && results.some((r) => r.status === "rejected"))
        setError("Some eligible selections are unavailable. Refresh before choosing them.");
    });
    return () => {
      alive = false;
    };
  }, [canManage]);

  function hydrate(data: Detail) {
    setSelected(data);
    setStep(Math.max(1, Math.min(7, data.currentStep)));
    const stages = data.stages ?? {},
      s1 = stages["1"] ?? {},
      s2 = stages["2"] ?? {},
      s3 = stages["3"] ?? {},
      s4 = stages["4"] ?? {},
      s5 = stages["5"] ?? {},
      s6 = stages["6"] ?? {},
      s7 = stages["7"] ?? {};
    setDraftName(string(s1.branchName));
    setBranchType(string(s1.branchType) || "Branch Office");
    setOpeningDate(string(s1.openingDate));
    setOfficialPhone(string(s1.officialPhone));
    setOfficialEmail(string(s1.officialEmail));
    setStagePhotos(ids(s1.photoFiles));
    setStageLogos(ids(s1.logoFiles));
    setRegistrationFiles(ids(s3.registrationFiles));
    setAgreementFiles(ids(s4.agreementFiles));
    setDocumentPhotos(ids(s4.photoFiles));
    setAddress(string(s2.postalAddress));
    setPin(string(s2.pinCode));
    setLatitude(s2.latitude === null || s2.latitude === undefined ? "" : String(s2.latitude));
    setLongitude(s2.longitude === null || s2.longitude === undefined ? "" : String(s2.longitude));
    setGeographyRef(data.geographyRef || string(s2.geographyRef));setSelectedState("");setSelectedDistrict("");
    setManager(string(s5.managerRef));
    setDepartments(ids(s6.departmentRefs));
    setAck(s7.reviewAcknowledged === true);
  }

  async function loadStatus(ref: string) {
    const state = await api<RegistrationStatus>("/branch-workflow/registrations/" + encodeURIComponent(ref) + "/status");
    setRegistrationStatus(state);
  }

  async function open(ref: string) {
    setError("");
    setMessage("");
    setSubmitKey("");
    setBusy(true);
    try {
      hydrate(await api<Detail>("/branches/drafts/" + encodeURIComponent(ref)));
      try {
        await loadStatus(ref);
      } catch {
        setRegistrationStatus(null);
        setSubmissionNotice("The approval timeline cannot be verified right now. Your saved draft remains available.");
      }
    } catch (e) {
      setSelected(null);
      setRegistrationStatus(null);
      setError(e instanceof Error ? e.message : "Draft cannot be verified.");
    } finally {
      setBusy(false);
    }
  }

  function locationStage():Record<string,unknown>{return {geographyRef:geographyRef||null,postalAddress:address,pinCode:pin,latitude:latitude.trim()?Number(latitude):null,longitude:longitude.trim()?Number(longitude):null};}
  function currentStage(): Record<string, unknown> {
    if (step === 1) {
      return {
        branchName: draftName,
        branchType,
        openingDate: openingDate || null,
        officialPhone,
        officialEmail,
        photoFiles: stagePhotos,
        logoFiles: stageLogos
      };
    }
    if (step === 2) return locationStage();
    if (step === 3) return { registrationFiles };
    if (step === 4) return { agreementFiles, photoFiles: documentPhotos };
    if (step === 5) return { managerRef: manager || null };
    if (step === 6) return { departmentRefs: departments };
    return { reviewAcknowledged: ack };
  }

  async function refreshAfterWrite(ref?: string | null) {
    if (ref) await open(ref);
    if(registrationView==="drafts")await load();
  }

  const editable=canManage&&(!selected||["DRAFT","RETURNED"].includes(selected.status));
  async function performDraft(command:Pending){
    if(busy)return null;setBusy(true);setError("");setMessage("");setPending(command);
    try{
      const result=await api<{recordRef:string;version:number}>(command.path,command.method,command.body);
      setPending(null);await refreshAfterWrite(result.recordRef);setStep(command.nextStep);
      setMessage("The registration revision was saved.");return result;
    }catch(e){
      if(e&&typeof e==="object"&&"status" in e&&typeof e.status==="number"&&[400,401,403,404,409,429].includes(e.status))setPending(null);
      setError(e instanceof Error?e.message:"Save unconfirmed. Check the original request.");return null;
    }finally{setBusy(false);}
  }
  async function handleSaveStep(advanceToNext=false){
    if(!editable||pending||busy)return null;
    if(!selected&&step!==1){setError("Save basic information first.");return null;}
    if((step===1||step===2)&&((latitude.trim()!==""&&(!Number.isFinite(Number(latitude))||Math.abs(Number(latitude))>90))||(longitude.trim()!==""&&(!Number.isFinite(Number(longitude))||Math.abs(Number(longitude))>180)))){setError("Enter valid coordinates.");return null;}
    const requestKey=fresh(),action=selected?"BRANCH_DRAFT_SAVE":"BRANCH_DRAFT_CREATE";
    return performDraft({action,requestKey,path:selected?"/branches/drafts/"+encodeURIComponent(selected.recordRef):"/branches/drafts",method:selected?"PATCH":"POST",body:{requestKey,...(selected?{expectedVersion:selected.version,step}:{}),stage:currentStage(),...(step===1?{locationStage:locationStage()}:{})},nextStep:advanceToNext?Math.min(7,step+1):step});
  }
  async function checkOriginal(){
    if(!pending||busy)return;
    const command=pending;setBusy(true);setError("");
    try{const result=await api<{status:string;recordRef:string|null}>("/branches/changes/"+command.action+"/"+encodeURIComponent(command.requestKey));
      if(result.status==="CONFIRMED"&&result.recordRef){setPending(null);await refreshAfterWrite(result.recordRef);setStep(command.nextStep);setMessage("Original draft save confirmed.");}
      else setError("Original save has not been confirmed. Retry the same request.");
    }catch{setError("Original save status is unavailable.");}finally{setBusy(false);}
  }
  function resetDraft(){
    if(busy||pending||submitKey)return;
    setSelected(null);setStep(1);setDraftName("");setBranchType("Branch Office");setOpeningDate("");setOfficialPhone("");setOfficialEmail("");setAddress("");setPin("");setLatitude("");setLongitude("");setGeographyRef("");setSelectedState("");setSelectedDistrict("");setStagePhotos([]);setStageLogos([]);setRegistrationFiles([]);setAgreementFiles([]);setDocumentPhotos([]);setManager("");setDepartments([]);setAck(false);setRegistrationStatus(null);setError("");setMessage("");
  }
  function captureLocation(){
    if(!navigator.geolocation){setError("Location access is unavailable; enter coordinates manually.");return;}
    navigator.geolocation.getCurrentPosition(p=>{setLatitude(p.coords.latitude.toFixed(6));setLongitude(p.coords.longitude.toFixed(6));setMessage("Device location captured. Confirm it represents the branch.");},()=>setError("Location permission or GPS is unavailable. Enter coordinates manually."),{enableHighAccuracy:true,timeout:15000,maximumAge:0});
  }
  async function submit() {
    if (!selected || !editable || !ack || submissionBusy || pending || busy) return;
    const saved=!submitKey&&selected.stages?.["7"]?.reviewAcknowledged!==true?await handleSaveStep(false):{recordRef:selected.recordRef,version:selected.version};
    if(!saved)return;
    const key = submitKey || fresh();
    setSubmitKey(key);
    setSubmissionBusy(true);
    setError("");
    setSubmissionNotice("");
    try {
      const outcome = await api<{ status: string; message?: string }>(
        "/branch-workflow/registrations/" + encodeURIComponent(saved.recordRef) + "/submit",
        "POST",
        { requestKey: key, expectedVersion: saved.version }
      );
      setSubmissionNotice(outcome.message ?? "The original submission state needs confirmation.");
      if (outcome.status !== "SUBMISSION_UNCONFIRMED") setSubmitKey("");
      await loadStatus(selected.recordRef);
      await load();
      setMessage(outcome.status==="SUBMISSION_UNCONFIRMED"?"Submission is unconfirmed. Check or retry the original request.":outcome.message??"Branch submission status updated.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Submission is unconfirmed.");
    } finally {
      setSubmissionBusy(false);
    }
  }

  // Calculate dynamic completion percentage
  const completionPercentage=Math.round(100*Object.keys(selected?.stages??{}).filter(k=>/^[1-7]$/.test(k)).length/7);

  const activeStepMeta = WIZARD_STEPS.find((s) => s.id === step) || WIZARD_STEPS[0];

  const locationFields=<div className="cg-branch-location-fields"><div className="cg-form-grid-2"><div className="cg-field-group"><label className="cg-field-label">State</label><CustomDropdown options={areas.filter(a=>a.level==="STATE").map(a=>({value:a.areaRef,label:a.name}))} value={effectiveState} placeholder="Select state" onChange={v=>{setSelectedState(v);setSelectedDistrict("");setGeographyRef("");}}/></div><div className="cg-field-group"><label className="cg-field-label">District</label><CustomDropdown options={areas.filter(a=>a.level==="DISTRICT"&&a.parentRef===effectiveState).map(a=>({value:a.areaRef,label:a.name}))} value={effectiveDistrict} placeholder="Select district" onChange={v=>{setSelectedDistrict(v);setGeographyRef("");}}/></div></div>
                <div className="cg-field-group"><label className="cg-field-label">Eligible Foundation Block</label><CustomDropdown options={blocks.map(a=>({value:a.areaRef,label:[a.name,ancestor(a.areaRef,"DISTRICT")?.name,ancestor(a.areaRef,"STATE")?.name].filter(Boolean).join(", ")}))} value={geographyRef} placeholder="Choose active block" onChange={setGeographyRef}/></div>
                <div className="cg-field-group"><label className="cg-field-label">Full address</label><textarea className="cg-form-textarea" value={address} onChange={e=>setAddress(e.target.value)}/></div><div className="cg-field-group"><label className="cg-field-label">PIN code</label><input className="cg-form-input no-icon" value={pin} maxLength={6} onChange={e=>setPin(e.target.value)}/></div>
                <div className="cg-field-group"><label className="cg-field-label">GPS / Map Location</label><button type="button" className="cg-btn-map-pick" disabled={busy||!editable} onClick={captureLocation}><MapPin size={14}/> Use device location</button><p>Confirm the coordinates below, or enter the branch coordinates manually.</p></div>
                <div className="cg-form-grid-2">
                  <div className="cg-field-group">
                    <label className="cg-field-label">Latitude</label>
                    <input
                      type="text"
                      className="cg-form-input no-icon"
                      placeholder="23.3441"
                      value={latitude}
                      onChange={(e) => setLatitude(e.target.value)}
                    />
                  </div>
                  <div className="cg-field-group">
                    <label className="cg-field-label">Longitude</label>
                    <input
                      type="text"
                      className="cg-form-input no-icon"
                      placeholder="85.3096"
                      value={longitude}
                      onChange={(e) => setLongitude(e.target.value)}
                    />
                  </div>
                </div></div>;
  return (
    <div className="cg-wizard-page">
      {/* Subtitle matching Image 1 */}
      <p className="cg-wizard-page-subtitle">Add a new branch to expand CareGanga Foundation's reach and impact.</p>

      {/* Notices */}
      {loading && <p role="status" className="cg-module-loading">Checking permitted Foundation branches...</p>}
      {pending&&<div role="alert"><p>Original save is unconfirmed.</p><button type="button" disabled={busy} onClick={()=>void checkOriginal()}>Check original save</button><button type="button" disabled={busy} onClick={()=>void performDraft(pending)}>Retry same request</button></div>}
      {dedicatedRoute&&<div className="cg-fin-toolbar-actions"><button type="button" className="cg-btn-cancel-wizard" disabled={busy||!!pending||!!submitKey||submissionBusy} onClick={()=>router.push("/admin/foundation/branches")}><X size={14}/> Back to Branches</button></div>}
      <div className="cg-fin-toolbar-actions cg-reference-view-switch" role="group" aria-label="Branch registration views">
        {([["wizard","Register Branch"],["drafts","Saved Registrations"],...(canReview?[["approvals","Branch Approvals"]]:[])] as ["wizard"|"drafts"|"approvals",string][]).map(([key,label])=><button type="button" key={key} aria-pressed={registrationView===key} disabled={busy||!!pending||!!submitKey||submissionBusy} onClick={()=>setRegistrationView(key)}>{label}</button>)}
      </div>
      <div hidden={registrationView!=="drafts"}>
      <section className="cg-wizard-form-card"><h2>Branch registrations</h2><button type="button" className="cg-btn-draft" disabled={busy||!!pending||!!submitKey||!canManage} onClick={()=>{resetDraft();setRegistrationView("wizard");}}>New draft</button>{drafts.length===0?<p>No saved registrations.</p>:drafts.map(d=><button type="button" className="cg-btn-draft" key={d.recordRef} disabled={busy||!!pending||!!submitKey} onClick={()=>{setRegistrationView("wizard");void open(d.recordRef);}}>{d.branchName} · {d.status.replaceAll("_"," ")} · Step {d.currentStep}</button>)}{nextOffset!==null&&<button type="button" disabled={busy} onClick={()=>void load(nextOffset)}>Load more registrations</button>}</section>
      {selected&&<section className="cg-wizard-form-card"><h2>Application status</h2><p>{registrationStatus?.status??selected.status}</p>{registrationStatus?.branch&&<p>Branch code: {registrationStatus.branch.branchCode}</p>}{registrationStatus?.approval&&<><p>Approval: {registrationStatus.approval.reference} · {registrationStatus.approval.status}</p>{registrationStatus.approval.history.map((v,i)=><p key={i}>{v.action} — {v.remarks}</p>)}</>}<button type="button" disabled={busy||!!pending} onClick={()=>void loadStatus(selected.recordRef).catch(()=>setError("Approval status unavailable."))}>Refresh status</button><BranchEvidenceHistory registrationRef={selected.recordRef} canRevoke={canReview&&!busy&&!pending}/></section>}

      </div>
      {canReview&&registrationView==="approvals"&&<div><BranchApprovalInbox/></div>}
      {!!error && (
        <div style={{ background: "#FEE2E2", color: "#B91C1C", padding: "0.75rem 1rem", borderRadius: "8px" }}>
          {error}
        </div>
      )}
      {!!message && (
        <div style={{ background: "#DCFCE7", color: "#15803D", padding: "0.75rem 1rem", borderRadius: "8px" }}>
          {message}
        </div>
      )}

      {/* Main 2-Column Layout */}
      <div className="cg-wizard-layout" hidden={registrationView!=="wizard"}>
        {/* LEFT COLUMN: Stepper + Form */}
        <div className="cg-wizard-left-col">
          {/* Top 7-Step Stepper Card */}
          <div className="cg-stepper-card">
            <div className="cg-stepper-track">
              {WIZARD_STEPS.map((s, idx) => {
                const isActive = step === s.id;
                const isDone = !!selected?.stages?.[String(s.id)];
                return (
                  <button
                    key={s.id}
                    type="button"
                    className={`cg-step-item ${isActive ? "active" : ""} ${isDone ? "done" : ""}`}
                    onClick={() => setStep(s.id)}
                    disabled={busy || !!pending || !!submitKey || (!selected && s.id > 1) || (!!selected&&s.id>selected.currentStep+1)}
                  >
                    <div className="cg-step-circle">{isDone ? <Check size={16} /> : s.id}</div>
                    <span className="cg-step-label">{s.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active Step Form Card */}
          <div className="cg-wizard-form-card">
            <div className="cg-step-header">
              <h2>
                {activeStepMeta.id}. {activeStepMeta.label}
              </h2>
              <p>{activeStepMeta.desc}</p>
            </div>

            {/* STEP 1: Basic Information */}
            {step === 1 && (
              <>
                <div className="cg-form-grid-2">
                  <div className="cg-field-group">
                    <label className="cg-field-label">
                      Branch Name <span className="req">*</span>
                    </label>
                    <div className="cg-field-input-box">
                      <Building2 size={16} />
                      <input
                        type="text"
                        className="cg-form-input"
                        placeholder="CareGanga Ranchi Branch"
                        value={draftName}
                        onChange={(e) => setDraftName(e.target.value)}
                        required
                      />
                    </div>
                    <span className="cg-field-helper">Enter official branch name (e.g. CareGanga Ranchi Branch)</span>
                  </div>

                  <div className="cg-field-group">
                    <label className="cg-field-label">
                      Branch Type <span className="req">*</span>
                    </label>
                    <CustomDropdown
                      options={BRANCH_TYPE_OPTIONS}
                      value={branchType}
                      onChange={(val) => setBranchType(val)}
                    />
                  </div>
                </div>

                <div className="cg-form-grid-3">
                  <div className="cg-field-group">
                    <label className="cg-field-label">
                      Opening Date <span className="req">*</span>
                    </label>
                    <div className="cg-field-input-box">
                      <Calendar size={16} />
                      <input
                        type="date"
                        className="cg-form-input"
                        value={openingDate}
                        onChange={(e) => setOpeningDate(e.target.value)}
                      />
                    </div>
                  </div>

                </div>
                <div className="cg-form-grid-2">
                  <div className="cg-field-group">
                    <label className="cg-field-label">
                      Official Phone <span className="req">*</span>
                    </label>
                    <div className="cg-field-input-box">
                      <Phone size={16} />
                      <input
                        type="tel"
                        className="cg-form-input"
                        placeholder="9876543210"
                        value={officialPhone}
                        onChange={(e) => setOfficialPhone(e.target.value)}
                      />
                    </div>
                  </div>

                  <div className="cg-field-group">
                    <label className="cg-field-label">
                      Official Email <span className="req">*</span>
                    </label>
                    <div className="cg-field-input-box">
                      <Mail size={16} />
                      <input
                        type="email"
                        className="cg-form-input"
                        placeholder="ranchi@careganga.com"
                        value={officialEmail}
                        onChange={(e) => setOfficialEmail(e.target.value)}
                      />
                    </div>
                  </div>
                </div>

                <section className="cg-branch-basic-location"><h3>Location & Address</h3><p className="cg-field-helper">Saved with Basic Information; confirm the location in the next stage.</p>{locationFields}</section>
                <div className="cg-field-group"><label className="cg-field-label">Branch photo / logo</label>{selected&&editable?<><BranchEvidenceUploader registrationRef={selected.recordRef} draftVersion={selected.version} classification="BRANCH_PHOTO" disabled={busy||!!pending} onVerified={ref=>setStagePhotos(old=>old.includes(ref)?old:[...old,ref])}/><BranchEvidenceUploader registrationRef={selected.recordRef} draftVersion={selected.version} classification="BRANCH_LOGO" disabled={busy||!!pending} onVerified={ref=>setStageLogos(old=>old.includes(ref)?old:[...old,ref])}/></>:<p>Save the basic information as a draft first to attach private images.</p>}<p>Verified attachments selected: {stagePhotos.length+stageLogos.length}</p></div>
              </>
            )}

            {/* STEP 2: Location & Contact */}
            {step === 2 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                <p style={{ fontSize: "0.875rem", color: "#475569" }}>
                  Confirm administrative Block / Subdivision geography and contact details for real-time field operations.
                </p>
                {locationFields}

              </div>
            )}

            {/* STEP 3: Official Photo & Registration Documents */}
            {step === 3 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                <p style={{ fontSize: "0.875rem", color: "#475569" }}>
                  Upload verified legal registration certificates for this branch.
                </p>
                {selected && canManage ? (
                  <BranchEvidenceUploader
                    registrationRef={selected.recordRef}
                    draftVersion={selected.version}
                    classification="REGISTRATION_PROOF"
                    onVerified={(ref) => setRegistrationFiles((old) => (old.includes(ref) ? old : [...old, ref]))}
                  />
                ) : (
                  <div style={{ padding: "1rem", background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: "8px", fontSize: "0.875rem", color: "#92400E" }}>
                    Please save Step 1 as a draft first to enable private document uploads.
                  </div>
                )}
                <span className="cg-field-helper">Uploaded registration documents: {registrationFiles.length}</span>
              </div>
            )}

            {/* STEP 4: Agreement & Documents */}
            {step === 4 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                <p style={{ fontSize: "0.875rem", color: "#475569" }}>
                  Attach signed lease agreements, MOU documents, and authorized branch site proofs.
                </p>
                {selected && canManage ? (
                  <BranchEvidenceUploader
                    registrationRef={selected.recordRef}
                    draftVersion={selected.version}
                    classification="AGREEMENT"
                    onVerified={(ref) => setAgreementFiles((old) => (old.includes(ref) ? old : [...old, ref]))}
                  />
                ) : (
                  <div style={{ padding: "1rem", background: "#FFFBEB", border: "1px solid #FDE68A", borderRadius: "8px", fontSize: "0.875rem", color: "#92400E" }}>
                    Please save Step 1 as a draft first to enable private agreement uploads.
                  </div>
                )}
                <span className="cg-field-helper">Uploaded agreements: {agreementFiles.length}</span>
              </div>
            )}

            {/* STEP 5: Appointment & Management */}
            {step === 5 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                <div className="cg-field-group">
                  <label className="cg-field-label">
                    Eligible Foundation Branch Manager <span className="req">*</span>
                  </label>
                  <CustomDropdown
                    options={managerOptions.map((x) => ({
                      value: x.value,
                      label: x.label
                    }))}
                    value={manager}
                    placeholder="Choose an authorized staff account"
                    onChange={(val) => setManager(val)}
                  />
                  <span className="cg-field-helper">Only verified CareGanga Foundation accounts can be assigned.</span>
                </div>
              </div>
            )}

            {/* STEP 6: Staff / Volunteers / Projects / Departments */}
            {step === 6 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                <p style={{ fontSize: "0.875rem", color: "#475569" }}>
                  Select Foundation departments operating under this branch:
                </p>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "0.75rem" }}>
                  {departmentOptions.map((d) => {
                    const isChecked = departments.includes(d.value);
                    return (
                      <label
                        key={d.value}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "0.5rem",
                          padding: "0.75rem",
                          background: isChecked ? "#EEF2FF" : "#F8FAFC",
                          borderRadius: "8px",
                          border: isChecked ? "1px solid #4F46E5" : "1px solid #E2E8F0",
                          cursor: "pointer"
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={(e) =>
                            setDepartments((prev) =>
                              e.target.checked ? [...prev, d.value] : prev.filter((id) => id !== d.value)
                            )
                          }
                        />
                        <span style={{ fontSize: "0.8125rem", fontWeight: 600, color: isChecked ? "#4338CA" : "#0F172A" }}>{d.label}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}

            {/* STEP 7: Review & Submit */}
            {step === 7 && (
              <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
                <p style={{ fontSize: "0.875rem", color: "#475569" }}>
                  Review all saved stages, attached evidence, and manager assignment before submitting.
                </p>
                <label
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "0.75rem",
                    padding: "1rem",
                    background: "#EFF6FF",
                    border: "1px solid #BFDBFE",
                    borderRadius: "8px",
                    cursor: "pointer"
                  }}
                >
                  <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} />
                  <span style={{ fontSize: "0.875rem", fontWeight: 600, color: "#1E40AF" }}>
                    I have reviewed all seven stages and verify the attached branch evidence is authentic.
                  </span>
                </label>
              </div>
            )}
          </div>

          {/* Bottom Setup Status Banner matching Image 2 */}
          <div className="cg-wizard-status-banner">
            <div className="cg-status-banner-left">
              <div className="cg-status-banner-icon">
                <Monitor size={20} />
              </div>
              <div className="cg-status-banner-text">
                <h4>Setup Status: {registrationStatus?.status??selected?.status??"Unsaved"}</h4>
                <p>
                  Your branch setup is saved as a draft. Complete every step and submit it for review to start the
                  approval workflow.
                </p>
              </div>
            </div>

            {/* Approval Workflow Track matching Image 2 */}
            <div className="cg-workflow-track">
              <div className="cg-workflow-step-node">
                <div className="cg-workflow-node-circle" style={{ background: "#4F46E5", color: "#FFFFFF" }}>
                  1
                </div>
                <span className="cg-workflow-node-label">Draft</span>
              </div>
              <div className="cg-workflow-line" />
              <div className="cg-workflow-step-node">
                <div className="cg-workflow-node-circle">2</div>
                <span className="cg-workflow-node-label">Verification</span>
              </div>
              <div className="cg-workflow-line" />
              <div className="cg-workflow-step-node">
                <div className="cg-workflow-node-circle">3</div>
                <span className="cg-workflow-node-label">Approval</span>
              </div>
              <div className="cg-workflow-line" />
              <div className="cg-workflow-step-node">
                <div className="cg-workflow-node-circle">4</div>
                <span className="cg-workflow-node-label">Certified</span>
              </div>
              <div className="cg-workflow-line" />
              <div className="cg-workflow-step-node">
                <div className="cg-workflow-node-circle">5</div>
                <span className="cg-workflow-node-label">Code Generated</span>
              </div>
            </div>
          </div>

          {/* Bottom Action Buttons matching Image 2 */}
          <div className="cg-wizard-actions">
            <button
              type="button"
              className="cg-btn-save-draft"
              disabled={busy||!!pending||!!submitKey||!editable}
              onClick={() => void handleSaveStep(false)}
            >
              <Save size={14} /> Save Draft
            </button>

            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
              <button
                type="button"
                className="cg-btn-cancel-wizard"
                disabled={busy||!!pending||!!submitKey||submissionBusy}
                onClick={() => {
                  if (dedicatedRoute) router.push("/admin/foundation/branches");
                  else if (onExit) onExit();
                }}
              >
                <X size={14} /> Cancel
              </button>

              {step < 7 ? (
                <button
                  type="button"
                  className="cg-btn-continue"
                  disabled={busy||!!pending||!!submitKey||!editable||draftName.trim().length<2}
                  onClick={() => void handleSaveStep(true)}
                >
                  Save & Continue <ArrowRight size={14} />
                </button>
              ) : (
                <button
                  type="button"
                  className="cg-btn-continue"
                  disabled={busy||!!pending||submissionBusy||!editable||!ack}
                  onClick={() => void submit()}
                >
                  Submit for Approval <ShieldCheck size={14} />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* RIGHT COLUMN: Branch Setup Summary Sidebar matching Image 1 */}
        <div className="cg-wizard-right-col">
          <div className="cg-summary-card">
            <div className="cg-summary-header">
              <h3>
                <ShieldCheck size={18} color="#2563EB" /> Branch Setup Summary
              </h3>
              <span className="cg-live-pill">• Live</span>
            </div>

            {/* Circular Progress Donut */}
            <div className="cg-progress-donut-wrap">
              <div className="cg-progress-ring">
                <span className="cg-progress-pct">{completionPercentage}%</span>
                <span className="cg-progress-sub">Completed</span>
              </div>
              <div className="cg-setup-status-box">
                <span className="cg-status-subhead">Setup Status</span>
                <span className="cg-status-draft-badge">
                  <Clock size={14} color="#64748B" /> {registrationStatus?.status??selected?.status??"Draft"}
                </span>
                <span className="cg-code-hint">
                  Branch Code <Copy size={11} />
                </span>
                <span style={{ fontSize: "0.7rem", color: "#64748B" }}>{registrationStatus?.branch?.branchCode??"Auto-generated after approval"}</span>
              </div>
            </div>

            {/* Key-Value Summary List */}
            <div className="cg-summary-meta-list">
              <div className="cg-summary-meta-item">
                <Building2 size={16} className="cg-summary-meta-icon" />
                <div className="cg-summary-meta-texts">
                  <span className="cg-summary-meta-label">Branch Name</span>
                  <span className="cg-summary-meta-val">{draftName.trim() || "—"}</span>
                </div>
              </div>

              <div className="cg-summary-meta-item">
                <Building2 size={16} className="cg-summary-meta-icon" />
                <div className="cg-summary-meta-texts">
                  <span className="cg-summary-meta-label">Branch Type</span>
                  <span className="cg-summary-meta-val">{branchType || "Branch Office"}</span>
                </div>
              </div>

              <div className="cg-summary-meta-item">
                <Calendar size={16} className="cg-summary-meta-icon" />
                <div className="cg-summary-meta-texts">
                  <span className="cg-summary-meta-label">Opening Date</span>
                  <span className="cg-summary-meta-val">{openingDate || "—"}</span>
                </div>
              </div>

              <div className="cg-summary-meta-item">
                <MapPin size={16} className="cg-summary-meta-icon" />
                <div className="cg-summary-meta-texts">
                  <span className="cg-summary-meta-label">State / District</span>
                  <span className="cg-summary-meta-val">
                    {[ancestor(geographyRef,"DISTRICT")?.name,ancestor(geographyRef,"STATE")?.name].filter(Boolean).join(", ")||"—"}
                  </span>
                </div>
              </div>

              <div className="cg-summary-meta-item">
                <Network size={16} className="cg-summary-meta-icon" />
                <div className="cg-summary-meta-texts">
                  <span className="cg-summary-meta-label">Subdivision</span>
                  <span className="cg-summary-meta-val">{ancestor(geographyRef,"SUBDIVISION")?.name||"—"}</span>
                </div>
              </div>

              <div className="cg-summary-meta-item">
                <Users size={16} className="cg-summary-meta-icon" />
                <div className="cg-summary-meta-texts">
                  <span className="cg-summary-meta-label">Assigned Manager</span>
                  <span className="cg-summary-meta-val">
                    {managerOptions.find((x) => x.value === manager)?.label || "Not assigned"}
                  </span>
                </div>
                <ChevronRight size={14} color="#94A3B8" />
              </div>
            </div>

            {/* 4 Metric Counters (2x2 Grid) matching Image 1 */}
            <div className="cg-metric-counter-grid">
              <div className="cg-metric-counter-card">
                <div className="cg-metric-counter-icon" style={{ background: "#F3E8FF", color: "#7C3AED" }}>
                  <Building2 size={14} />
                </div>
                <div className="cg-metric-counter-content">
                  <span className="cg-metric-counter-title">Departments</span>
                  <span className="cg-metric-counter-val">{departments.length} selected</span>
                </div>
              </div>

              <div className="cg-metric-counter-card">
                <div className="cg-metric-counter-icon" style={{ background: "#EFF6FF", color: "#2563EB" }}>
                  <Users size={14} />
                </div>
                <div className="cg-metric-counter-content">
                  <span className="cg-metric-counter-title">Employees</span>
                  <span className="cg-metric-counter-val">After activation</span>
                </div>
              </div>

              <div className="cg-metric-counter-card">
                <div className="cg-metric-counter-icon" style={{ background: "#FFF7ED", color: "#EA580C" }}>
                  <Users size={14} />
                </div>
                <div className="cg-metric-counter-content">
                  <span className="cg-metric-counter-title">Volunteers</span>
                  <span className="cg-metric-counter-val">After activation</span>
                </div>
              </div>

              <div className="cg-metric-counter-card">
                <div className="cg-metric-counter-icon" style={{ background: "#FAF5FF", color: "#9333EA" }}>
                  <Briefcase size={14} />
                </div>
                <div className="cg-metric-counter-content">
                  <span className="cg-metric-counter-title">Active Projects</span>
                  <span className="cg-metric-counter-val">After activation</span>
                </div>
              </div>
            </div>

            {/* Required Documents Checklist matching Image 1 */}
            <div className="cg-req-docs-section">
              <div className="cg-req-docs-header">
                <span style={{ display: "flex", alignItems: "center", gap: "0.35rem" }}>
                  <UploadCloud size={14} color="#64748B" /> Required Documents
                </span>
                <span style={{ color: "#64748B" }}>
                  {registrationFiles.length + agreementFiles.length + stageLogos.length} / 6 Uploaded
                </span>
              </div>

              <div className="cg-req-doc-item">
                <span>Registration Certificate</span>
                <span className={`cg-doc-status-dot ${registrationFiles.length > 0 ? "uploaded" : "pending"}`}>
                  • {registrationFiles.length > 0 ? "Uploaded" : "Pending"}
                </span>
              </div>

              <div className="cg-req-doc-item">
                <span>Identity Proof (Trust/Society)</span>
                <span className="cg-doc-status-dot pending">• Pending</span>
              </div>

              <div className="cg-req-doc-item">
                <span>Address Proof</span>
                <span className={`cg-doc-status-dot ${address.length > 5 ? "uploaded" : "pending"}`}>
                  • {address.length > 5 ? "Provided" : "Pending"}
                </span>
              </div>

              <div className="cg-req-doc-item">
                <span>Photo / Logo</span>
                <span className={`cg-doc-status-dot ${stageLogos.length > 0 ? "uploaded" : "pending"}`}>
                  • {stageLogos.length > 0 ? "Uploaded" : "Pending"}
                </span>
              </div>

              <div className="cg-req-doc-item">
                <span>Agreement Document</span>
                <span className={`cg-doc-status-dot ${agreementFiles.length > 0 ? "uploaded" : "pending"}`}>
                  • {agreementFiles.length > 0 ? "Uploaded" : "Pending"}
                </span>
              </div>

              <div className="cg-req-doc-item">
                <span>Other Documents</span>
                <span className="cg-doc-status-dot pending">• Pending</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
