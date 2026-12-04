import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import * as Crypto from "expo-crypto";
import {File,Paths} from "expo-file-system";
import * as Sharing from "expo-sharing";
import * as Location from "expo-location";
import { careGangaTheme as theme } from "../../../../../packages/design-tokens/src/index";
import { identityRequest } from "../identity-access/http-client";
import {
  IconArrowLeft,
  IconCheckCircle,
  IconXCircle,
  IconClock,
  IconBuilding,
  IconUsers,
  IconSearch,
  IconFilter,
  IconRefresh,
  IconPlusCircle,
  IconChevronRight,
  IconCalendar,
  IconFileText,
  IconShieldCheck,
  IconSend,
  IconMapPin,
  IconDownload,
  IconExternalLink,
  IconMoreHorizontal,
  IconPencil,
  IconMap,
  IconTrendingUp
} from "../dashboard/dashboard-icons";
import { NativeCustomDropdown, NativeDropdownOption } from "../../shared/native-custom-dropdown";
import { BranchNativeUploader } from "./branch-native-uploader";
import { BranchNativeEvidenceHistory } from "./branch-native-evidence-history";
import { BranchStaffAccessNative } from "./branch-staff-access-native";

type OperatingBranch = {
  branchRef: string;
  branchName: string;
  branchCode: string;
  status: string;
  version: number;
  branchType: string;
  openingDate: string | null;
  areaName: string | null;
  stateName: string | null;
  districtName: string | null;
  managerName: string | null;
};

type BranchDirectoryAnalytics={stateCount:number;stateSummary:{value:string;label:string;total:number}[];districtOptions:{value:string;label:string;stateRef:string}[];managerOptions:{value:string;label:string}[];staffCount:number|null;};
type BranchTotals = {
  total: number;
  active: number;
  inactive: number;
  closed: number;
};

type BranchDetail = OperatingBranch & {
  staffCount: number | null;
  openingDate: string | null;
  geographyRef: string;
  postalAddress: string;
  pinCode: string | null;
  latitude: number | null;
  longitude: number | null;
  officialPhone: string;
  officialEmail: string;
  managerRef: string;
  managerName: string | null;
  evidenceVersions: { fileRef: string; revision: number; classification: string }[];
};

type BranchAssociation={departmentRef:string;name:string;kind:string;active:boolean;headDisplayName:string|null;description:string;version:number;openingDate:string|null;geographyRef:string|null;parentRef:string|null;headAccountRef:string|null};
type BranchDepartmentEdit={record:BranchAssociation|null;name:string;kind:string;description:string;openingDate:string;geographyRef:string;parentRef:string;headAccountRef:string;active:boolean};
type BranchLink={linkRef:string;departmentRef:string;name:string;kind:string;endedAt:string|null};
type BranchHistory={version:number;changedAt:string};
type BranchParticipant={participationRef:string;displayName:string|null;officeRole:string;activeUntil:string|null};
type BranchEdit={branchName:string;branchType:string;openingDate:string;postalAddress:string;pinCode:string;latitude:string;longitude:string;officialPhone:string;officialEmail:string;geographyRef:string;managerRef:string};
type BranchWrite={branchRef:string;method:"POST"|"PATCH";path:string;body:Record<string,unknown>};
type Draft = {
  recordRef: string;
  branchName: string;
  branchType: string;
  version: number;
  status: string;
  currentStep: number;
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
const branchTypes=["Branch Office","Regional Office","Head Office","District Hub","City Center"];
type Pending = { action: "BRANCH_DRAFT_CREATE" | "BRANCH_DRAFT_SAVE"; requestKey: string; path:string;method:"POST"|"PATCH";body:Record<string,unknown>;nextStep:number };
type Status = {
  status: string;
  branch: { branchCode: string; status: string } | null;
  approval: {
    reference: string;
    status: string;
    revision: number;
    history: { action: string; remarks: string; at: string }[];
  } | null;
  submissions: { revision: number; status: string }[];
};

type Props = {
  token: string;
  canManage: boolean;
  canAdmin: boolean;
  onExit: () => void;
  onExpired: () => void;
};

const titles = [
  "Basic Information",
  "Location & Contact",
  "Official Photo & Registration",
  "Agreement & Documents",
  "Appointment & Management",
  "Staff / Volunteers / Projects",
  "Review & Submit"
];

async function api<T>(
  token: string,
  path: string,
  method: "GET" | "POST" | "PATCH" = "GET",
  body?: object
): Promise<T> {
  let response: Response;
  try {
    response = await identityRequest("/api/foundation-structure/" + path, {
      method,
      headers: {
        Authorization: "Bearer " + token,
        ...(body ? { "Content-Type": "application/json" } : {})
      },
      ...(body ? { body: JSON.stringify(body) } : {})
    });
  } catch {
    throw Error(method === "GET" ? "UNAVAILABLE" : "UNKNOWN");
  }
  if (response.status === 401) throw Error("EXPIRED");
  if (response.status === 403) throw Error("DENIED");
  if (response.status === 409) throw Error("CONFLICT");
  if (response.status === 400) throw Error("INVALID");
  if (!response.ok) throw Error(method === "GET" ? "UNAVAILABLE" : "UNKNOWN");
  try {
    return (await response.json()) as T;
  } catch {
    throw Error(method === "GET" ? "UNAVAILABLE" : "UNKNOWN");
  }
}

function friendly(error: unknown): string {
  const val = error instanceof Error ? error.message : "UNAVAILABLE";
  return (
    ({
      DENIED: "Your role does not permit this branch action.",
      CONFLICT: "The draft changed. Refresh before saving.",
      INVALID: "Check the branch fields and eligible selections.",
      UNKNOWN: "The result is uncertain. Check the original request before retrying.",
      UNAVAILABLE: "Branch information cannot be verified now.",
      EXPIRED: "Your session expired. Please sign in again."
    } as Record<string, string>)[val] ?? "The branch service is unavailable."
  );
}

const value = (x: unknown) => (typeof x === "string" ? x : "");
const list = (x: unknown): string[] =>
  Array.isArray(x) ? x.filter((v): v is string => typeof v === "string") : [];

export function BranchRegistrationScreen({
  token,
  canManage,
  canAdmin,
  onExit,
  onExpired
}: Props) {
  // Main view mode: "OPERATING" (Locations & details), "DRAFTS" (Draft list), "WIZARD" (7-stage wizard)
  const [mode, setMode] = useState<"OPERATING" | "DRAFTS" | "WIZARD">("OPERATING");

  // Operating Branches Data
  const [operatingBranches, setOperatingBranches] = useState<OperatingBranch[]>([]);
  const [operatingTotals, setOperatingTotals] = useState<BranchTotals | null>(null);
  const [selectedOperating, setSelectedOperating] = useState<BranchDetail | null>(null);
  const [branchEdit,setBranchEdit]=useState<BranchEdit|null>(null);
  const [branchDepartmentEdit,setBranchDepartmentEdit]=useState<BranchDepartmentEdit|null>(null);
  const [branchWrite,setBranchWrite]=useState<BranchWrite|null>(null);
  const [branchAssociations,setBranchAssociations]=useState<BranchAssociation[]>([]);
  const [branchLinks,setBranchLinks]=useState<BranchLink[]>([]);
  const [branchHistory,setBranchHistory]=useState<BranchHistory[]>([]);
  const [focusedBranchDepartment,setFocusedBranchDepartment]=useState("");
  const [branchParticipants,setBranchParticipants]=useState<BranchParticipant[]>([]);
  const [participantAccount,setParticipantAccount]=useState("");
  const [participantRole,setParticipantRole]=useState("");
  const [associationError,setAssociationError]=useState("");
  const [associationNext,setAssociationNext]=useState<number|null>(null);
  const [linkChoice,setLinkChoice]=useState("");
  const [operatingFilters,setOperatingFilters]=useState({state:"ALL",district:"ALL",manager:"ALL",from:"",to:""});
  const [appliedFilters,setAppliedFilters]=useState({state:"ALL",district:"ALL",manager:"ALL",from:"",to:""});
  const [operatingSearch, setOperatingSearch] = useState("");
  const [operatingStatusFilter, setOperatingStatusFilter] = useState("ALL");
  const [, setOperatingDetailTab] = useState<
    "overview" | "team" | "departments" | "projects" | "documents"
  >("overview");

  // Drafts & Wizard Data
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [nextDraftOffset, setNextDraftOffset] = useState<number | null>(null);
  const [selected, setSelected] = useState<Detail | null>(null);
  const [step, setStep] = useState(1);

  // Wizard fields
  const [name, setName] = useState("");
  const [branchType, setBranchType] = useState("");
  const [openingDate, setOpeningDate] = useState("");
  const [phone, setPhone] = useState("");
  const [officialEmail, setOfficialEmail] = useState("");
  const [photos, setPhotos] = useState<string[]>([]);
  const [logos, setLogos] = useState<string[]>([]);

  const [registrationFiles, setRegistrationFiles] = useState<string[]>([]);
  const [agreementFiles, setAgreementFiles] = useState<string[]>([]);
  const [extraPhotos, setExtraPhotos] = useState<string[]>([]);
  const [status, setStatus] = useState<Status | null>(null);
  const [submissionKey, setSubmissionKey] = useState("");
  const [submissionBusy, setSubmissionBusy] = useState(false);
  const [area, setArea] = useState("");
  const [address, setAddress] = useState("");
  const [pin, setPin] = useState("");
  const [latitude, setLatitude] = useState("");
  const [longitude, setLongitude] = useState("");
  const [manager, setManager] = useState("");
  const [departmentRefs, setDepartmentRefs] = useState<string[]>([]);
  const [reviewed, setReviewed] = useState(false);

  // Option lists
  const [areas, setAreas] = useState<Area[]>([]);
  const [wizardState,setWizardState]=useState(""),[wizardDistrict,setWizardDistrict]=useState("");
  const areaById=useMemo(()=>new Map(areas.map(a=>[a.areaRef,a])),[areas]);
  function ancestor(ref:string,level:string){let current=areaById.get(ref);for(let i=0;i<8&&current;i++){if(current.level===level)return current;current=current.parentRef?areaById.get(current.parentRef):undefined;}return undefined;}
  const effectiveState=wizardState||ancestor(area,"STATE")?.areaRef||"",effectiveDistrict=wizardDistrict||ancestor(area,"DISTRICT")?.areaRef||"";
  const eligibleBlocks=areas.filter(a=>a.level==="BLOCK"&&(!effectiveState||ancestor(a.areaRef,"STATE")?.areaRef===effectiveState)&&(!effectiveDistrict||ancestor(a.areaRef,"DISTRICT")?.areaRef===effectiveDistrict));
  const [managers, setManagers] = useState<Option[]>([]);
  const [departments, setDepartments] = useState<Option[]>([]);

  // UI state
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [operatingTypeFilter, setOperatingTypeFilter] = useState("ALL");
  const [appliedOperatingSearch,setAppliedOperatingSearch]=useState("");
  const [operatingAnalytics,setOperatingAnalytics]=useState<(BranchDirectoryAnalytics&{branchTypes:{name:string;total:number}[]})|null>(null);
  const [nextOperatingOffset,setNextOperatingOffset]=useState<number|null>(null);
  const operatingGeneration=useRef(0);


  // Load Operating Branches
  const loadOperating = useCallback(async (offset=0) => {
    const generation=++operatingGeneration.current;
    try {
      const res = await api<{
        branches: OperatingBranch[];
        nextOffset: number | null;
        totals: BranchTotals;branchTypes:{name:string;total:number}[];
      }&BranchDirectoryAnalytics>(token, "operating-branches?offset="+offset+(operatingStatusFilter==="ALL"?"":"&status="+encodeURIComponent(operatingStatusFilter))+(operatingTypeFilter==="ALL"?"":"&type="+encodeURIComponent(operatingTypeFilter))+(appliedOperatingSearch?"&search="+encodeURIComponent(appliedOperatingSearch):"")+Object.entries(appliedFilters).filter(([,v])=>v&&v!=="ALL").map(([k,v])=>"&"+k+"="+encodeURIComponent(v)).join(""));
      if(generation!==operatingGeneration.current)return;
      setOperatingBranches(prev=>offset===0?res.branches:[...prev,...res.branches.filter(b=>!prev.some(p=>p.branchRef===b.branchRef))]);
      setOperatingTotals(res.totals || null);setOperatingAnalytics(res);setNextOperatingOffset(res.nextOffset);
    } catch {
      if(generation!==operatingGeneration.current)return;
      setOperatingBranches([]);setOperatingTotals(null);setOperatingAnalytics(null);setNextOperatingOffset(null);setMessage("Operating branches cannot be verified.");
    }
  }, [token,operatingStatusFilter,operatingTypeFilter,appliedOperatingSearch,appliedFilters]);

  // Load Drafts
  const loadDrafts = useCallback(
    async (offset = 0) => {
      const response = await api<{ drafts: Draft[]; nextOffset: number | null }>(
        token,
        "branches/drafts?offset=" + offset
      );
      if (!Array.isArray(response.drafts)) throw Error("UNAVAILABLE");
      setDrafts((prev) =>
        offset === 0
          ? response.drafts
          : [
              ...prev.filter(
                (item) => !response.drafts.some((inc) => inc.recordRef === item.recordRef)
              ),
              ...response.drafts
            ]
      );
      setNextDraftOffset(response.nextOffset);
    },
    [token]
  );

  useEffect(() => {
    let alive = true;
    setLoading(true);
    Promise.allSettled([loadOperating(), loadDrafts()])
      .catch((err) => {
        if (alive) {
          setMessage(friendly(err));
          if (err instanceof Error && err.message === "EXPIRED") onExpired();
        }
      })
      .finally(() => {
        if (alive) setLoading(false);
      });

    if (canManage) {
      void Promise.allSettled([
        (async()=>{const records:Area[]=[];let offset:number|null=0;do{const page:{areas:Area[];nextOffset:number|null}=await api(token,"geography?offset="+offset);if(!Array.isArray(page.areas)||(page.nextOffset!==null&&(!Number.isInteger(page.nextOffset)||page.nextOffset<=offset)))throw Error("Geography list unavailable");records.push(...page.areas.filter(a=>a.status==="ACTIVE"));offset=page.nextOffset;}while(alive&&offset!==null&&offset<=50000);if(alive)setAreas(records);})(),
        api<{ options: Option[] }>(token, "branches/managers/options").then((x) => {
          if (alive) setManagers(x.options);
        }),
        api<{ options: Option[] }>(token, "branches/department-options").then((x) => {
          if (alive) setDepartments(x.options);
        })
      ]);
    }
    return () => {
      alive = false;
    };
  }, [loadOperating, loadDrafts, token, canManage, onExpired]);

  useEffect(() => {
    const subscription = BackHandler.addEventListener("hardwareBackPress", () => {
      if (selectedOperating) {
        if(branchWrite||busy)return true;
        setSelectedOperating(null);
        return true;
      }
      if (selected || mode === "WIZARD") {
        setMode("OPERATING");
        setSelected(null);
        return true;
      }
      onExit();
      return true;
    });
    return () => subscription.remove();
  }, [selectedOperating, selected, mode, onExit,branchWrite,busy]);

  async function loadBranchAssociations(ref:string,offset=0){
    try{
      const base="operating-branches/"+encodeURIComponent(ref);
      const d=await api<{departments:BranchAssociation[];nextOffset:number|null}>(token,base+"/departments?offset="+offset);
      setBranchAssociations(old=>offset===0?d.departments:[...old,...d.departments]);
      setAssociationNext(d.nextOffset);
      if(offset===0){
        const [links,history]=await Promise.all([api<{links:BranchLink[]}>(token,base+"/department-links"),api<{history:BranchHistory[]}>(token,base+"/revisions")]);
        setBranchLinks(links.links);setBranchHistory(history.history);
      }
      setAssociationError("");
    }catch(e){setAssociationError(friendly(e));}
  }
  async function loadBranchParticipants(branchRef:string,departmentRef:string){
    setFocusedBranchDepartment(departmentRef);setBranchParticipants([]);
    try{const r=await api<{participants:BranchParticipant[]}>(token,"operating-branches/"+branchRef+"/departments/"+departmentRef+"/participants");setBranchParticipants(r.participants);}
    catch(e){setAssociationError(friendly(e));if(e instanceof Error&&e.message==="EXPIRED")onExpired();}
  }
  function beginBranchEdit(b:BranchDetail){
    setBranchEdit({branchName:b.branchName,branchType:b.branchType,openingDate:b.openingDate??"",postalAddress:b.postalAddress,pinCode:b.pinCode??"",latitude:b.latitude===null?"":String(b.latitude),longitude:b.longitude===null?"":String(b.longitude),officialPhone:b.officialPhone,officialEmail:b.officialEmail,geographyRef:b.geographyRef,managerRef:b.managerRef});
  }
  async function sendBranchWrite(command:BranchWrite){
    if(busy)return;
    setBusy(true);setMessage("");setBranchWrite(command);
    try{
      await api(token,command.path,command.method,command.body);
      setBranchWrite(null);setBranchEdit(null);setBranchDepartmentEdit(null);
      const detail=await api<BranchDetail>(token,"operating-branches/"+encodeURIComponent(command.branchRef));
      setSelectedOperating(detail);
      await loadBranchAssociations(command.branchRef);if(focusedBranchDepartment)await loadBranchParticipants(command.branchRef,focusedBranchDepartment);await loadOperating();
      setMessage("Operating branch change confirmed.");
    }catch(e){
      if(e instanceof Error&&["DENIED","CONFLICT","INVALID","EXPIRED"].includes(e.message))setBranchWrite(null);
      setMessage(friendly(e));if(e instanceof Error&&e.message==="EXPIRED")onExpired();
    }finally{setBusy(false);}
  }
  function changeBranch(path:string,method:"POST"|"PATCH",body:Record<string,unknown>){
    if(!selectedOperating||branchWrite||busy)return;
    void sendBranchWrite({branchRef:selectedOperating.branchRef,path,method,body:{...body,requestKey:Crypto.randomUUID()}});
  }
  // Open single operating branch detail
  async function openOperatingDetail(branchRef: string) {
    setBusy(true);
    setMessage("");
    try {
      const detail = await api<BranchDetail>(
        token,
        "operating-branches/" + encodeURIComponent(branchRef)
      );
      setSelectedOperating(detail);setBranchEdit(null);setBranchWrite(null);setBranchAssociations([]);setBranchLinks([]);setBranchHistory([]);setLinkChoice("");setFocusedBranchDepartment("");setBranchParticipants([]);setParticipantAccount("");setParticipantRole("");setBranchDepartmentEdit(null);
      setOperatingDetailTab("overview");await loadBranchAssociations(branchRef);
    } catch (e) {
      setMessage(friendly(e));
      if (e instanceof Error && e.message === "EXPIRED") onExpired();
    } finally {
      setBusy(false);
    }
  }

  // Hydrate draft wizard
  function hydrate(detail: Detail) {
    const stages = detail.stages ?? {};
    const s1 = stages["1"] ?? {};
    const s2 = stages["2"] ?? {};
    const s3 = stages["3"] ?? {};
    const s4 = stages["4"] ?? {};
    const s5 = stages["5"] ?? {};
    const s6 = stages["6"] ?? {};
    const s7 = stages["7"] ?? {};
    setSelected(detail);
    setStep(Math.max(1, Math.min(7, detail.currentStep)));
    setName(value(s1.branchName));
    setBranchType(value(s1.branchType));
    setOpeningDate(value(s1.openingDate));
    setPhone(value(s1.officialPhone));
    setOfficialEmail(value(s1.officialEmail));
    setPhotos(list(s1.photoFiles));
    setLogos(list(s1.logoFiles));
    setRegistrationFiles(list(s3.registrationFiles));
    setAgreementFiles(list(s4.agreementFiles));
    setExtraPhotos(list(s4.photoFiles));
    setArea(value(s2.geographyRef));setWizardState("");setWizardDistrict("");
    setAddress(value(s2.postalAddress));
    setPin(value(s2.pinCode));
    setLatitude(s2.latitude === null || s2.latitude === undefined ? "" : String(s2.latitude));
    setLongitude(s2.longitude === null || s2.longitude === undefined ? "" : String(s2.longitude));
    setManager(value(s5.managerRef));
    setDepartmentRefs(list(s6.departmentRefs));
    setReviewed(s7.reviewAcknowledged === true);
  }

  async function openDraft(reference: string) {
    setBusy(true);
    setMessage("");
    setSubmissionKey("");
    try {
      hydrate(await api<Detail>(token, "branches/drafts/" + encodeURIComponent(reference)));
      setMode("WIZARD");
      try {
        await loadStatus(reference);
      } catch {
        setStatus(null);
      }
    } catch (error) {
      setSelected(null);
      setStatus(null);
      setMessage(friendly(error));
      if (error instanceof Error && error.message === "EXPIRED") onExpired();
    } finally {
      setBusy(false);
    }
  }

  function renderLocationFields(){return (<View style={{ gap: 10, marginTop: 6 }}><NativeCustomDropdown label="State" options={areas.filter(a=>a.level==="STATE").map(a=>({value:a.areaRef,label:a.name}))} value={effectiveState} onChange={v=>{if(editable&&!busy&&!pending){setWizardState(v);setWizardDistrict("");setArea("");}}}/>
                  <NativeCustomDropdown label="District" options={areas.filter(a=>a.level==="DISTRICT"&&a.parentRef===effectiveState).map(a=>({value:a.areaRef,label:a.name}))} value={effectiveDistrict} onChange={v=>{if(editable&&!busy&&!pending){setWizardDistrict(v);setArea("");}}}/>
                  <NativeCustomDropdown label="Foundation block" options={eligibleBlocks.map(a=>({value:a.areaRef,label:[a.name,ancestor(a.areaRef,"DISTRICT")?.name].filter(Boolean).join(", ")}))} value={area} onChange={v=>{if(editable&&!busy&&!pending)setArea(v);}}/><Pressable style={styles.button} disabled={busy||!editable} onPress={()=>void captureLocation()}><Text style={styles.buttonText}>Use device location</Text></Pressable><Text style={styles.help}>Confirm GPS coordinates or enter them manually.</Text>
                    <View style={styles.field}>
                      <Text style={styles.label}>Full Postal Address *</Text>
                      <TextInput
                        style={[styles.input, { height: 72, textAlignVertical: "top" }]}
                        value={address}
                        onChangeText={setAddress}
                        multiline
                        placeholder="Complete street address, landmark, building name..."
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                    <View style={styles.field}>
                      <Text style={styles.label}>PIN Code *</Text>
                      <TextInput
                        style={styles.input}
                        value={pin}
                        onChangeText={setPin}
                        keyboardType="numeric"
                        placeholder="6-digit PIN code"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                    <View style={styles.field}>
                      <Text style={styles.label}>Latitude</Text>
                      <TextInput
                        style={styles.input}
                        value={latitude}
                        onChangeText={setLatitude}
                        placeholder="e.g. 23.3441"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                      />
                    </View>
                    <View style={styles.field}>
                      <Text style={styles.label}>Longitude</Text>
                      <TextInput
                        style={styles.input}
                        value={longitude}
                        onChangeText={setLongitude}
                        placeholder="e.g. 85.3096"
                        placeholderTextColor="#94A3B8"
                        keyboardType="numeric"
                      />
                    </View>
                  </View>);}
  function locationStage():Record<string,unknown>{return {geographyRef:area||null,postalAddress:address,pinCode:pin,latitude:latitude.trim()?Number(latitude):null,longitude:longitude.trim()?Number(longitude):null};}
  function stage(): Record<string, unknown> {
    if (step === 1)
      return {
        branchName: name,
        branchType,
        openingDate: openingDate || null,
        officialPhone: phone,
        officialEmail,
        photoFiles: photos,
        logoFiles: logos
      };
    if (step === 2) return locationStage();
    if (step === 3) return { registrationFiles };
    if (step === 4) return { agreementFiles, photoFiles: extraPhotos };
    if (step === 5) return { managerRef: manager || null };
    if (step === 6) return { departmentRefs };
    return { reviewAcknowledged: reviewed };
  }

  const editable=canManage&&(!selected||["DRAFT","RETURNED"].includes(selected.status));
  async function performDraft(command:Pending){
    if(busy)return null;setBusy(true);setMessage("");setPending(command);
    try{
      const result=await api<{recordRef:string;version:number}>(token,command.path,command.method,command.body);
      setPending(null);await loadDrafts();await openDraft(result.recordRef);setStep(command.nextStep);setMessage("The registration revision was saved.");return result;
    }catch(e){
      if(e instanceof Error&&["DENIED","CONFLICT","INVALID","EXPIRED"].includes(e.message))setPending(null);
      setMessage(friendly(e));if(e instanceof Error&&e.message==="EXPIRED")onExpired();return null;
    }finally{setBusy(false);}
  }
  async function write(advance=false){
    if(pending||busy||!editable)return null;
    if(!selected&&step!==1){setMessage("Save basic information first.");return null;}
    if((step===1||step===2)&&((latitude.trim()!==""&&(!Number.isFinite(Number(latitude))||Math.abs(Number(latitude))>90))||(longitude.trim()!==""&&(!Number.isFinite(Number(longitude))||Math.abs(Number(longitude))>180)))){setMessage("Enter valid coordinates.");return null;}
    const requestKey=Crypto.randomUUID();
    return performDraft({action:selected?"BRANCH_DRAFT_SAVE":"BRANCH_DRAFT_CREATE",requestKey,path:selected?"branches/drafts/"+encodeURIComponent(selected.recordRef):"branches/drafts",method:selected?"PATCH":"POST",body:{requestKey,...(selected?{expectedVersion:selected.version,step}:{}),stage:stage(),...(step===1?{locationStage:locationStage()}:{})},nextStep:advance?Math.min(7,step+1):step});
  }
  async function checkOriginal(){
    if(!pending||busy)return;const command=pending;setBusy(true);
    try{const r=await api<{status:string;recordRef:string|null}>(token,"branches/changes/"+command.action+"/"+encodeURIComponent(command.requestKey));
      if(r.status==="CONFIRMED"&&r.recordRef){setPending(null);await loadDrafts();await openDraft(r.recordRef);setStep(command.nextStep);setMessage("Original draft save confirmed.");}
      else setMessage("Save not confirmed. Retry the same request.");
    }catch(e){setMessage(friendly(e));}finally{setBusy(false);}
  }
  function resetDraft(){
    if(busy||pending||submissionKey)return;setMode("WIZARD");setSelected(null);setStep(1);setName("");setBranchType("Branch Office");setOpeningDate("");setPhone("");setOfficialEmail("");setAddress("");setPin("");setLatitude("");setLongitude("");setArea("");setWizardState("");setWizardDistrict("");setPhotos([]);setLogos([]);setRegistrationFiles([]);setAgreementFiles([]);setExtraPhotos([]);setManager("");setDepartmentRefs([]);setReviewed(false);setStatus(null);setMessage("");
  }
  async function captureLocation(){
    try{const permission=await Location.requestForegroundPermissionsAsync();if(!permission.granted){setMessage("Location permission denied. Enter coordinates manually.");return;}const p=await Location.getCurrentPositionAsync({accuracy:Location.Accuracy.High});setLatitude(p.coords.latitude.toFixed(6));setLongitude(p.coords.longitude.toFixed(6));setMessage("Device location captured. Confirm it represents the branch.");}
    catch{setMessage("GPS unavailable. Enter coordinates manually.");}
  }

  async function loadStatus(reference: string) {
    const current = await api<Status>(
      token,
      "branch-workflow/registrations/" + encodeURIComponent(reference) + "/status"
    );
    setStatus(current);
  }

  async function submit() {
    if (!selected || !editable || !reviewed || submissionBusy || pending || busy) return;
    const saved=!submissionKey&&selected.stages?.["7"]?.reviewAcknowledged!==true?await write(false):{recordRef:selected.recordRef,version:selected.version};
    if(!saved)return;
    const k = submissionKey || Crypto.randomUUID();
    setSubmissionKey(k);
    setSubmissionBusy(true);
    setMessage("");
    try {
      const result = await api<{ status: string; message?: string }>(
        token,
        "branch-workflow/registrations/" + encodeURIComponent(saved.recordRef) + "/submit",
        "POST",
        { requestKey: k, expectedVersion: saved.version }
      );
      setMessage(result.message ?? "The original submission needs verification.");
      if (result.status !== "SUBMISSION_UNCONFIRMED") setSubmissionKey("");
      await loadStatus(selected.recordRef);
      await loadDrafts();
    } catch (e) {
      setMessage(friendly(e));
      if (e instanceof Error && e.message === "EXPIRED") onExpired();
    } finally {
      setSubmissionBusy(false);
    }
  }

  // Filtered Operating branches
  const filteredOperating=operatingBranches;

  const statusDropdownOptions: NativeDropdownOption[] = [
    { value: "ALL", label: "All Status" },
    { value: "ACTIVE", label: "Active" },
    { value: "INACTIVE", label: "Inactive" },
    { value: "CLOSED", label: "Closed" }
  ];

  const typeDropdownOptions: NativeDropdownOption[] = [{value:"ALL",label:"All Types"},...(operatingAnalytics?.branchTypes??[]).map(t=>({value:t.name,label:t.name}))];
  async function exportBranches(){
    if(busy)return;setBusy(true);setMessage("");
    let file:File|undefined;
    try{
      if(!await Sharing.isAvailableAsync())throw Error("File sharing is unavailable on this device.");
      const parts:string[]=[];let offset:number|null=0;
      do{
        const page:{csv:string;nextOffset:number|null}=await api(token,"operating-branches/export?offset="+offset);
        parts.push(parts.length?page.csv.slice(page.csv.indexOf("\r\n")+2):page.csv);
        if(page.nextOffset!==null&&page.nextOffset<=offset)throw Error("Export could not be verified.");
        offset=page.nextOffset;
      }while(offset!==null&&offset<=50000);
      if(offset!==null)throw Error("Export exceeds the supported limit.");
      file=new File(Paths.cache,"CareGanga-approved-branches-"+Crypto.randomUUID()+".csv");file.create();await file.write(parts.join("\r\n"));
      await Sharing.shareAsync(file.uri,{mimeType:"text/csv",dialogTitle:"Export authorized branches"});
    }catch(e){setMessage(friendly(e));}finally{try{file?.delete();}catch{}setBusy(false);}
  }

  const totalBranches = operatingTotals?.total || operatingBranches.length || 0;
  const activeBranches =
    operatingTotals?.active ?? operatingBranches.filter((b) => b.status === "ACTIVE").length;
  const inactiveBranches =
    operatingTotals?.inactive ?? operatingBranches.filter((b) => b.status === "INACTIVE").length;
  const closedBranches =
    operatingTotals?.closed ?? operatingBranches.filter((b) => b.status === "CLOSED").length;

  function renderStatusBadge(st: string) {
    const s = st.toLowerCase();
    const isAct = s === "active";
    const isClosed = s === "closed";
    return (
      <View
        style={[
          styles.badge,
          isAct ? styles.badgeActive : isClosed ? styles.badgeClosed : styles.badgeInactive
        ]}
      >
        <Text
          style={[
            styles.badgeText,
            isAct
              ? styles.badgeTextActive
              : isClosed
              ? styles.badgeTextClosed
              : styles.badgeTextInactive
          ]}
        >
          {st.replace(/_/g, " ")}
        </Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.page} edges={["left","right"]}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          {/* Header Row */}
          <View style={styles.headerRow}>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Back"
              onPress={() => {
                if (selectedOperating) {
                  if(branchWrite||busy)return;
                  setSelectedOperating(null);
                  return;
                }
                if (selected || mode === "WIZARD") {
                  setMode("OPERATING");
                  setSelected(null);
                  return;
                }
                onExit();
              }}
              disabled={busy}
              style={styles.backBtn}
            >
              <IconArrowLeft size={18} color="#334155" />
            </Pressable>
            <View style={styles.headerInfo}>
              <Text accessibilityRole="header" style={styles.title}>
                Branches / Locations
              </Text>
              <Text style={styles.help}>Command Center & Control Panel</Text>
            </View>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Refresh"
              onPress={() => {
                void loadOperating();
                void loadDrafts();
              }}
              style={styles.refreshBtn}
            >
              <IconRefresh size={16} color="#475569" />
            </Pressable>
          </View>

          {/* Mode Switcher Tabs */}
          {!selectedOperating && (
            <View style={styles.modeTabsRow}>
              <Pressable
                accessibilityRole="button"
                style={[styles.modeTab, mode === "OPERATING" && styles.modeTabActive]}
                onPress={() => {
                  setMode("OPERATING");
                  setSelected(null);
                }}
              >
                <Text
                  style={[styles.modeTabText, mode === "OPERATING" && styles.modeTabTextActive]}
                >
                  Locations ({operatingBranches.length})
                </Text>
              </Pressable>

              <Pressable
                accessibilityRole="button"
                style={[styles.modeTab, mode === "DRAFTS" && styles.modeTabActive]}
                onPress={() => {
                  setMode("DRAFTS");
                  setSelected(null);
                }}
              >
                <Text style={[styles.modeTabText, mode === "DRAFTS" && styles.modeTabTextActive]}>
                  Drafts ({drafts.length})
                </Text>
              </Pressable>

              {canManage && (
                <Pressable
                  accessibilityRole="button"
                  style={[styles.modeTab, mode === "WIZARD" && styles.modeTabActive]}
                  onPress={resetDraft} disabled={busy||!!pending||!!submissionKey}
                >
                  <Text style={[styles.modeTabText, mode === "WIZARD" && styles.modeTabTextActive]}>
                    + New Branch
                  </Text>
                </Pressable>
              )}
            </View>
          )}

          {loading ? <ActivityIndicator style={{ marginVertical: 20 }} color="#2563EB" /> : null}
          {!!message && (
            <View style={styles.noticeBox}>
              <Text style={styles.noticeText}>{message}</Text>
            </View>
          )}

          {/* ---------------------------------------------------------------- */}
          {/* TAB 1: OPERATING BRANCHES & LOCATIONS VIEW (Screenshots 1-4)      */}
          {/* ---------------------------------------------------------------- */}
          {mode === "OPERATING" && !selectedOperating && (
            <>
              {/* 6 Top KPI Metrics (Screenshot 1) */}
              <View style={styles.kpiGrid}>
                <View style={styles.kpiCard}>
                  <View style={[styles.kpiIconWrap, { backgroundColor: "#EFF6FF" }]}>
                    <IconBuilding size={18} color="#2563EB" />
                  </View>
                  <View style={styles.kpiTextGroup}>
                    <Text style={styles.kpiLabel}>Total Branches</Text>
                    <Text style={styles.kpiValue}>{totalBranches}</Text>
                    <Text style={styles.kpiSub}>Current authorized network</Text>
                  </View>
                </View>

                <View style={styles.kpiCard}>
                  <View style={[styles.kpiIconWrap, { backgroundColor: "#F0FDF4" }]}>
                    <IconCheckCircle size={18} color="#16A34A" />
                  </View>
                  <View style={styles.kpiTextGroup}>
                    <Text style={styles.kpiLabel}>Active Branches</Text>
                    <Text style={styles.kpiValue}>{activeBranches}</Text>
                    <Text style={styles.kpiSub}>Current authorized network</Text>
                  </View>
                </View>

                <View style={styles.kpiCard}>
                  <View style={[styles.kpiIconWrap, { backgroundColor: "#FEFCE8" }]}>
                    <IconClock size={18} color="#CA8A04" />
                  </View>
                  <View style={styles.kpiTextGroup}>
                    <Text style={styles.kpiLabel}>Inactive</Text>
                    <Text style={styles.kpiValue}>{inactiveBranches}</Text>
                    <Text style={styles.kpiSub}>Current authorized network</Text>
                  </View>
                </View>

                <View style={styles.kpiCard}>
                  <View style={[styles.kpiIconWrap, { backgroundColor: "#FEF2F2" }]}>
                    <IconXCircle size={18} color="#DC2626" />
                  </View>
                  <View style={styles.kpiTextGroup}>
                    <Text style={styles.kpiLabel}>Closed</Text>
                    <Text style={styles.kpiValue}>{closedBranches}</Text>
                    <Text style={[styles.kpiSub, { color: "#64748B" }]}>Current authorized network</Text>
                  </View>
                </View>

                <View style={styles.kpiCard}>
                  <View style={[styles.kpiIconWrap, { backgroundColor: "#FDF2F8" }]}>
                    <IconMapPin size={18} color="#DB2777" />
                  </View>
                  <View style={styles.kpiTextGroup}>
                    <Text style={styles.kpiLabel}>States Covered</Text>
                    <Text style={styles.kpiValue}>{operatingAnalytics?.stateCount??"—"}</Text>
                    <Text style={[styles.kpiSub, { color: "#64748B" }]}>Across your network</Text>
                  </View>
                </View>

                <View style={styles.kpiCard}>
                  <View style={[styles.kpiIconWrap, { backgroundColor: "#F3E8FF" }]}>
                    <IconUsers size={18} color="#7C3AED" />
                  </View>
                  <View style={styles.kpiTextGroup}>
                    <Text style={styles.kpiLabel}>Total Staff</Text>
                    <Text style={styles.kpiValue}>{operatingAnalytics?.staffCount??"—"}</Text>
                    <Text style={[styles.kpiSub, { color: "#64748B" }]}>Active/probation employees</Text>
                  </View>
                </View>
              </View>

              {/* Search & Filter */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.sectionHeading}>Advanced Search &amp; Filters</Text>
                  <Pressable style={styles.exportBtn} onPress={()=>void exportBranches()} disabled={busy}>
                    <IconDownload size={14} color="#475569" />
                    <Text style={styles.exportBtnText}>Export all</Text>
                  </Pressable>
                </View>
                <View style={styles.searchBar}>
                  <IconSearch size={16} color="#94A3B8" />
                  <TextInput
                    style={styles.searchInput}
                    placeholder="Search by Branch Name, Code..."
                    placeholderTextColor="#94A3B8"
                    value={operatingSearch}
                    onChangeText={setOperatingSearch}
                    onSubmitEditing={()=>setAppliedOperatingSearch(operatingSearch.trim())}
                  />
                </View>

                <View style={{ gap: 10 }}>
                  <NativeCustomDropdown
                    label="Branch Status"
                    options={statusDropdownOptions}
                    value={operatingStatusFilter}
                    onChange={setOperatingStatusFilter}
                  />

                  <NativeCustomDropdown
                    label="Branch Type"
                    options={typeDropdownOptions}
                    value={operatingTypeFilter}
                    onChange={setOperatingTypeFilter}
                  />
                  <NativeCustomDropdown label="State" options={[{value:"ALL",label:"All states"},...(operatingAnalytics?.stateSummary??[]).map(s=>({value:s.value,label:s.label}))]} value={operatingFilters.state} onChange={v=>setOperatingFilters(old=>({...old,state:v,district:"ALL"}))}/>
                  <NativeCustomDropdown label="District" options={[{value:"ALL",label:"All districts"},...(operatingAnalytics?.districtOptions??[]).filter(d=>operatingFilters.state==="ALL"||d.stateRef===operatingFilters.state).map(d=>({value:d.value,label:d.label}))]} value={operatingFilters.district} onChange={v=>setOperatingFilters(old=>({...old,district:v}))}/>
                  <NativeCustomDropdown label="Manager" options={[{value:"ALL",label:"All managers"},...(operatingAnalytics?.managerOptions??[])]} value={operatingFilters.manager} onChange={v=>setOperatingFilters(old=>({...old,manager:v}))}/>
                  <TextInput style={styles.input} placeholder="Opening date from (YYYY-MM-DD)" value={operatingFilters.from} onChangeText={v=>setOperatingFilters(old=>({...old,from:v}))}/>
                  <TextInput style={styles.input} placeholder="Opening date to (YYYY-MM-DD)" value={operatingFilters.to} onChangeText={v=>setOperatingFilters(old=>({...old,to:v}))}/>
                  <Pressable style={styles.button} disabled={busy||Boolean(operatingFilters.from&&operatingFilters.to&&operatingFilters.from>operatingFilters.to)} onPress={()=>{setAppliedFilters({...operatingFilters});setAppliedOperatingSearch(operatingSearch.trim());}}><Text style={styles.buttonText}>Apply filters</Text></Pressable><Pressable style={styles.button} disabled={busy} onPress={()=>{const all={state:"ALL",district:"ALL",manager:"ALL",from:"",to:""};setOperatingFilters(all);setAppliedFilters(all);setOperatingStatusFilter("ALL");setOperatingTypeFilter("ALL");setOperatingSearch("");setAppliedOperatingSearch("");}}><Text style={styles.buttonText}>Reset filters</Text></Pressable>
                </View>
              </View>

              {/* Analytics Summary Cards (Screenshot 1) */}
              <View style={styles.card}>
                <Text style={styles.sectionHeading}>Branches Analytics</Text>

                {/* Branches by Status */}
                <View style={styles.analyticsSection}>
                  <Text style={styles.analyticsSubheading}>Branches by Status</Text>
                  <View style={styles.statusBreakdownRow}>
                    <View style={styles.statusPillItem}>
                      <View style={[styles.dotIndicator, { backgroundColor: "#16A34A" }]} />
                      <Text style={styles.analyticsItemText}>Active: {activeBranches}</Text>
                    </View>
                    <View style={styles.statusPillItem}>
                      <View style={[styles.dotIndicator, { backgroundColor: "#CA8A04" }]} />
                      <Text style={styles.analyticsItemText}>Inactive: {inactiveBranches}</Text>
                    </View>
                    <View style={styles.statusPillItem}>
                      <View style={[styles.dotIndicator, { backgroundColor: "#DC2626" }]} />
                      <Text style={styles.analyticsItemText}>Closed: {closedBranches}</Text>
                    </View>
                  </View>
                  {/* Progress bar */}
                  <View style={styles.progressBarTrack}>
                    <View
                      style={[
                        styles.progressBarSegment,
                        {
                          backgroundColor: "#16A34A",
                          flex: activeBranches
                        }
                      ]}
                    />
                    <View
                      style={[
                        styles.progressBarSegment,
                        {
                          backgroundColor: "#CA8A04",
                          flex: inactiveBranches
                        }
                      ]}
                    />
                    {closedBranches>0&&<View style={[styles.progressBarSegment,{backgroundColor:"#DC2626",flex:closedBranches}]}/>}
                  </View>
                </View>

                <View style={styles.analyticsSection}>
                  <Text style={styles.analyticsSubheading}>Branches by Type</Text>
                  {(operatingAnalytics?.branchTypes??[]).map(t=>{const pct=totalBranches?Math.round(100*t.total/totalBranches):0;return <View key={t.name} style={styles.typeDistributionRow}><View style={styles.typeDistItem}><Text style={styles.typeDistLabel}>{t.name} ({t.total})</Text><Text style={styles.typeDistPercent}>{pct}%</Text></View><View style={styles.progressBarTrack}><View style={[styles.progressBarSegment,{backgroundColor:"#4F46E5",flex:pct}]}/><View style={[styles.progressBarSegment,{backgroundColor:"#E2E8F0",flex:100-pct}]}/></View></View>;})}
                </View>
                <View style={styles.analyticsSection}><Text style={styles.analyticsSubheading}>Top 5 States</Text>
                  {(operatingAnalytics?.stateSummary??[]).slice(0,5).map(s=><View key={s.value} style={styles.stateRow}><IconMapPin size={14} color="#64748B"/><Text style={styles.stateNameText}>{s.label}</Text><Text style={styles.stateCountText}>{s.total} branches</Text></View>)}
                </View>
              </View>

              {/* Branch Cards List */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.sectionHeading}>
                    Approved Branches ({filteredOperating.length})
                  </Text>
                  {canManage && (
                    <Pressable
                      style={styles.smallAddBtn}
                      onPress={resetDraft} disabled={busy||!!pending||!!submissionKey}
                    >
                      <Text style={styles.smallAddBtnText}>+ Add Branch</Text>
                    </Pressable>
                  )}
                </View>

                {filteredOperating.length === 0 ? (
                  <Text style={styles.help}>No branches match the selected filters.</Text>
                ) : (
                  filteredOperating.map((branch) => (
                    <Pressable
                      key={branch.branchRef}
                      style={styles.branchCardItem}
                      onPress={() => void openOperatingDetail(branch.branchRef)}
                    >
                      <View style={styles.branchCardHeader}>
                        <Text style={styles.branchCodeText}>
                          {branch.branchCode || "Pending approval"}
                        </Text>
                        {renderStatusBadge(branch.status)}
                      </View>

                      <Text style={styles.branchNameText}>{branch.branchName}</Text>

                      <View style={styles.branchMetaRow}>
                        <Text style={styles.branchTypePill}>
                          {branch.branchType || "Unspecified"}
                        </Text>
                        <Text style={styles.branchAreaText}>{branch.areaName}</Text>
                      </View>

                      <View style={styles.branchFooterRow}>
                        <Text style={styles.branchManagerText}>
                          Manager: {branch.managerName || "Unassigned"}
                        </Text>
                        <IconChevronRight size={16} color="#94A3B8" />
                      </View>
                    </Pressable>
                  ))
                )}
              </View>

              {nextOperatingOffset!==null&&<Pressable style={styles.button} disabled={busy} onPress={()=>void loadOperating(nextOperatingOffset)}><Text style={styles.buttonText}>Load more branches</Text></Pressable>}
              {/* Staff Access delegation if admin */}
              {canAdmin&&<BranchStaffAccessNative token={token} onExpired={onExpired}/>}
            </>
          )}

          {/* ---------------------------------------------------------------- */}
          {/* MOBILE BRANCH DETAILS VIEW (Screenshots 2, 3, 4)                  */}
          {/* ---------------------------------------------------------------- */}
          {mode==="OPERATING"&&selectedOperating&&(
            <>
              <View style={styles.card}>
                <View style={styles.heroCodeRow}><Text style={styles.heroCodeText}>{selectedOperating.branchCode}</Text>{renderStatusBadge(selectedOperating.status)}</View>
                <Text style={styles.heroNameText}>{selectedOperating.branchName}</Text>
                <Text style={styles.heroTypeSubtitle}>{selectedOperating.branchType||"Not specified"}</Text>
                <Text style={styles.help}>{[selectedOperating.areaName,selectedOperating.districtName,selectedOperating.stateName].filter(Boolean).join(" · ")||"Location not recorded"}</Text>
                <Text style={styles.help}>Established: {selectedOperating.openingDate??"—"}</Text>
                <Text style={styles.help}>{selectedOperating.postalAddress||"Address not recorded"}</Text>
                {selectedOperating.latitude!==null&&selectedOperating.longitude!==null&&<Text style={styles.help}>Coordinates: {selectedOperating.latitude}, {selectedOperating.longitude}</Text>}
                {canManage&&selectedOperating.status==="ACTIVE"&&<Pressable style={styles.button} disabled={busy||!!branchWrite} onPress={()=>beginBranchEdit(selectedOperating)}><Text style={styles.buttonText}>Edit branch details</Text></Pressable>}
              </View>
              {!!branchWrite&&<View style={styles.card}><Text style={styles.help}>Original change is unconfirmed. Retry with the same request key.</Text><Pressable style={styles.button} disabled={busy} onPress={()=>void sendBranchWrite(branchWrite)}><Text style={styles.buttonText}>Confirm original change</Text></Pressable></View>}
              {branchEdit&&<View style={styles.card}><Text style={styles.sectionHeading}>Edit branch details</Text>
                {([["branchName","Branch name"],["branchType","Branch type"],["openingDate","Opening date (YYYY-MM-DD)"],["postalAddress","Postal address"],["pinCode","PIN code"],["latitude","Latitude"],["longitude","Longitude"],["officialPhone","Official phone"],["officialEmail","Official email"]] as const).map(([key,label])=><View key={key} style={styles.field}><Text style={styles.label}>{label}</Text><TextInput style={styles.input} value={branchEdit[key]} editable={!busy&&!branchWrite} onChangeText={v=>setBranchEdit(old=>old?{...old,[key]:v}:null)}/></View>)}
                {canAdmin&&<><NativeCustomDropdown label="Foundation block" options={[...(!areas.some(a=>a.areaRef===selectedOperating.geographyRef)?[{value:selectedOperating.geographyRef,label:selectedOperating.areaName??"Current block"}]:[]),...areas.filter(a=>a.level==="BLOCK").map(a=>({value:a.areaRef,label:a.name}))]} value={branchEdit.geographyRef} onChange={v=>setBranchEdit(old=>old?{...old,geographyRef:v}:null)}/><NativeCustomDropdown label="Branch manager" options={[...(!managers.some(m=>m.value===selectedOperating.managerRef)?[{value:selectedOperating.managerRef,label:selectedOperating.managerName??"Current manager"}]:[]),...managers]} value={branchEdit.managerRef} onChange={v=>setBranchEdit(old=>old?{...old,managerRef:v}:null)}/></>}
                <Pressable style={styles.button} disabled={busy||!!branchWrite} onPress={()=>changeBranch("operating-branches/"+selectedOperating.branchRef,"PATCH",{...branchEdit,expectedVersion:selectedOperating.version,openingDate:branchEdit.openingDate||null,latitude:branchEdit.latitude===""?null:Number(branchEdit.latitude),longitude:branchEdit.longitude===""?null:Number(branchEdit.longitude),geographyRef:canAdmin?branchEdit.geographyRef:selectedOperating.geographyRef,managerRef:canAdmin?branchEdit.managerRef:selectedOperating.managerRef})}><Text style={styles.buttonText}>Save changes</Text></Pressable>
                <Pressable disabled={busy||!!branchWrite} onPress={()=>setBranchEdit(null)}><Text style={styles.help}>Cancel</Text></Pressable>
              </View>}
              <View style={styles.card}><Text style={styles.sectionHeading}>Branch overview</Text>
                <Text style={styles.help}>Manager: {selectedOperating.managerName??"Not assigned"}</Text><Text style={styles.help}>Official phone: {selectedOperating.officialPhone||"—"}</Text><Text style={styles.help}>Official email: {selectedOperating.officialEmail||"—"}</Text>
                <Text style={styles.help}>Active/probation staff: {selectedOperating.staffCount??"Unavailable"}</Text>
                <Text style={styles.help}>Project, member, volunteer and financial metrics are not available in this view.</Text>
              </View>
              {canAdmin&&selectedOperating.status!=="CLOSED"&&<View style={styles.card}><Text style={styles.sectionHeading}>Operating status</Text>
                {(selectedOperating.status==="ACTIVE"?["INACTIVE","CLOSED"]:["ACTIVE","CLOSED"]).map(status=><Pressable key={status} style={styles.button} disabled={busy||!!branchWrite} onPress={()=>Alert.alert("Change operating status","Change status to "+status.toLowerCase()+"?",[{text:"Cancel",style:"cancel"},{text:"Confirm",onPress:()=>changeBranch("branch-workflow/operating-branches/"+selectedOperating.branchRef+"/status","POST",{expectedVersion:selectedOperating.version,status})}])}><Text style={styles.buttonText}>{status==="ACTIVE"?"Activate":status==="INACTIVE"?"Deactivate":"Close branch"}</Text></Pressable>)}
                <Text style={styles.help}>Application decisions belong to registration review.</Text></View>}
              <View style={styles.card}><Text style={styles.sectionHeading}>Departments and committees</Text>
                {canManage&&selectedOperating.status==="ACTIVE"&&<Pressable style={styles.button} disabled={busy||!!branchWrite} onPress={()=>setBranchDepartmentEdit({record:null,name:"",kind:"DEPARTMENT",description:"",openingDate:"",geographyRef:"",parentRef:"",headAccountRef:"",active:true})}><Text style={styles.buttonText}>New department / committee</Text></Pressable>}
                {branchDepartmentEdit&&<View style={styles.field}><Text style={styles.label}>{branchDepartmentEdit.record?"Edit branch department":"New branch department"}</Text>
                  {([["name","Name"],["description","Description"],["openingDate","Opening date (YYYY-MM-DD)"]] as const).map(([key,label])=><View key={key}><Text style={styles.label}>{label}</Text><TextInput style={styles.input} value={branchDepartmentEdit[key]} editable={!busy&&!branchWrite} onChangeText={v=>setBranchDepartmentEdit(old=>old?{...old,[key]:v}:null)}/></View>)}
                  <NativeCustomDropdown label="Kind" disabled={!!branchDepartmentEdit.record} options={[{value:"DEPARTMENT",label:"Department"},{value:"COMMITTEE",label:"Committee"}]} value={branchDepartmentEdit.kind} onChange={v=>setBranchDepartmentEdit(old=>old?{...old,kind:v}:null)}/>
                  <NativeCustomDropdown label="Location" options={[{value:"",label:"Not specified"},{value:selectedOperating.geographyRef,label:selectedOperating.areaName??"Branch block"},...(branchDepartmentEdit.record?.geographyRef&&branchDepartmentEdit.record.geographyRef!==selectedOperating.geographyRef?[{value:branchDepartmentEdit.record.geographyRef,label:"Current assigned area"}]:[])]} value={branchDepartmentEdit.geographyRef} onChange={v=>setBranchDepartmentEdit(old=>old?{...old,geographyRef:v}:null)}/>
                  <NativeCustomDropdown label="Parent" options={[{value:"",label:"None"},...branchAssociations.filter(d=>d.active&&d.departmentRef!==branchDepartmentEdit.record?.departmentRef).map(d=>({value:d.departmentRef,label:d.name})),...(branchDepartmentEdit.record?.parentRef&&!branchAssociations.some(d=>d.departmentRef===branchDepartmentEdit.record?.parentRef)?[{value:branchDepartmentEdit.record.parentRef,label:"Current parent"}]:[])]} value={branchDepartmentEdit.parentRef} onChange={v=>setBranchDepartmentEdit(old=>old?{...old,parentRef:v}:null)}/>
                  <NativeCustomDropdown label="Head" options={[{value:"",label:"Not assigned"},...managers,...(branchDepartmentEdit.record?.headAccountRef&&!managers.some(m=>m.value===branchDepartmentEdit.record?.headAccountRef)?[{value:branchDepartmentEdit.record.headAccountRef,label:branchDepartmentEdit.record.headDisplayName??"Current head"}]:[])]} value={branchDepartmentEdit.headAccountRef} onChange={v=>setBranchDepartmentEdit(old=>old?{...old,headAccountRef:v}:null)}/>
                  {!!branchDepartmentEdit.record&&<NativeCustomDropdown label="Status" options={[{value:"ACTIVE",label:"Active"},{value:"INACTIVE",label:"Inactive"}]} value={branchDepartmentEdit.active?"ACTIVE":"INACTIVE"} onChange={v=>setBranchDepartmentEdit(old=>old?{...old,active:v==="ACTIVE"}:null)}/>}
                  <Pressable style={styles.button} disabled={busy||!!branchWrite||!branchDepartmentEdit.name.trim()} onPress={()=>{const d=branchDepartmentEdit;changeBranch("operating-branches/"+selectedOperating.branchRef+"/departments"+(d.record?"/"+d.record.departmentRef:""),d.record?"PATCH":"POST",{name:d.name,description:d.description,openingDate:d.openingDate||null,geographyRef:d.geographyRef||null,parentRef:d.parentRef||null,headAccountRef:d.headAccountRef||null,...(d.record?{expectedVersion:d.record.version,active:d.active}:{kind:d.kind})});}}><Text style={styles.buttonText}>Save department</Text></Pressable>
                  <Pressable disabled={busy||!!branchWrite} onPress={()=>setBranchDepartmentEdit(null)}><Text style={styles.help}>Cancel</Text></Pressable>
                </View>}
                {!!associationError&&<Text style={styles.help}>{associationError}</Text>}
                {branchAssociations.map(d=><View key={d.departmentRef} style={styles.field}><Text style={styles.label}>{d.name}</Text><Text style={styles.help}>{d.kind} · {d.active?"Active":"Inactive"} · {d.headDisplayName??"Not assigned"}</Text>{canManage&&selectedOperating.status==="ACTIVE"&&<Pressable disabled={busy||!!branchWrite} onPress={()=>setBranchDepartmentEdit({record:d,name:d.name,kind:d.kind,description:d.description,openingDate:d.openingDate??"",geographyRef:d.geographyRef??"",parentRef:d.parentRef??"",headAccountRef:d.headAccountRef??"",active:d.active})}><Text style={styles.help}>Edit department</Text></Pressable>}<Pressable disabled={busy||!!branchWrite} onPress={()=>void loadBranchParticipants(selectedOperating.branchRef,d.departmentRef)}><Text style={styles.help}>Officeholders</Text></Pressable></View>)}
                {!!focusedBranchDepartment&&<View style={styles.field}><Text style={styles.sectionHeading}>Officeholders</Text>
                  {branchParticipants.map(p=><View key={p.participationRef}><Text style={styles.label}>{p.displayName??"Account"}</Text><Text style={styles.help}>{p.officeRole} · {p.activeUntil?"Ended":"Current"}</Text>{canManage&&selectedOperating.status==="ACTIVE"&&!p.activeUntil&&<Pressable disabled={busy||!!branchWrite} onPress={()=>Alert.alert("End assignment","End this officeholder assignment?",[{text:"Cancel",style:"cancel"},{text:"End",onPress:()=>changeBranch("operating-branches/"+selectedOperating.branchRef+"/departments/"+focusedBranchDepartment+"/participants/"+p.participationRef+"/end","POST",{})}])}><Text style={styles.help}>End assignment</Text></Pressable>}</View>)}
                  {canManage&&selectedOperating.status==="ACTIVE"&&branchAssociations.some(d=>d.departmentRef===focusedBranchDepartment&&d.active)&&<><NativeCustomDropdown label="Eligible officeholder" options={managers} value={participantAccount} onChange={setParticipantAccount}/><TextInput style={styles.input} placeholder="Office role" value={participantRole} onChangeText={setParticipantRole}/><Pressable style={styles.button} disabled={busy||!!branchWrite||!participantAccount||!participantRole.trim()} onPress={()=>changeBranch("operating-branches/"+selectedOperating.branchRef+"/departments/"+focusedBranchDepartment+"/participants","POST",{accountRef:participantAccount,officeRole:participantRole})}><Text style={styles.buttonText}>Assign officeholder</Text></Pressable></>}
                </View>}
                {associationNext!==null&&<Pressable style={styles.button} disabled={busy} onPress={()=>void loadBranchAssociations(selectedOperating.branchRef,associationNext)}><Text style={styles.buttonText}>Load more departments</Text></Pressable>}
                <Text style={styles.sectionHeading}>Foundation department links</Text>
                {branchLinks.filter(l=>!l.endedAt).map(l=><View key={l.linkRef} style={styles.field}><Text>{l.name}</Text>{canManage&&selectedOperating.status==="ACTIVE"&&<Pressable disabled={busy||!!branchWrite} onPress={()=>Alert.alert("Unlink department","End this department link?",[{text:"Cancel",style:"cancel"},{text:"Unlink",onPress:()=>changeBranch("operating-branches/"+selectedOperating.branchRef+"/department-links/"+l.linkRef+"/end","POST",{})}])}><Text style={styles.help}>Unlink</Text></Pressable>}</View>)}
                {canManage&&selectedOperating.status==="ACTIVE"&&<><NativeCustomDropdown label="Foundation department" options={departments.filter(d=>!branchLinks.some(l=>!l.endedAt&&l.departmentRef===d.value))} value={linkChoice} onChange={setLinkChoice}/><Pressable style={styles.button} disabled={busy||!!branchWrite||!linkChoice} onPress={()=>changeBranch("operating-branches/"+selectedOperating.branchRef+"/department-links","POST",{departmentRef:linkChoice})}><Text style={styles.buttonText}>Link department</Text></Pressable></>}
              </View>
              <View style={styles.card}><Text style={styles.sectionHeading}>Verified branch evidence</Text>{selectedOperating.evidenceVersions.map(e=><Text key={e.fileRef} style={styles.help}>{e.classification.replace(/_/g," ")} · Revision {e.revision}</Text>)}</View>
              <View style={styles.card}><Text style={styles.sectionHeading}>Recent activity</Text>{branchHistory.map(h=><View key={h.version}><Text style={styles.label}>Operating revision {h.version}</Text><Text style={styles.help}>{new Date(h.changedAt).toLocaleString()}</Text></View>)}</View>
              <Pressable style={styles.closeDetailBtn} disabled={busy||!!branchWrite} onPress={()=>setSelectedOperating(null)}><Text style={styles.closeDetailBtnText}>Back to Locations List</Text></Pressable>
            </>
          )}

          {/* TAB 2: DRAFTS LIST                                                */}
          {/* ---------------------------------------------------------------- */}
          {mode === "DRAFTS" && (
            <View style={styles.card}>
              <Text style={styles.heading}>My Permitted Drafts</Text>
              {drafts.length === 0 && (
                <Text style={styles.help}>No current branch drafts were verified.</Text>
              )}
              {drafts.map((row) => (
                <Pressable
                  key={row.recordRef}
                  style={styles.option}
                  accessibilityRole="button"
                  onPress={() => void openDraft(row.recordRef)}
                  disabled={busy}
                >
                  <Text style={styles.optionTitle}>{row.branchName}</Text>
                  <Text style={styles.help}>
                    {row.status.replaceAll("_", " ")} · Step {row.currentStep} of 7
                  </Text>
                </Pressable>
              ))}
              {nextDraftOffset !== null && (
                <Pressable
                  style={styles.button}
                  onPress={() => void loadDrafts(nextDraftOffset)}
                  disabled={busy}
                >
                  <Text style={styles.buttonText}>Load more registrations</Text>
                </Pressable>
              )}
            </View>
          )}

          {/* ---------------------------------------------------------------- */}
          {/* TAB 3: 7-STAGE REGISTRATION WIZARD (Live CareGanga Parity)        */}
          {/* ---------------------------------------------------------------- */}
          {mode === "WIZARD" && (
            <>
              {/* Top Stepper Card */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.sectionHeading}>
                    Step {step} of 7: {titles[step - 1]}
                  </Text>
                  <View style={[styles.badge, styles.badgeActive]}>
                    <Text style={[styles.badgeText, styles.badgeTextActive]}>
                      {Math.round(100*Object.keys(selected?.stages??{}).filter(k=>/^[1-7]$/.test(k)).length/7)}% Saved
                    </Text>
                  </View>
                </View>

                {/* Horizontal Stepper */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.wizardStepperScroll}
                >
                  {titles.map((title, index) => {
                    const num = index + 1;
                    const isActive = step === num;
                    const isCompleted = !!selected?.stages?.[String(num)];
                    return (
                      <Pressable
                        key={title}
                        accessibilityRole="button"
                        onPress={() => setStep(num)} disabled={busy||!!pending||!!submissionKey||(!selected&&num>1)||(!!selected&&num>selected.currentStep+1)}
                        style={[
                          styles.wizardStepItem,
                          isActive && styles.wizardStepItemActive,
                          isCompleted && styles.wizardStepItemCompleted
                        ]}
                      >
                        <View
                          style={[
                            styles.wizardStepBadge,
                            isActive && styles.wizardStepBadgeActive,
                            isCompleted && styles.wizardStepBadgeCompleted
                          ]}
                        >
                          <Text
                            style={[
                              styles.wizardStepBadgeText,
                              isActive && styles.wizardStepBadgeTextActive,
                              isCompleted && styles.wizardStepBadgeTextCompleted
                            ]}
                          >
                            {isCompleted ? "✓" : num}
                          </Text>
                        </View>
                        <Text
                          style={[
                            styles.wizardStepTitleText,
                            isActive && styles.wizardStepTitleTextActive
                          ]}
                          numberOfLines={1}
                        >
                          {title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </ScrollView>
              </View>

              {/* Main Step Form Card */}
              <View style={styles.card}>
                <Text style={styles.wizardFormHeading}>
                  {step}. {titles[step - 1]}
                </Text>
                <Text style={styles.wizardFormSub}>
                  {step === 1 && "Enter the core identification and branch classification details."}
                  {step === 2 && "Enter physical address, pincode and geographic location."}
                  {step === 3 && "Upload official premises photo and registration certificates."}
                  {step === 4 && "Upload signed branch operating agreement and verified documents."}
                  {step === 5 && "Assign eligible Foundation manager for this branch."}
                  {step === 6 && "Link operational Foundation departments and initiatives."}
                  {step === 7 && "Review completed setup draft and submit for Super Admin approval."}
                </Text>

                {step === 1 && (
                  <View style={{ gap: 10, marginTop: 6 }}>
                    <View style={styles.field}>
                      <Text style={styles.label}>Branch Name *</Text>
                      <TextInput
                        style={styles.input}
                        value={name}
                        onChangeText={setName}
                        placeholder="e.g. CareGanga Ranchi Branch"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                    <View style={styles.field}>
                      <Text style={styles.label}>Branch Type *</Text>
                      <NativeCustomDropdown value={branchType} options={[...branchTypes.map(v=>({value:v,label:v})),...(branchType&&!branchTypes.includes(branchType)?[{value:branchType,label:branchType}]:[])]} onChange={v=>{if(editable&&!busy&&!pending)setBranchType(v);}}/>
                    </View>
                    <View style={styles.field}>
                      <Text style={styles.label}>Opening Date (YYYY-MM-DD) *</Text>
                      <TextInput
                        style={styles.input}
                        value={openingDate}
                        onChangeText={setOpeningDate}
                        placeholder="YYYY-MM-DD"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                    <View style={styles.field}>
                      <Text style={styles.label}>Official Phone *</Text>
                      <TextInput
                        style={styles.input}
                        value={phone}
                        onChangeText={setPhone}
                        keyboardType="phone-pad"
                        placeholder="+91 98765 43210"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                    <View style={styles.field}>
                      <Text style={styles.label}>Official Email *</Text>
                      <TextInput
                        style={styles.input}
                        value={officialEmail}
                        onChangeText={setOfficialEmail}
                        keyboardType="email-address"
                        placeholder="branch@careganga.org"
                        placeholderTextColor="#94A3B8"
                      />
                    </View>
                    <Text style={styles.label}>Location & Address</Text><Text style={styles.help}>Saved with Basic Information; confirm in the next stage.</Text>{renderLocationFields()}
                    <View style={styles.field}><Text style={styles.label}>Branch photo / logo</Text>{selected&&editable?<><BranchNativeUploader token={token} onExpired={onExpired} registrationRef={selected.recordRef} draftVersion={selected.version} classification="BRANCH_PHOTO" disabled={busy||!!pending} onVerified={ref=>setPhotos(old=>old.includes(ref)?old:[...old,ref])}/><BranchNativeUploader token={token} onExpired={onExpired} registrationRef={selected.recordRef} draftVersion={selected.version} classification="BRANCH_LOGO" disabled={busy||!!pending} onVerified={ref=>setLogos(old=>old.includes(ref)?old:[...old,ref])}/></>:<Text>Save basic information as a draft first to attach private images.</Text>}<Text>Verified attachments selected: {photos.length+logos.length}</Text></View>
                  </View>
                )}

                {step===2&&renderLocationFields()}

                {step === 3 && selected && (
                  <View style={{ marginTop: 6 }}>
                    <BranchNativeUploader
                      token={token}
                      registrationRef={selected.recordRef}
                      draftVersion={selected.version}
                      classification="REGISTRATION_PROOF"
                      onVerified={(fileRef: string) =>
                        setRegistrationFiles((prev) => (prev.includes(fileRef) ? prev : [...prev, fileRef]))
                      }
                      onExpired={onExpired}
                    />
                  </View>
                )}

                {step === 3 && !selected && (
                  <Text style={styles.help}>
                    Save initial draft in Step 1 first to upload registration documents.
                  </Text>
                )}

                {step === 4 && selected && (
                  <View style={{ marginTop: 6 }}>
                    <BranchNativeUploader
                      token={token}
                      registrationRef={selected.recordRef}
                      draftVersion={selected.version}
                      classification="AGREEMENT"
                      onVerified={(fileRef: string) =>
                        setAgreementFiles((prev) => (prev.includes(fileRef) ? prev : [...prev, fileRef]))
                      }
                      onExpired={onExpired}
                    />
                  </View>
                )}

                {step === 4 && !selected && (
                  <Text style={styles.help}>
                    Save initial draft in Step 1 first to upload branch agreement.
                  </Text>
                )}

                {step === 5 && (
                  <View style={[styles.field, { marginTop: 6 }]}>
                    <Text style={styles.label}>Select Eligible Branch Manager</Text>
                    {managers.length === 0 ? (
                      <Text style={styles.help}>No eligible manager accounts found.</Text>
                    ) : (
                      managers.map((m) => (
                        <Pressable
                          key={m.value}
                          style={[styles.option, manager === m.value && styles.selected]}
                          onPress={() => setManager(m.value)}
                        >
                          <Text style={styles.optionTitle}>{m.label}</Text>
                        </Pressable>
                      ))
                    )}
                  </View>
                )}

                {step === 6 && (
                  <View style={[styles.field, { marginTop: 6 }]}>
                    <Text style={styles.label}>Link Foundation Departments</Text>
                    {departments.length === 0 ? (
                      <Text style={styles.help}>No active Foundation departments found.</Text>
                    ) : (
                      departments.map((d) => (
                        <Pressable
                          key={d.value}
                          style={[styles.option, departmentRefs.includes(d.value) && styles.selected]}
                          onPress={() =>
                            setDepartmentRefs((curr) =>
                              curr.includes(d.value) ? curr.filter((x) => x !== d.value) : [...curr, d.value]
                            )
                          }
                        >
                          <Text style={styles.optionTitle}>{d.label}</Text>
                        </Pressable>
                      ))
                    )}
                  </View>
                )}

                {step === 7 && (
                  <View style={{ gap: 12, marginTop: 6 }}>
                    <Text style={styles.help}>
                      Review draft before submission. Approval requires Super Admin verification.
                    </Text>
                    <Pressable
                      style={styles.checkOption}
                      onPress={() => setReviewed((x) => !x)}
                    >
                      <View style={styles.checkIconWrap}>
                        {reviewed ? <IconCheckCircle size={20} color="#16A34A" /> : <View style={styles.checkboxUnchecked} />}
                      </View>
                      <Text style={styles.optionTitle}>I reviewed this draft and confirm information is accurate</Text>
                    </Pressable>
                  </View>
                )}
              </View>

              {/* Branch Setup Summary Sidebar / Card (Matching Web Exactly) */}
              <View style={styles.card}>
                <View style={styles.cardHeaderRow}>
                  <Text style={styles.sectionHeading}>Branch Setup Summary</Text>
                  <View style={[styles.badge, styles.badgeActive]}>
                    <Text style={[styles.badgeText, styles.badgeTextActive]}>• Live</Text>
                  </View>
                </View>

                {/* Ring & Status Row */}
                <View style={styles.summaryRingRow}>
                  <View style={styles.summaryRingVisual}>
                    <Text style={styles.summaryRingPercent}>
                      {Math.round((step / 7) * 100)}%
                    </Text>
                    <Text style={styles.summaryRingLabel}>Completed</Text>
                  </View>
                  <View style={styles.summaryStatusInfo}>
                    <Text style={styles.summaryStatusLabel}>Setup Status</Text>
                    <View style={styles.summaryStatusPill}>
                      <View style={[styles.dotIndicator, { backgroundColor: "#CA8A04" }]} />
                      <Text style={styles.summaryStatusPillText}>{status?.status??selected?.status??"Unsaved"}</Text>
                    </View>
                    <Text style={[styles.summaryStatusLabel, { marginTop: 6 }]}>Branch Code</Text>
                    <Text style={styles.summaryCodeText}>Auto-generated after approval</Text>
                  </View>
                </View>

                {/* Key-Value Breakdown */}
                <View style={styles.summaryKvBox}>
                  <View style={styles.summaryKvRow}>
                    <Text style={styles.summaryKvKey}>Branch Name</Text>
                    <Text style={styles.summaryKvVal}>{name || "—"}</Text>
                  </View>
                  <View style={styles.summaryKvRow}>
                    <Text style={styles.summaryKvKey}>Branch Type</Text>
                    <Text style={styles.summaryKvVal}>{branchType || "—"}</Text>
                  </View>
                  <View style={styles.summaryKvRow}>
                    <Text style={styles.summaryKvKey}>Opening Date</Text>
                    <Text style={styles.summaryKvVal}>{openingDate || "—"}</Text>
                  </View>
                  <View style={styles.summaryKvRow}>
                    <Text style={styles.summaryKvKey}>Assigned Manager</Text>
                    <Text style={styles.summaryKvVal}>
                      {manager ? (managers.find((m) => m.value === manager)?.label || "Assigned account") : "Not assigned"}
                    </Text>
                  </View>
                </View>

                {/* 4 Metrics Counters */}
                <View style={styles.summaryMetricsGrid}>
                  <View style={styles.summaryMetricItem}>
                    <Text style={styles.summaryMetricVal}>{departmentRefs.length}</Text>
                    <Text style={styles.summaryMetricLabel}>Departments</Text>
                  </View>
                  <View style={styles.summaryMetricItem}>
                    <Text style={styles.summaryMetricVal}>0</Text>
                    <Text style={styles.summaryMetricLabel}>Employees</Text>
                  </View>
                  <View style={styles.summaryMetricItem}>
                    <Text style={styles.summaryMetricVal}>0</Text>
                    <Text style={styles.summaryMetricLabel}>Volunteers</Text>
                  </View>
                  <View style={styles.summaryMetricItem}>
                    <Text style={styles.summaryMetricVal}>0</Text>
                    <Text style={styles.summaryMetricLabel}>Active Projects</Text>
                  </View>
                </View>

                {/* Required Documents Checklist */}
                <View style={styles.summaryDocsBox}>
                  <View style={styles.cardHeaderRow}>
                    <Text style={styles.summaryDocsHeading}>Required Documents</Text>
                    <Text style={styles.summaryDocsCount}>
                      {registrationFiles.length + agreementFiles.length}/6 Uploaded
                    </Text>
                  </View>
                  <View style={styles.docCheckItem}>
                    <View style={styles.docCheckCircle}>
                      {registrationFiles.length > 0 ? (
                        <IconCheckCircle size={14} color="#16A34A" />
                      ) : (
                        <View style={styles.docCheckEmpty} />
                      )}
                    </View>
                    <Text style={styles.docCheckText}>Registration Certificate</Text>
                  </View>
                  <View style={styles.docCheckItem}>
                    <View style={styles.docCheckCircle}>
                      {agreementFiles.length > 0 ? (
                        <IconCheckCircle size={14} color="#16A34A" />
                      ) : (
                        <View style={styles.docCheckEmpty} />
                      )}
                    </View>
                    <Text style={styles.docCheckText}>Branch Operating Agreement</Text>
                  </View>
                </View>

                {/* 5-Stage Approval Workflow Visual */}
                <View style={styles.approvalWorkflowBox}>
                  <Text style={styles.approvalTrackHeading}>Approval Workflow</Text>
                  <View style={styles.approvalTrackLine}>
                    {["Draft", "Verification", "Approval", "Certified", "Code Generated"].map(
                      (stage, idx) => {
                        const isDone = idx === 0;
                        return (
                          <View key={stage} style={styles.approvalTrackNode}>
                            <View
                              style={[
                                styles.approvalTrackCircle,
                                isDone && styles.approvalTrackCircleActive
                              ]}
                            >
                              <Text
                                style={[
                                  styles.approvalTrackCircleText,
                                  isDone && styles.approvalTrackCircleTextActive
                                ]}
                              >
                                {idx + 1}
                              </Text>
                            </View>
                            <Text style={styles.approvalTrackLabel} numberOfLines={1}>
                              {stage}
                            </Text>
                          </View>
                        );
                      }
                    )}
                  </View>
                </View>
              </View>

              {pending&&<View style={styles.card}><Text style={styles.help}>Original draft save is unconfirmed.</Text><Pressable style={styles.button} disabled={busy} onPress={()=>void checkOriginal()}><Text style={styles.buttonText}>Check original save</Text></Pressable><Pressable style={styles.button} disabled={busy} onPress={()=>void performDraft(pending)}><Text style={styles.buttonText}>Retry same request</Text></Pressable></View>}
              {selected&&<View style={styles.card}><Text style={styles.sectionHeading}>Application status</Text><Text>{status?.status??selected.status}</Text>{status?.branch&&<Text>{status.branch.branchCode}</Text>}{status?.approval&&<><Text>{status.approval.reference} · {status.approval.status}</Text>{status.approval.history.map((v,i)=><Text key={i}>{v.action} — {v.remarks}</Text>)}</>}<Pressable style={styles.button} disabled={busy||!!pending} onPress={()=>void loadStatus(selected.recordRef).catch(e=>setMessage(friendly(e)))}><Text style={styles.buttonText}>Refresh status</Text></Pressable></View>}
              {/* Wizard Bottom Actions */}
              <View style={styles.wizardActionsCard}>
                <View style={styles.wizardActionsRow}>
                  {canManage && (
                    <Pressable
                      style={[styles.wizardBtnDraft, busy && styles.disabled]}
                      disabled={busy||!!pending||!!submissionKey||!editable}
                      onPress={() => void write(false)}
                    >
                      <Text style={styles.wizardBtnDraftText}>Save Draft</Text>
                    </Pressable>
                  )}

                  <Pressable
                    style={styles.wizardBtnCancel}
                    onPress={() => setMode("OPERATING")}
                  >
                    <Text style={styles.wizardBtnCancelText}>Cancel</Text>
                  </Pressable>

                  {step < 7 ? (
                    <Pressable
                      style={styles.wizardBtnPrimary}
                      disabled={busy||!!pending||!!submissionKey||!editable} onPress={() => void write(true)}
                    >
                      <Text style={styles.wizardBtnPrimaryText}>Save & Continue →</Text>
                    </Pressable>
                  ) : (
                    canManage && (
                      <Pressable
                        style={[
                          styles.wizardBtnPrimary,
                          { backgroundColor: "#16A34A", borderColor: "#16A34A" },
                          (busy || submissionBusy) && styles.disabled
                        ]}
                        disabled={busy||submissionBusy||!!pending||!editable||!reviewed}
                        onPress={() => void submit()}
                      >
                        <Text style={styles.wizardBtnPrimaryText}>Submit for Review</Text>
                      </Pressable>
                    )
                  )}
                </View>
              </View>
            </>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: "#F8FAFC" },
  content: { padding: 16, gap: 14, paddingBottom:96 },
  headerRow: { flexDirection: "row", alignItems: "center", gap: 12 },
  backBtn: {
    width: 36,
    height: 36,
    backgroundColor: "#F1F5F9",
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center"
  },
  refreshBtn: {
    width: 36,
    height: 36,
    backgroundColor: "#F1F5F9",
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center"
  },
  headerInfo: { flex: 1 },
  title: { fontSize: 20, fontWeight: "800", color: "#0F172A" },
  help: { fontSize: 13, color: "#64748B" },

  // Mode Tabs Switcher
  modeTabsRow: {
    flexDirection: "row",
    backgroundColor: "#E2E8F0",
    borderRadius: 10,
    padding: 3,
    gap: 4
  },
  modeTab: {
    flex: 1,
    paddingVertical: 8,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: 8
  },
  modeTabActive: {
    backgroundColor: "#FFFFFF",
    elevation: 2,
    shadowColor: "#0F172A",
    shadowOpacity: 0.05
  },
  modeTabText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#64748B"
  },
  modeTabTextActive: {
    color: "#2563EB",
    fontWeight: "700"
  },

  // KPI Grid
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  kpiCard: {
    flex: 1,
    minWidth: "45%",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 10,
    elevation: 2,
    shadowColor: "#0F172A",
    shadowOpacity: 0.04,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 },
    flexDirection: "row",
    alignItems: "center",
    gap: 8
  },
  kpiIconWrap: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0
  },
  kpiTextGroup: { flex: 1, minWidth: 0 },
  kpiLabel: { fontSize: 11, fontWeight: "600", color: "#64748B" },
  kpiValue: { fontSize: 17, fontWeight: "800", color: "#0F172A", fontVariant: ["tabular-nums"] },
  kpiSub: { fontSize: 10, color: "#16A34A", fontWeight: "600", marginTop: 2 },

  // Cards
  card: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius:14,
    padding: 14,
    gap: 10,
    elevation: 2,
    shadowColor: "#0F172A",
    shadowOpacity:0.045,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 1 }
  },
  cardHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  sectionHeading: { fontSize: 16, fontWeight: "800", color: "#0F172A" },
  smallAddBtn: {
    backgroundColor: "#4F46E5",
    borderWidth: 1,
    borderColor: "#4338CA",
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6
  },
  smallAddBtnText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },

  // Search Bar
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 12,
    height: 44,
    gap: 8
  },
  searchInput: { flex: 1, fontSize: 14, color: "#0F172A" },

  // Branch Card Item
  branchCardItem: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 12,
    gap: 6
  },
  branchCardHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  branchCodeText: { fontSize: 12, fontWeight: "700", color: "#4F46E5" },
  branchNameText: { fontSize: 15, fontWeight: "700", color: "#0F172A" },
  branchMetaRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  branchTypePill: {
    backgroundColor: "#EFF6FF",
    color: "#2563EB",
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 999,
    fontSize: 11,
    fontWeight: "600"
  },
  branchAreaText: { fontSize: 12, color: "#64748B" },
  branchFooterRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginTop: 4,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0"
  },
  branchManagerText: { fontSize: 12, fontWeight: "500", color: "#475569" },

  // Badges
  badge: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  badgeActive: { backgroundColor: "#DCFCE7" },
  badgeInactive: { backgroundColor: "#FEF3C7" },
  badgeClosed: { backgroundColor: "#FEE2E2" },
  badgeText: { fontSize: 11, fontWeight: "700" },
  badgeTextActive: { color: "#15803D" },
  badgeTextInactive: { color: "#B45309" },
  badgeTextClosed: { color: "#B91C1C" },

  // Detail View Elements
  heroCodeRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  heroCodeText: { fontSize: 14, fontWeight: "800", color: "#4F46E5" },
  heroNameText: { fontSize: 20, fontWeight: "800", color: "#0F172A", marginTop: 4 },
  heroTypeSubtitle: { fontSize: 13, fontWeight: "600", color: "#2563EB" },
  heroQuoteText: { fontSize: 12, fontStyle: "italic", color: "#64748B", marginVertical: 4 },
  heroMetaBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    padding: 10,
    gap: 4,
    marginTop: 6
  },
  heroMetaItem: { fontSize: 12, color: "#475569" },

  // Key-Value Rows
  kvRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9"
  },
  kvLabel: { fontSize: 12, color: "#64748B", fontWeight: "500", width: "40%" },
  kvValue: { fontSize: 12, color: "#0F172A", fontWeight: "700", width: "60%", textAlign: "right" },

  // Workflow Grid
  workflowGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  workflowBtn: {
    flex: 1,
    minWidth: "45%",
    height: 38,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center"
  },
  workflowBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },
  verifiedFooter: {
    fontSize: 10,
    color: "#64748B",
    textAlign: "center",
    marginTop: 8,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    paddingTop: 6
  },
  closeDetailBtn: {
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    height: 44,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center"
  },
  closeDetailBtnText: { color: "#334155", fontSize: 13, fontWeight: "700" },

  // Notice box
  noticeBox: {
    backgroundColor: "#EFF6FF",
    borderWidth: 1,
    borderColor: "#BFDBFE",
    padding: 10,
    borderRadius: 8
  },
  noticeText: { color: "#1E40AF", fontSize: 12, fontWeight: "600" },

  // Form Fields & Stepper
  heading: { fontSize: 16, fontWeight: "700", color: "#0F172A" },
  field: { gap: 4 },
  label: { fontSize: 13, fontWeight: "600", color: "#334155" },
  input: {
    minHeight: 44,
    padding: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    color: "#0F172A",
    fontSize: 13
  },
  button: {
    minHeight: 44,
    padding: 10,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center"
  },
  buttonText: { color: "#334155", fontWeight: "600", fontSize: 13 },
  primary: { backgroundColor: "#4F46E5", borderWidth: 1, borderColor: "#4338CA" },
  primaryText: { color: "#FFFFFF" },
  disabled: { opacity: 0.5 },
  option: {
    padding: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    backgroundColor: "#F8FAFC"
  },
  optionTitle: { fontSize: 13, fontWeight: "600", color: "#0F172A" },
  stepRow: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  stepButton: {
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF"
  },
  stepText: { fontSize: 11, color: "#64748B" },
  selected: { borderColor: "#2563EB", backgroundColor: "#EFF6FF" },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 8 },
  checkOption: { flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 6 },
  checkIconWrap: { width: 24, height: 24, alignItems: "center", justifyContent: "center" },
  checkboxUnchecked: { width: 18, height: 18, borderRadius: 4, borderWidth: 2, borderColor: "#94A3B8" },

  // Export Button
  exportBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC"
  },
  exportBtnText: { fontSize: 11, fontWeight: "600", color: "#475569" },

  // Analytics Section
  analyticsSection: {
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: "#F1F5F9",
    gap: 6
  },
  analyticsSubheading: { fontSize: 13, fontWeight: "700", color: "#334155" },
  statusBreakdownRow: { flexDirection: "row", flexWrap: "wrap", gap: 12 },
  statusPillItem: { flexDirection: "row", alignItems: "center", gap: 6 },
  dotIndicator: { width: 8, height: 8, borderRadius: 4 },
  analyticsItemText: { fontSize: 12, fontWeight: "600", color: "#475569" },
  progressBarTrack: {
    height: 8,
    backgroundColor: "#F1F5F9",
    borderRadius: 4,
    flexDirection: "row",
    overflow: "hidden",
    marginTop: 4
  },
  progressBarSegment: { height: "100%" },
  typeDistributionRow: { gap: 2, marginTop: 4 },
  typeDistItem: { flexDirection: "row", justifyContent: "space-between" },
  typeDistLabel: { fontSize: 12, color: "#64748B", fontWeight: "500" },
  typeDistPercent: { fontSize: 12, color: "#0F172A", fontWeight: "700" },
  stateRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#F8FAFC",
    padding: 8,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  stateNameText: { flex: 1, fontSize: 13, fontWeight: "600", color: "#0F172A", marginLeft: 8 },
  stateCountText: { fontSize: 12, fontWeight: "700", color: "#2563EB" },

  // Hero Enhancements
  editBranchBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    backgroundColor: "#2563EB",
    paddingVertical: 8,
    borderRadius: 8,
    marginVertical: 4
  },
  editBranchBtnText: { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  metaRowWithIcon: { flexDirection: "row", alignItems: "center", gap: 6 },

  // Map Box
  mapBox: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    padding: 10,
    gap: 8,
    marginTop: 6
  },
  mapHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center"
  },
  mapTitleGroup: { flexDirection: "row", alignItems: "center", gap: 6 },
  mapTitleText: { fontSize: 12, fontWeight: "700", color: "#334155" },
  openInMapsBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: "#EFF6FF",
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#BFDBFE"
  },
  openInMapsBtnText: { fontSize: 11, fontWeight: "700", color: "#2563EB" },
  mapCanvasPlaceholder: {
    height: 70,
    backgroundColor: "#E2E8F0",
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    gap: 4
  },
  mapCanvasText: { fontSize: 11, color: "#64748B", fontWeight: "600" },

  // Sub-Tabs Scroll
  detailTabsScroll: { flexDirection: "row", gap: 8, paddingVertical: 4 },
  detailTabBtn: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1"
  },
  detailTabBtnActive: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB"
  },
  detailTabBtnText: { fontSize: 12, fontWeight: "600", color: "#64748B" },
  detailTabBtnTextActive: { color: "#FFFFFF", fontWeight: "700" },

  // Outline button
  smallOutlineBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF"
  },
  smallOutlineBtnText: { fontSize: 11, fontWeight: "600", color: "#475569" },

  // Team Member Row
  teamMemberRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#F8FAFC",
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#EDE9FE",
    alignItems: "center",
    justifyContent: "center"
  },
  avatarInitials: { fontSize: 14, fontWeight: "800", color: "#6D28D9" },
  teamMemberInfo: { flex: 1, gap: 2 },
  teamMemberName: { fontSize: 13, fontWeight: "700", color: "#0F172A" },
  teamMemberRole: { fontSize: 12, color: "#64748B" },
  teamMemberContact: { fontSize: 11, color: "#94A3B8" },

  // Performance Chart
  perfLegendRow: { flexDirection: "row", gap: 14, marginVertical: 4 },
  perfChartPlaceholder: {
    height: 80,
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: "dashed",
    borderColor: "#CBD5E1",
    alignItems: "center",
    justifyContent: "center",
    gap: 6
  },
  perfChartPlaceholderText: { fontSize: 11, color: "#64748B", fontWeight: "500" },

  // Project Status Box
  projectStatusBox: { flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 8 },
  projectRingVisual: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 6,
    borderColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center"
  },
  projectTotalCount: { fontSize: 20, fontWeight: "800", color: "#0F172A" },
  projectTotalLabel: { fontSize: 8, color: "#64748B", fontWeight: "600" },
  projectLegendGroup: { flex: 1, gap: 6 },

  // Quick Actions Grid
  quickActionsGrid: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  quickActionBtn: {
    flex: 1,
    minWidth: "45%",
    height: 40,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: 8
  },
  quickActionBtnText: { color: "#FFFFFF", fontSize: 12, fontWeight: "700" },

  // Sub-Cards Elements
  emptyCardText: { fontSize: 12, color: "#94A3B8", fontStyle: "italic", marginVertical: 6 },
  docActionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    height: 38,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#F8FAFC"
  },
  docActionBtnText: { fontSize: 12, fontWeight: "600", color: "#2563EB" },

  // Activity Feed
  activityFeedList: { gap: 10, marginTop: 4 },
  activityFeedItem: { flexDirection: "row", gap: 10, alignItems: "flex-start" },
  activityAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2
  },
  activityFeedContent: { flex: 1, gap: 2 },
  activityFeedTitle: { fontSize: 12, fontWeight: "600", color: "#0F172A" },
  activityFeedMeta: { fontSize: 11, color: "#94A3B8" },

  // Live CareGanga Wizard Styles
  wizardStepperScroll: { flexDirection: "row", gap: 10, paddingVertical: 4 },
  wizardStepItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 8,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  wizardStepItemActive: {
    backgroundColor: "#EEF2FF",
    borderColor: "#4F46E5"
  },
  wizardStepItemCompleted: {
    backgroundColor: "#F0FDF4",
    borderColor: "#BBF7D0"
  },
  wizardStepBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center"
  },
  wizardStepBadgeActive: {
    backgroundColor: "#4F46E5"
  },
  wizardStepBadgeCompleted: {
    backgroundColor: "#16A34A"
  },
  wizardStepBadgeText: { fontSize: 11, fontWeight: "700", color: "#64748B" },
  wizardStepBadgeTextActive: { color: "#FFFFFF" },
  wizardStepBadgeTextCompleted: { color: "#FFFFFF" },
  wizardStepTitleText: { fontSize: 12, fontWeight: "600", color: "#64748B" },
  wizardStepTitleTextActive: { color: "#4F46E5", fontWeight: "700" },
  wizardFormHeading: { fontSize: 16, fontWeight: "800", color: "#0F172A" },
  wizardFormSub: { fontSize: 12, color: "#64748B", marginTop: 2, marginBottom: 8 },

  // Summary Card
  summaryRingRow: { flexDirection: "row", alignItems: "center", gap: 16, paddingVertical: 8 },
  summaryRingVisual: {
    width: 76,
    height: 76,
    borderRadius: 38,
    borderWidth: 5,
    borderColor: "#4F46E5",
    alignItems: "center",
    justifyContent: "center"
  },
  summaryRingPercent: { fontSize: 18, fontWeight: "800", color: "#0F172A" },
  summaryRingLabel: { fontSize: 9, color: "#64748B", fontWeight: "600" },
  summaryStatusInfo: { flex: 1, gap: 2 },
  summaryStatusLabel: { fontSize: 11, color: "#64748B", fontWeight: "600" },
  summaryStatusPill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    alignSelf: "flex-start",
    backgroundColor: "#FEF9C3",
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 12
  },
  summaryStatusPillText: { fontSize: 11, fontWeight: "700", color: "#854D0E" },
  summaryCodeText: { fontSize: 11, color: "#94A3B8", fontStyle: "italic" },

  // Key-value
  summaryKvBox: {
    backgroundColor: "#F8FAFC",
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 10,
    gap: 6,
    marginTop: 8
  },
  summaryKvRow: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  summaryKvKey: { fontSize: 11, color: "#64748B", fontWeight: "500" },
  summaryKvVal: { fontSize: 12, fontWeight: "700", color: "#0F172A" },

  // Summary Metrics
  summaryMetricsGrid: { flexDirection: "row", gap: 6, marginTop: 8 },
  summaryMetricItem: {
    flex: 1,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    padding: 8,
    alignItems: "center"
  },
  summaryMetricVal: { fontSize: 15, fontWeight: "800", color: "#0F172A" },
  summaryMetricLabel: { fontSize: 9, color: "#64748B", marginTop: 2, textAlign: "center" },

  // Summary Docs
  summaryDocsBox: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    padding: 10,
    gap: 8,
    marginTop: 8
  },
  summaryDocsHeading: { fontSize: 12, fontWeight: "700", color: "#0F172A" },
  summaryDocsCount: { fontSize: 11, fontWeight: "700", color: "#2563EB" },
  docCheckItem: { flexDirection: "row", alignItems: "center", gap: 8 },
  docCheckCircle: { width: 16, height: 16, alignItems: "center", justifyContent: "center" },
  docCheckEmpty: { width: 12, height: 12, borderRadius: 6, borderWidth: 1.5, borderColor: "#CBD5E1" },
  docCheckText: { fontSize: 11, color: "#475569", fontWeight: "500" },

  // Approval Track
  approvalWorkflowBox: { marginTop: 10, gap: 8 },
  approvalTrackHeading: { fontSize: 12, fontWeight: "700", color: "#0F172A" },
  approvalTrackLine: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  approvalTrackNode: { alignItems: "center", flex: 1, gap: 4 },
  approvalTrackCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: "#E2E8F0",
    alignItems: "center",
    justifyContent: "center"
  },
  approvalTrackCircleActive: { backgroundColor: "#4F46E5" },
  approvalTrackCircleText: { fontSize: 10, fontWeight: "700", color: "#64748B" },
  approvalTrackCircleTextActive: { color: "#FFFFFF" },
  approvalTrackLabel: { fontSize: 9, color: "#64748B", textAlign: "center" },

  // Wizard Action Buttons
  wizardActionsCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 12,
    elevation: 2
  },
  wizardActionsRow: { flexDirection: "row", gap: 8, alignItems: "center" },
  wizardBtnDraft: {
    flex: 1,
    height: 42,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#CBD5E1",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  wizardBtnDraftText: { fontSize: 12, fontWeight: "700", color: "#334155" },
  wizardBtnCancel: {
    paddingHorizontal: 12,
    height: 42,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center"
  },
  wizardBtnCancelText: { fontSize: 12, fontWeight: "600", color: "#64748B" },
  wizardBtnPrimary: {
    flex: 2,
    height: 42,
    borderRadius: 8,
    backgroundColor: "#4F46E5",
    borderWidth: 1,
    borderColor: "#4338CA",
    alignItems: "center",
    justifyContent: "center"
  },
  wizardBtnPrimaryText: { fontSize: 13, fontWeight: "700", color: "#FFFFFF" }
});
