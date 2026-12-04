"use client";
import {ProjectCoverPanel} from "../projects/project-cover-panel";
import { useCallback, useEffect, useMemo, useState } from "react";
import "./foundation-structure.css";
import {DocumentBrandingPanel} from "./document-branding-panel";
import { useRouter } from "next/navigation";
import {
  Building2,
  MapPin,
  Network,
  RefreshCw,
  Search,
  Download,
  Plus,
  Pencil,
  Clock,
  ShieldCheck,
  CheckCircle2,
  XCircle,
  Calendar,
  Phone,
  FileText,
  X,
  Users,
  Layers,
  AlertCircle,
  HelpCircle,
  UserCheck,
  Eye,
  MoreVertical,
  Power,
  Send,
  Trash2,
} from "lucide-react";
import { CustomDropdown } from "../../shared/custom-dropdown";

type Profile = {
  legalName: string;
  officialContact: string;
  postalAddress: string;
  registrationRef: string | null;
  registrationAuthority: string | null;
  registrationDate: string | null;
  organizationType?: string | null;
  organizationPan?: string | null;
  organizationTan?: string | null;
  organizationGstin?: string | null;
  registration12ab?: string | null;
  registration80g?: string | null;
  taxDeductionStatus?: string | null;
  organizationWebsite?: string | null;
  version: number;
  updatedAt: string;
};

type Area = {
  areaRef: string;
  level: string;
  name: string;
  parentRef: string | null;
  code: string | null;
  status: string;
  version: number;
};

type Dept = {
  departmentRef: string;
  departmentCode?: string;
  name: string;
  kind: string;
  description: string;
  active: boolean;
  version: number;
  scope: string;
  openingDate: string | null;
  parentRef: string | null;
  geographyRef: string | null;
  geographyName?: string | null;
  headAccountRef: string | null;
  headDisplayName: string | null;
  parentName?: string | null;
  assignedOfficeholders?: number;
  staffCount?: number;
  volunteerCount?: number;
  projectCount?: number;
  branchCount?: number;
};

type DepartmentChild = { departmentRef:string; name:string; kind:string; active:boolean };
type DepartmentBranch = { branchRef:string;branchName:string;branchCode:string;status:string;linkRef:string|null;linkedAt:string|null };
type DepartmentDetail = {department:Dept;qrMatrix:boolean[][];subdepartments:DepartmentChild[];moreSubdepartments:boolean;linkedBranches?:{branchRef:string;branchName:string;branchCode:string;status:string}[]};
type BranchAssociationPage = {branches:DepartmentBranch[];nextOffset:number|null};
type RecentActivity = {action:string;departmentName:string;recordedAt:string};
type BranchOption = {branchRef:string;branchCode:string;name:string;status:string};
type CreationOptions = {
  eligibleBranches:{value:string;label:string;code:string}[];
  eligibleProjects:{value:string;label:string;code:string;plannedBudgetMinor:string;status:string}[];
  stageReviewerOptions:{value:string;label:string}[][];
};

type DepartmentProject={ref:string;code:string;title:string;status:string;branch:string|null;branchRef:string|null;version:number;linked:boolean;canChange:boolean;plannedStart:string|null;plannedEnd:string|null;plannedBudgetMinor:string|null};
type ProjectBudgetRow={projectRef:string;linked:number;approved:number;ceilingMinor:string;allocatedMinor:string;utilizedMinor:string};
type DepartmentProjectPage={items:DepartmentProject[];counts:{total:number;active:number;planned:number;completed:number};finance:{status:string;linked:number|null;approved:number|null;ceilingMinor:string|null;allocatedMinor:string|null;utilizedMinor:string|null;projectRows?:ProjectBudgetRow[]};nextOffset:number|null};
const departmentMoney=(minor:string|null|undefined)=>{if(minor==null)return "—";try{const n=BigInt(minor);return "₹"+(n/100n).toLocaleString("en-IN")+"."+(n%100n).toString().padStart(2,"0");}catch{return "Unavailable";}};
const rupeesToMinor=(raw:string):string|null=>{const t=raw.trim();if(!t)return null;if(!/^(0|[1-9][0-9]{0,11})(\.[0-9]{1,2})?$/.test(t))return undefined as unknown as null;const [p,q=""]=t.split(".");return (BigInt(p)*100n+BigInt((q+"00").slice(0,2))).toString();};
const minorToRupees=(minor:string|null|undefined):string=>{if(minor==null||minor==="")return "";try{const n=BigInt(minor);const r=n%100n;return r===0n?(n/100n).toString():`${n/100n}.${r.toString().padStart(2,"0")}`;}catch{return "";}};
const formatDisplayDate=(iso:string|null|undefined)=>{if(!iso)return "—";const d=new Date(iso+"T00:00:00Z");if(Number.isNaN(d.getTime()))return iso;return d.toLocaleDateString("en-GB",{day:"numeric",month:"short",year:"numeric",timeZone:"UTC"});};

type DepartmentDraftItem={
  draftRef:string;version:number;status:string;
  payload:{
    name:string;kind:string;description:string;openingDate:string|null;geographyRef:string|null;parentRef:string|null;headRef:string|null;
    branchRefs?:string[];teamMembers?:{accountRef:string;officeRole:string}[];projectAllocations?:{projectRef:string;allocatedBudgetMinor:string|null}[];stageReviewers?:(string|null)[];
  };
  headDisplayName?:string|null;
  teamMemberLabels?:{accountRef:string;displayName:string;officeRole:string}[];
  branchLabels?:{branchRef:string;name:string;branchCode:string}[];
  projectLabels?:{projectRef:string;title:string;code:string;allocatedBudgetMinor:string|null}[];
  reviewerLabels?:(string|null)[];
  caseRef:string|null;caseNumber:string|null;caseRevision:number|null;departmentRef:string|null;stageLabel:string|null;stageRole:string|null;requiresPassword:boolean;canEdit:boolean;canSubmit:boolean;canReview:boolean;
};
type DepartmentDraftPage={items:DepartmentDraftItem[];nextOffset:number|null;canConfigure:boolean;route:{roleRef:string;roleName:string;label:string}[]|null;roleOptions:{value:string;label:string}[][]};

type DeptSummary = {
  total: number;
  active: number;
  inactive: number;
  committees: number;
  assignedOfficeholders?: number;
  staffCount?: number;
  volunteerCount?: number;
  projectCount?: number;
  topDepartments?: {departmentRef:string;name:string;staffCount:number}[];
};

type Officeholder = {
  value: string;
  label: string;
};

type Participant = {
  participationRef: string;
  accountRef: string;
  displayName: string | null;
  officeRole: string;
  activeUntil: string | null;
};

type Pending = {
  method: "PATCH" | "POST";
  url: string;
  action: string;
  body: Record<string, unknown>;
  requestKey: string;
};

type Tab = "profile" | "geography" | "departments";

const endpoint = "/api/foundation";

async function json<T>(path: string, options?: RequestInit, base=endpoint): Promise<T> {
  const response = await fetch(base + path, { cache: "no-store", ...options });
  const raw: unknown = await response.json().catch(() => null);
  if (!response.ok) {
    if (raw && typeof raw === "object" && "message" in raw && typeof raw.message === "string")
      throw Object.assign(new Error(raw.message), { status: response.status });
    throw Object.assign(new Error("The Foundation service is unavailable."), { status: response.status });
  }
  return raw as T;
}

const requestKey = () => crypto.randomUUID();

const initialProfile = {
  legalName: "",
  officialContact: "",
  postalAddress: "",
  registrationRef: "",
  registrationAuthority: "",
  registrationDate: "",
  organizationType: "",
  organizationPan: "",
  organizationTan: "",
  organizationGstin: "",
  registration12ab: "",
  registration80g: "",
  taxDeductionStatus: "",
  organizationWebsite: "",
};

const levels = ["STATE", "DISTRICT", "SUBDIVISION", "BLOCK"];
const parentLevels: Record<string, string[]> = {
  STATE: [],
  DISTRICT: ["STATE"],
  SUBDIVISION: ["DISTRICT"],
  BLOCK: ["DISTRICT", "SUBDIVISION"],
};

function departmentQuery(search:string,kind:string,status:string,parent:string,head:string,from:string,to:string,area:string,state="ALL",district="ALL",branch="ALL"){
  const params=new URLSearchParams();
  if(search.trim())params.set("search",search.trim());
  if(kind!=="ALL")params.set("kind",kind);
  if(status!=="ALL")params.set("status",status);
  if(parent!=="ALL")params.set("parent",parent||"NONE");
  if(head!=="ALL")params.set("head",head||"NONE");
  if(from)params.set("from",from);
  if(to)params.set("to",to);
  if(area!=="ALL")params.set("area",area);
  if(state!=="ALL")params.set("state",state);
  if(district!=="ALL")params.set("district",district);
  if(branch!=="ALL")params.set("branch",branch);
  return params.toString();
}

export function FoundationStructurePanel({ actions,departmentRoute,initialDepartmentRef,initialSection }: { actions: string[];departmentRoute?:"list"|"new"|"detail";initialDepartmentRef?:string;initialSection?:"profile"|"geography" }) {
  const router=useRouter();
  const can = (permission: string) => actions.includes(permission);
  const available: Tab[] = [
    ...(can("foundation.profile.view") ? ["profile" as const] : []),
    ...(can("foundation.geography.view") ? ["geography" as const] : []),
    ...(can("foundation.departments.view") ? ["departments" as const] : []),
  ];

  const [tab, setTab] = useState<Tab>(() => initialSection&&available.includes(initialSection)?initialSection:available.includes("departments") ? "departments" : available[0] ?? "profile");
  const [profile, setProfile] = useState<Profile | null>(null);
  const [form, setForm] = useState(initialProfile);
  const [areas, setAreas] = useState<Area[]>([]);
  const [areaNextOffset, setAreaNextOffset] = useState<number | null>(null);
  const [departments, setDepartments] = useState<Dept[]>([]);
  const [departmentNextOffset, setDepartmentNextOffset] = useState<number | null>(null);
  const [departmentSummary, setDepartmentSummary] = useState<DeptSummary | null>(null);
  const [departmentEditorOpen, setDepartmentEditorOpen] = useState(departmentRoute==="new");
  const [officeholders, setOfficeholders] = useState<Officeholder[]>([]);
  const [officeholderSearch, setOfficeholderSearch] = useState("");
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [participantsReadyFor,setParticipantsReadyFor]=useState<string|null>(null);
  const [focusedDept, setFocusedDept] = useState<string | null>(initialDepartmentRef??null);
  const [detailRecord,setDetailRecord]=useState<Dept|null>(null);
  const [departmentChildren,setDepartmentChildren]=useState<DepartmentChild[]>([]);
  const [departmentQr,setDepartmentQr]=useState<boolean[][]>([]);
  const [moreDepartmentChildren,setMoreDepartmentChildren]=useState(false);
  const [detailRevision,setDetailRevision]=useState(0);
  const [detailFailed,setDetailFailed]=useState(false);

  // Geography form state
  const [areaRef, setAreaRef] = useState<string | null>(null);
  const [areaName, setAreaName] = useState("");
  const [areaLevel, setAreaLevel] = useState("STATE");
  const [areaParent, setAreaParent] = useState("");
  const [areaCode, setAreaCode] = useState("");
  const [areaStatus, setAreaStatus] = useState("ACTIVE");
  const [areaVersion, setAreaVersion] = useState(0);

  // Department form state
  const [deptRef, setDeptRef] = useState<string | null>(null);
  const [draftRef,setDraftRef]=useState<string|null>(null);
  const [deptName, setDeptName] = useState("");
  const [deptKind, setDeptKind] = useState("DEPARTMENT");
  const [deptDescription, setDeptDescription] = useState("");
  const [deptArea, setDeptArea] = useState("");
  const [deptParent, setDeptParent] = useState("");
  const [deptHead, setDeptHead] = useState("");
  const [deptOpening, setDeptOpening] = useState("");
  const [deptActive, setDeptActive] = useState(true);
  const [deptVersion, setDeptVersion] = useState(0);
  const [draftBranchRefs, setDraftBranchRefs] = useState<string[]>([]);
  const [draftTeamMembers, setDraftTeamMembers] = useState<{ accountRef: string; displayName: string; officeRole: string }[]>([]);
  const [draftTeamAccount, setDraftTeamAccount] = useState("");
  const [draftTeamRole, setDraftTeamRole] = useState("");
  const [draftProjects, setDraftProjects] = useState<{ projectRef: string; title: string; code: string; allocatedBudgetRupees: string }[]>([]);
  const [draftProjectPick, setDraftProjectPick] = useState("");
  const [draftProjectBudget, setDraftProjectBudget] = useState("");
  const [draftStageReviewers, setDraftStageReviewers] = useState<[string, string, string]>(["", "", ""]);
  const [creationOptions, setCreationOptions] = useState<CreationOptions>({ eligibleBranches: [], eligibleProjects: [], stageReviewerOptions: [[], [], []] });

  // Participant form state
  const [participantAccount, setParticipantAccount] = useState("");
  const [participantRole, setParticipantRole] = useState("");

  // UI state
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);
  const [detailTab, setDetailTab] = useState<"overview" | "team" | "projects" | "branches" | "documents" | "approvals" | "comments">("overview");
  const [openMoreRef, setOpenMoreRef] = useState<string | null>(null);
  const [recentActivities, setRecentActivities] = useState<RecentActivity[]>([]);
  const [branchOptions, setBranchOptions] = useState<BranchOption[]>([]);
  // Escape key handler for modals
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") {
        setAudit(null);
        setOpenMoreRef(null);
      }
    }
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  const [audit, setAudit] = useState<{ title: string; events: { action: string; version: number; recordedAt: string }[] } | null>(null);
  const [exportOffset, setExportOffset] = useState<Record<string, number>>({ AREAS: 0, DEPARTMENTS: 0 });
  const [search, setSearch] = useState("");
  const [departmentKindFilter, setDepartmentKindFilter] = useState("ALL");
  const [departmentStatusFilter, setDepartmentStatusFilter] = useState("ALL");
  const [departmentParentFilter, setDepartmentParentFilter] = useState("ALL");
  const [departmentHeadFilter, setDepartmentHeadFilter] = useState("ALL");
  const [departmentOpeningFrom, setDepartmentOpeningFrom] = useState("");
  const [departmentOpeningTo, setDepartmentOpeningTo] = useState("");
  const [departmentFiltersOpen, setDepartmentFiltersOpen] = useState(true);
  const [departmentPage, setDepartmentPage] = useState(0);
  const [departmentPageSize, setDepartmentPageSize] = useState(10);
  const [departmentSearch,setDepartmentSearch]=useState("");
  const [departmentAreaFilter,setDepartmentAreaFilter]=useState("ALL");
  const [departmentStateFilter,setDepartmentStateFilter]=useState("ALL");
  const [departmentDistrictFilter,setDepartmentDistrictFilter]=useState("ALL");
  const [departmentBranchFilter,setDepartmentBranchFilter]=useState("ALL");
  const [appliedDepartmentQuery,setAppliedDepartmentQuery]=useState("");
  const [departmentOptions,setDepartmentOptions]=useState<Dept[]>([]);
  const [departmentFilterRequest,setDepartmentFilterRequest]=useState(0);

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    setDetailRevision(x=>x+1);
    const work: Promise<void>[] = [];
    if (tab==="profile"&&can("foundation.profile.view")) {
      work.push(
        json<{ profile: Profile | null }>("/profile")
          .then((x) => {
            setProfile(x.profile);
            setForm(
              x.profile
                ? {
                    legalName: x.profile.legalName,
                    officialContact: x.profile.officialContact,
                    postalAddress: x.profile.postalAddress,
                    registrationRef: x.profile.registrationRef ?? "",
                    registrationAuthority: x.profile.registrationAuthority ?? "",
                    registrationDate: x.profile.registrationDate ?? "",
                    organizationType: x.profile.organizationType ?? "",
                    organizationPan: x.profile.organizationPan ?? "",
                    organizationTan: x.profile.organizationTan ?? "",
                    organizationGstin: x.profile.organizationGstin ?? "",
                    registration12ab: x.profile.registration12ab ?? "",
                    registration80g: x.profile.registration80g ?? "",
                    taxDeductionStatus: x.profile.taxDeductionStatus ?? "",
                    organizationWebsite: x.profile.organizationWebsite ?? "",
                  }
                : initialProfile
            );
          })
          .catch((err) => {
            setProfile(null);
            setForm(initialProfile);
            throw err;
          })
      );
    }
    if ((tab==="geography"||tab==="departments"&&(departmentRoute!=="detail"||departmentEditorOpen))&&can("foundation.geography.view")) {
      work.push(
        json<{ areas: Area[]; nextOffset: number | null }>("/geography")
          .then((x) => {
            setAreas(x.areas);
            setAreaNextOffset(x.nextOffset);
          })
          .catch((err) => {
            setAreas([]);
            setAreaNextOffset(null);
            throw err;
          })
      );
    }
    if (tab==="departments"&&(departmentRoute!=="detail"||departmentEditorOpen)&&can("foundation.departments.view")) {
      work.push(
        json<{ departments: Dept[]; summary: DeptSummary; nextOffset: number | null; recentActivities?: RecentActivity[] }>("/departments"+(appliedDepartmentQuery?"?"+appliedDepartmentQuery:""))
          .then((x) => {
            setDepartments(x.departments);
            if(!appliedDepartmentQuery)setDepartmentOptions(x.departments);
            setDepartmentSummary(x.summary);
            setDepartmentNextOffset(x.nextOffset);
            setRecentActivities(x.recentActivities??[]);
          })
          .catch((err) => {
            setDepartments([]);
            setDepartmentSummary(null);
            if(!appliedDepartmentQuery)setDepartmentOptions([]);
            setDepartmentNextOffset(null);
            setRecentActivities([]);
            throw err;
          })
      );
      if(departmentEditorOpen&&can("foundation.departments.manage"))work.push(
        json<CreationOptions>("/department-approvals/creation-options")
          .then((x) => setCreationOptions(x))
          .catch(() => setCreationOptions({ eligibleBranches: [], eligibleProjects: [], stageReviewerOptions: [[], [], []] }))
      );
    }
    if (tab==="departments"&&departmentRoute!=="detail"&&can("foundation.departments.view") && appliedDepartmentQuery) {
      work.push(json<{departments:Dept[]}>("/departments").then(x=>setDepartmentOptions(x.departments)).catch(()=>setDepartmentOptions([])));
    }
    if (tab==="departments"&&departmentRoute!=="detail"&&can("foundation.branches.view")) {
      work.push(
        json<{ branches: BranchOption[] }>("/operating-branches")
          .then((x) => setBranchOptions(x.branches ?? []))
          .catch(() => setBranchOptions([]))
      );
    }
    if (tab==="departments"&&(departmentRoute!=="detail"||departmentEditorOpen||detailTab==="team")&&can("foundation.departments.assign")) {
      work.push(
        json<{ options: Officeholder[] }>("/officeholders/options")
          .then((x) => setOfficeholders(x.options))
          .catch((err) => {
            setOfficeholders([]);
            throw err;
          })
      );
    }

    const results = await Promise.allSettled(work);
    if (results.some((x) => x.status === "rejected")) {
      setError("Some Foundation information could not be verified. Try refreshing the section.");
    }
    setLoading(false);
  }, [actions.join(","),appliedDepartmentQuery,departmentFilterRequest,tab,departmentRoute,departmentEditorOpen,detailTab==="team"]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(()=>{
    setDetailRecord(null);setDetailFailed(false);setDepartmentChildren([]);setMoreDepartmentChildren(false);setDepartmentQr([]);
    if(!focusedDept||!can("foundation.departments.view"))return;
    let active=true;
    void json<DepartmentDetail>("/departments/"+encodeURIComponent(focusedDept)).then(result=>{if(active){setDetailRecord(result.department);setDepartmentQr(result.qrMatrix??[]);setDepartmentChildren(result.subdepartments);setMoreDepartmentChildren(result.moreSubdepartments);}}).catch(()=>{if(active){setDetailFailed(true);setError("Department information cannot be verified.");}});
    return ()=>{active=false;};
  },[focusedDept,detailRevision,actions.join(",")]);

  useEffect(() => {
    if (!focusedDept || detailTab!=="team" || !can("foundation.departments.view")) {
      setParticipants([]);
      return;
    }
    let active = true;
    setParticipantsReadyFor(null);
    setParticipants([]);
    void json<{ participants: Participant[] }>("/departments/" + encodeURIComponent(focusedDept) + "/participants")
      .then((result) => {
        if (active) {setParticipants(result.participants);setParticipantsReadyFor(focusedDept);}
      })
      .catch(() => {
        if (active) {
          setParticipants([]);
          setError("Officeholder history cannot be verified.");
        }
      });
    return () => {
      active = false;
    };
  }, [focusedDept, detailRevision, actions.join(","),detailTab]);



  const eligibleParents = useMemo(
    () => areas.filter((x) => parentLevels[areaLevel]?.includes(x.level) && x.status === "ACTIVE" && x.areaRef !== areaRef),
    [areas, areaLevel, areaRef]
  );
  const selectedDept = detailRecord?.departmentRef===focusedDept?detailRecord:null;
  function backToDepartmentDirectory(){
    if(departmentRoute&&departmentRoute!=="list")router.push("/admin/departments");
    else setFocusedDept(null);
  }
  function openDepartment(ref:string){
    setOpenMoreRef(null);
    if(departmentRoute==="list"){router.push("/admin/departments/"+encodeURIComponent(ref));return;}
    setDetailTab("overview");setParticipantsReadyFor(null);setParticipants([]);setParticipantAccount("");setParticipantRole("");setFocusedDept(ref);
  }
  const visibleAreas = areas.filter((x) => x.name.toLowerCase().includes(search.toLowerCase()));
  const visibleDepartments = departments;
  function applyDepartmentFilters(kind=departmentKindFilter,status=departmentStatusFilter){
    setAppliedDepartmentQuery(departmentQuery(departmentSearch,kind,status,departmentParentFilter,departmentHeadFilter,departmentOpeningFrom,departmentOpeningTo,departmentAreaFilter,departmentStateFilter,departmentDistrictFilter,departmentBranchFilter));
    setDepartmentPage(0);setFocusedDept(null);setDepartmentFilterRequest(x=>x+1);
  }
  function resetDepartmentFilters(){
    setDepartmentSearch("");setDepartmentKindFilter("ALL");setDepartmentStatusFilter("ALL");setDepartmentParentFilter("ALL");setDepartmentHeadFilter("ALL");setDepartmentOpeningFrom("");setDepartmentOpeningTo("");setDepartmentAreaFilter("ALL");setDepartmentStateFilter("ALL");setDepartmentDistrictFilter("ALL");setDepartmentBranchFilter("ALL");setAppliedDepartmentQuery("");setFocusedDept(null);setDepartmentPage(0);setDepartmentFilterRequest(x=>x+1);
  }

  const departmentPageCount = Math.max(1, Math.ceil(visibleDepartments.length / departmentPageSize));
  const currentDepartmentPage = Math.min(departmentPage, departmentPageCount - 1);
  const pagedDepartments = visibleDepartments.slice(currentDepartmentPage * departmentPageSize, (currentDepartmentPage + 1) * departmentPageSize);
  useEffect(() => {
    setDepartmentPage(0);
  }, [appliedDepartmentQuery,departmentPageSize]);

  async function send(write: Pending) {
    setBusy(true);
    setNotice("");
    setError("");
    setPending(write);
    try {
      const outcome = await json<{ status: string; recordRef?: string; version?: number; caseNumber?: string }>(write.url, {
        method: write.method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(write.body),
      },write.action==="PROJECT_DEPARTMENT_CHANGE"?"/api/projects":endpoint);
      setPending(null);
      if (write.action === "AREA_CREATE" || write.action === "AREA_UPDATE") resetArea();
      if (write.action === "DEPARTMENT_DRAFT_SAVE" && outcome.recordRef && outcome.version) {
        setDraftRef(outcome.recordRef);
        setDeptVersion(outcome.version);
        setNotice("Draft saved. Attach compliance documents below or submit for 3-stage approval.");
      } else {
        setNotice(write.action === "DEPARTMENT_DRAFT_SUBMIT" ? `Submitted for approval${outcome.caseNumber ? " (" + outcome.caseNumber + ")" : ""}.` : "Change confirmed.");
        if (write.action === "DEPARTMENT_CREATE" || write.action === "DEPARTMENT_UPDATE" || write.action === "DEPARTMENT_DRAFT_SAVE" || write.action === "DEPARTMENT_DRAFT_SUBMIT") resetDepartment();
      }
      if (write.action === "PARTICIPANT_ADD") {
        setParticipantAccount("");
        setParticipantRole("");
      }
      await reload();
    } catch (e) {
      const status = e && typeof e === "object" && "status" in e ? Number(e.status) : 503;
      setError(e instanceof Error ? e.message : "The result cannot be confirmed.");
      if (status !== 503) setPending(null);
    } finally {
      setBusy(false);
    }
  }

  function save(method: "POST" | "PATCH", url: string, action: string, data: Record<string, unknown>) {
    if (pending || busy) return;
    const key = requestKey();
    void send({ method, url, action, requestKey: key, body: { ...data, requestKey: key } });
  }

  async function checkPending() {
    if (!pending || busy) return;
    // Branch command replay is scoped by its owner; it does not use the
    // Foundation profile/department command lookup endpoint.
    if(pending.action==="DEPARTMENT_BRANCH_LINK"||pending.action==="DEPARTMENT_BRANCH_UNLINK"||pending.action==="PROJECT_DEPARTMENT_CHANGE"||pending.action==="DEPARTMENT_DRAFT_SUBMIT"||pending.action==="DEPARTMENT_DRAFT_DECIDE"||pending.action==="DEPARTMENT_ROUTE_CONFIGURE"){
      await send(pending);return;
    }
    setBusy(true);
    setError("");
    try {
      const x = await json<{ status: string; recordRef?: string; version?: number }>(`/changes/${pending.action}/${pending.requestKey}`);
      if (x.status === "CONFIRMED") {
        setPending(null);
        if(pending.action==="DEPARTMENT_DRAFT_SAVE"&&x.recordRef&&x.version){
          setDraftRef(x.recordRef);setDeptVersion(x.version);
          setNotice("Your previous draft save is confirmed. You may attach compliance documents or submit.");
        }else{
          setNotice("Your previous change is confirmed.");
          if(pending.action==="DEPARTMENT_CREATE"||pending.action==="DEPARTMENT_UPDATE"||pending.action==="DEPARTMENT_DRAFT_SAVE")resetDepartment();
        }
        if(pending.action==="PARTICIPANT_ADD"){setParticipantAccount("");setParticipantRole("");}
        await reload();
      } else setNotice("Not confirmed. You may retry the same original request.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Confirmation is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  async function loadMoreAreas() {
    if (areaNextOffset === null || busy) return;
    setBusy(true);
    setError("");
    try {
      const next = await json<{ areas: Area[]; nextOffset: number | null }>("/geography?offset=" + areaNextOffset);
      setAreas((previous) => {
        const prior = new Set(previous.map((x) => x.areaRef));
        return [...previous, ...next.areas.filter((x) => !prior.has(x.areaRef))];
      });
      setAreaNextOffset(next.nextOffset);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Additional areas could not be loaded.");
    } finally {
      setBusy(false);
    }
  }

  async function findEligibleOfficeholders() {
    if (busy || !can("foundation.departments.assign")) return;
    setBusy(true);
    setError("");
    try {
      const result = await json<{ options: Officeholder[] }>(
        "/officeholders/options?search=" + encodeURIComponent(officeholderSearch.trim())
      );
      setOfficeholders(result.options);
      if (result.options.length === 1) {
        setParticipantAccount(result.options[0].value);
      }
      if (result.options.length === 0) setNotice("No eligible staff account matched. Try another name.");
    } catch (e) {
      setOfficeholders([]);
      setError(e instanceof Error ? e.message : "Eligible staff accounts cannot be verified.");
    } finally {
      setBusy(false);
    }
  }

  async function loadMoreDepartments() {
    if (departmentNextOffset === null || busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await json<{ departments: Dept[]; nextOffset: number | null }>(
        "/departments?offset=" + departmentNextOffset+(appliedDepartmentQuery?"&"+appliedDepartmentQuery:"")
      );
      setDepartments((previous) => {
        const seen = new Set(previous.map((x) => x.departmentRef));
        return [...previous, ...data.departments.filter((x) => !seen.has(x.departmentRef))];
      });
      if(!appliedDepartmentQuery)setDepartmentOptions(previous=>Array.from(new Map([...previous,...data.departments].map(d=>[d.departmentRef,d])).values()));
      setDepartmentNextOffset(data.nextOffset);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Additional departments could not be loaded.");
    } finally {
      setBusy(false);
    }
  }

  async function showHistory(kind: "PROFILE" | "AREA" | "DEPARTMENT" | "PARTICIPANT", ref: string, title: string) {
    setError("");
    setAudit(null);
    try {
      const result = await json<{ events: { action: string; version: number; recordedAt: string }[] }>(
        "/history/" + kind + "/" + encodeURIComponent(ref)
      );
      setAudit({ title, events: result.events });
    } catch {
      setError("This Foundation history cannot be verified.");
    }
  }

  async function downloadPage(kind: "AREAS" | "DEPARTMENTS") {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await json<{ csv: string; filename: string; count: number; nextOffset: number | null }>(
        "/export?kind=" + kind + "&offset=" + exportOffset[kind]
      );
      const objectUrl = URL.createObjectURL(new Blob([data.csv], { type: "text/csv;charset=utf-8" }));
      const element = document.createElement("a");
      element.href = objectUrl;
      element.download = kind === "AREAS" ? "Foundation-areas.csv" : "Foundation-departments.csv";
      document.body.appendChild(element);
      element.click();
      element.remove();
      URL.revokeObjectURL(objectUrl);
      setExportOffset((old) => ({ ...old, [kind]: data.nextOffset ?? 0 }));
      setNotice(
        data.nextOffset === null
          ? "Exported the final page of source records."
          : "Exported one page. More verified records can be exported in the next page."
      );
    } catch {
      setError("Cannot confirm the Foundation export. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  function resetArea() {
    setAreaRef(null);
    setAreaName("");
    setAreaLevel("STATE");
    setAreaParent("");
    setAreaCode("");
    setAreaStatus("ACTIVE");
    setAreaVersion(0);
  }

  function editArea(x: Area) {
    setAreaRef(x.areaRef);
    setAreaName(x.name);
    setAreaLevel(x.level);
    setAreaParent(x.parentRef ?? "");
    setAreaCode(x.code ?? "");
    setAreaStatus(x.status);
    setAreaVersion(x.version);
  }

  function resetDepartment() {
    setDraftRef(null);setDeptRef(null);
    setDeptName("");
    setDeptKind("DEPARTMENT");
    setDeptDescription("");
    setDeptArea("");
    setDeptParent("");
    setDeptHead("");
    setDeptOpening("");
    setDeptActive(true);
    setDeptVersion(0);
    setDraftBranchRefs([]);
    setDraftTeamMembers([]);
    setDraftTeamAccount("");
    setDraftTeamRole("");
    setDraftProjects([]);
    setDraftProjectPick("");
    setDraftProjectBudget("");
    setDraftStageReviewers(["", "", ""]);
    setDepartmentEditorOpen(false);
    if(departmentRoute==="new")router.push("/admin/departments");
  }

  function resumeDepartmentDraft(d:DepartmentDraftItem){
    setDraftRef(d.draftRef);setDeptRef(null);setDeptVersion(d.version);setDeptName(d.payload.name);setDeptKind(d.payload.kind);setDeptDescription(d.payload.description);setDeptArea(d.payload.geographyRef??"");setDeptParent(d.payload.parentRef??"");setDeptHead(d.payload.headRef??"");setDeptOpening(d.payload.openingDate??"");setDeptActive(true);
    setDraftBranchRefs(d.payload.branchRefs??[]);
    setDraftTeamMembers((d.teamMemberLabels??(d.payload.teamMembers??[]).map(m=>({...m,displayName:"Staff account"}))));
    setDraftProjects((d.projectLabels??(d.payload.projectAllocations??[]).map(p=>({...p,title:"Project",code:""}))).map(p=>({projectRef:p.projectRef,title:p.title,code:p.code,allocatedBudgetRupees:minorToRupees(p.allocatedBudgetMinor)})));
    const sr=d.payload.stageReviewers??[null,null,null];
    setDraftStageReviewers([sr[0]??"",sr[1]??"",sr[2]??""]);
    setFocusedDept(null);setDepartmentEditorOpen(true);
  }
  function editDepartment(x: Dept) {
    setOpenMoreRef(null);
    setDraftRef(null);setDeptRef(x.departmentRef);
    setDeptName(x.name);
    setDeptKind(x.kind);
    setDeptDescription(x.description);
    setDeptArea(x.geographyRef ?? "");
    setDeptParent(x.parentRef ?? "");
    setDeptHead(x.headAccountRef ?? "");
    setDeptOpening(x.openingDate ?? "");
    setDeptActive(x.active);
    setDeptVersion(x.version);
    setDraftBranchRefs([]);setDraftTeamMembers([]);setDraftProjects([]);setDraftStageReviewers(["","",""]);
    setFocusedDept(x.departmentRef);
    setDepartmentEditorOpen(true);
  }
  function toggleDepartmentActive(x: Dept) {
    setOpenMoreRef(null);
    const nextActive = !x.active;
    if (!window.confirm((nextActive ? "Activate " : "Deactivate ") + x.name + "?")) return;
    save("PATCH", "/departments/" + x.departmentRef, "DEPARTMENT_UPDATE", {
      name: x.name,
      kind: x.kind,
      description: x.description,
      openingDate: x.openingDate,
      geographyRef: x.geographyRef,
      parentRef: x.parentRef,
      headAccountRef: x.headAccountRef,
      active: nextActive,
      expectedVersion: x.version,
    });
  }

  const setProfileField = (name: keyof typeof initialProfile, value: string) => {
    setForm((previous) => ({ ...previous, [name]: value }));
  };

  return (
    <div className="cg-foundation-page role-workspace">
      {/* Header */}
      <header className="cg-foundation-header topbar">
        <div className="cg-foundation-title-group">
          <h1>
            {tab === "departments" ? <CheckCircle2 size={24} color="#2563EB" /> : <ShieldCheck size={26} color="#2563EB" />}
            {tab === "departments" ? "Departments / Committees" : tab === "geography" ? "Geography" : "Foundation Profile"}
          </h1>
          <p>{tab === "departments" ? "Complete Command Center & Control Panel" : "Official profile, geography, departments and committees"}</p>
        </div>
        <button
          type="button"
          className="cg-btn-refresh"
          onClick={() => void reload()}
          disabled={loading || busy}
        >
          <RefreshCw size={15} className={loading ? "animate-spin" : ""} />
          Refresh actual records
        </button>
      </header>

      {/* Tabs Row */}
      {!departmentRoute&&<div className="cg-foundation-tabs toolbar" role="tablist" aria-label="Foundation structure sections">
        {available.map((key) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={tab === key}
            className={`cg-foundation-tab-btn ${tab === key ? "active" : ""}`}
            onClick={() => {
              setTab(key);
              setError("");
            }}
          >
            {key === "profile" && <Building2 size={16} />}
            {key === "geography" && <MapPin size={16} />}
            {key === "departments" && <Network size={16} />}
            {key === "profile" ? "Foundation Profile" : key === "geography" ? "Geography" : "Departments / Committees"}
          </button>
        ))}
      </div>}

      {departmentRoute==="list"&&(can("foundation.profile.view")||can("foundation.geography.view"))&&<nav className="cg-reference-dept-actions" aria-label="Related Foundation administration">
        {can("foundation.profile.view")&&<button type="button" className="cg-btn-secondary" disabled={busy||Boolean(pending)} onClick={()=>router.push("/admin/foundation?section=profile")}><Building2 size={14}/> Foundation Profile</button>}
        {can("foundation.geography.view")&&<button type="button" className="cg-btn-secondary" disabled={busy||Boolean(pending)} onClick={()=>router.push("/admin/foundation?section=geography")}><MapPin size={14}/> Geography</button>}
      </nav>}

      {/* Status & Alerts */}
      {loading && (
        <div className="cg-alert-banner cg-alert-notice" role="status">
          <RefreshCw size={16} className="animate-spin" />
          <span className="cg-module-loading">Checking current Foundation records…</span>
        </div>
      )}
      {notice && (
        <div className="cg-alert-banner cg-alert-notice notice" role="status">
          <CheckCircle2 size={16} />
          <span>{notice}</span>
        </div>
      )}
      {error && (
        <div className="cg-alert-banner cg-alert-error error" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {/* Pending Replay Notice */}
      {pending && (
        <div className="cg-alert-banner cg-alert-pending notice" role="status">
          <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
            <AlertCircle size={18} />
            <span>The previous save is not confirmed. Do not submit a different request yet.</span>
          </div>
          <div className="cg-alert-pending-actions">
            <button
              type="button"
              className="cg-action-btn-small primary"
              disabled={busy}
              onClick={() => void checkPending()}
            >
              Check original request
            </button>
            <button
              type="button"
              className="cg-action-btn-small"
              disabled={busy}
              onClick={() => void send(pending)}
            >
              Retry the same request
            </button>
          </div>
        </div>
      )}

      {/* History Modal / Drawer */}
      {audit && (
        <div
          className="cg-modal-backdrop"
          aria-label="Foundation change history"
          onClick={(e) => {
            if (e.target === e.currentTarget) setAudit(null);
          }}
        >
          <div className="cg-modal-card">
            <div className="cg-modal-header">
              <h2>{audit.title} — history</h2>
              <button
                type="button"
                className="cg-modal-close-btn"
                onClick={() => setAudit(null)}
                aria-label="Close history"
              >
                <X size={18} />
              </button>
            </div>
            <div className="cg-modal-body">
              <ol className="cg-history-list">
                {audit.events.map((event, i) => (
                  <li key={event.action + "-" + event.recordedAt + "-" + i} className="cg-history-item">
                    <Clock size={16} color="#64748B" style={{ marginTop: "0.15rem", flexShrink: 0 }} />
                    <div>
                      <strong style={{ textTransform: "capitalize" }}>
                        {event.action.replaceAll("_", " ").toLowerCase()}
                      </strong>{" "}
                      · version {event.version}
                      <div style={{ fontSize: "0.75rem", color: "#64748B", marginTop: "0.15rem" }}>
                        {new Date(event.recordedAt).toLocaleString()}
                      </div>
                    </div>
                  </li>
                ))}
              </ol>
              {audit.events.length === 0 && <p className="cg-empty-state">No recorded changes yet.</p>}
            </div>
          </div>
        </div>
      )}

      {/* TAB 1: Foundation Profile */}
      {tab === "profile" && can("foundation.profile.view") && (
        <section className="cg-f-card role-pane">
          <div className="cg-f-card-header role-pane-heading">
            <div>
              <h2 className="cg-f-card-title">
                <Building2 size={20} color="#2563EB" />
                Official Foundation profile
              </h2>
              <p className="cg-f-card-subtitle">Private records; publication is controlled separately.</p>
            </div>
          </div>

          <form
            className="form"
            onSubmit={(event) => {
              event.preventDefault();
              save("PATCH", "/profile", "PROFILE_SAVE", {
                ...form,
                registrationRef: form.registrationRef || null,
                registrationAuthority: form.registrationAuthority || null,
                registrationDate: form.registrationDate || null,
                expectedVersion: profile?.version ?? 0,
              });
            }}
          >
            <div className="cg-profile-grid">
              <div className="cg-field-group">
                <label className="cg-field-label field">
                  <Building2 size={14} color="#64748B" />
                  Legal Foundation name
                </label>
                <div className="cg-f-input-wrap">
                  <Building2 size={16} className="cg-f-input-icon" />
                  <input
                    required
                    minLength={2}
                    maxLength={180}
                    className="cg-f-input"
                    disabled={!can("foundation.profile.manage") || busy || Boolean(pending)}
                    value={form.legalName}
                    onChange={(e) => setProfileField("legalName", e.target.value)}
                    placeholder="CareGanga Foundation"
                  />
                </div>
              </div>

              <div className="cg-field-group">
                <label className="cg-field-label field">
                  <Phone size={14} color="#64748B" />
                  Official contact
                </label>
                <div className="cg-f-input-wrap">
                  <Phone size={16} className="cg-f-input-icon" />
                  <input
                    maxLength={180}
                    className="cg-f-input"
                    disabled={!can("foundation.profile.manage") || busy || Boolean(pending)}
                    value={form.officialContact}
                    onChange={(e) => setProfileField("officialContact", e.target.value)}
                    placeholder="Contact number or official email"
                  />
                </div>
              </div>

              <div className="cg-field-group full-width">
                <label className="cg-field-label field">
                  <MapPin size={14} color="#64748B" />
                  Postal address
                </label>
                <div className="cg-f-input-wrap">
                  <MapPin size={16} className="cg-f-input-icon" style={{ top: "0.85rem" }} />
                  <textarea
                    maxLength={700}
                    className="cg-f-textarea"
                    disabled={!can("foundation.profile.manage") || busy || Boolean(pending)}
                    value={form.postalAddress}
                    onChange={(e) => setProfileField("postalAddress", e.target.value)}
                    placeholder="Registered headquarter or official address"
                  />
                </div>
              </div>

              <div className="cg-field-group">
                <label className="cg-field-label field">
                  <FileText size={14} color="#64748B" />
                  Registration reference
                </label>
                <div className="cg-f-input-wrap">
                  <FileText size={16} className="cg-f-input-icon" />
                  <input
                    maxLength={120}
                    className="cg-f-input"
                    disabled={!can("foundation.profile.manage") || busy || Boolean(pending)}
                    value={form.registrationRef}
                    onChange={(e) => setProfileField("registrationRef", e.target.value)}
                    placeholder="Trust / Society / Section 8 reference"
                  />
                </div>
              </div>

              <div className="cg-field-group">
                <label className="cg-field-label field">
                  <ShieldCheck size={14} color="#64748B" />
                  Registration authority
                </label>
                <div className="cg-f-input-wrap">
                  <ShieldCheck size={16} className="cg-f-input-icon" />
                  <input
                    maxLength={180}
                    className="cg-f-input"
                    disabled={!can("foundation.profile.manage") || busy || Boolean(pending)}
                    value={form.registrationAuthority}
                    onChange={(e) => setProfileField("registrationAuthority", e.target.value)}
                    placeholder="Issuing government authority / Registrar"
                  />
                </div>
              </div>

              <div className="cg-field-group">
                <label className="cg-field-label field">
                  <Calendar size={14} color="#64748B" />
                  Registration date
                </label>
                <div className="cg-f-input-wrap">
                  <Calendar size={16} className="cg-f-input-icon" />
                  <input
                    type="date"
                    className="cg-f-input"
                    disabled={!can("foundation.profile.manage") || busy || Boolean(pending)}
                    value={form.registrationDate}
                    onChange={(e) => setProfileField("registrationDate", e.target.value)}
                  />
                </div>
              </div>
              <div className="cg-field-group full-width"><h3>Legal information for official documents</h3><p className="cg-f-card-subtitle">Optional. Enter only confirmed registration details. These values do not create tax-deduction certificates.</p></div>
              <div className="cg-field-group">
                <label className="cg-field-label field"><FileText size={14} color="#64748B"/>Organization type</label>
                <input className="cg-f-input" value={form.organizationType} maxLength={120} placeholder="Section 8 Company / Trust / Society" disabled={!can("foundation.profile.manage") || busy || Boolean(pending)} onChange={e=>setProfileField("organizationType",e.target.value)}/>
              </div>
              <div className="cg-field-group">
                <label className="cg-field-label field"><FileText size={14} color="#64748B"/>Organization PAN</label>
                <input className="cg-f-input" value={form.organizationPan} maxLength={10} placeholder="Enter organization PAN" disabled={!can("foundation.profile.manage") || busy || Boolean(pending)} onChange={e=>setProfileField("organizationPan",e.target.value)}/>
              </div>
              <div className="cg-field-group">
                <label className="cg-field-label field"><FileText size={14} color="#64748B"/>Organization TAN</label>
                <input className="cg-f-input" value={form.organizationTan} maxLength={10} placeholder="Enter organization TAN" disabled={!can("foundation.profile.manage") || busy || Boolean(pending)} onChange={e=>setProfileField("organizationTan",e.target.value)}/>
              </div>
              <div className="cg-field-group">
                <label className="cg-field-label field"><FileText size={14} color="#64748B"/>GSTIN (if applicable)</label>
                <input className="cg-f-input" value={form.organizationGstin} maxLength={15} placeholder="Enter GSTIN" disabled={!can("foundation.profile.manage") || busy || Boolean(pending)} onChange={e=>setProfileField("organizationGstin",e.target.value)}/>
              </div>
              <div className="cg-field-group">
                <label className="cg-field-label field"><FileText size={14} color="#64748B"/>12A / 12AB registration</label>
                <input className="cg-f-input" value={form.registration12ab} maxLength={120} placeholder="Enter registration reference" disabled={!can("foundation.profile.manage") || busy || Boolean(pending)} onChange={e=>setProfileField("registration12ab",e.target.value)}/>
              </div>
              <div className="cg-field-group">
                <label className="cg-field-label field"><FileText size={14} color="#64748B"/>80G registration reference</label>
                <input className="cg-f-input" value={form.registration80g} maxLength={120} placeholder="Enter registration reference" disabled={!can("foundation.profile.manage") || busy || Boolean(pending)} onChange={e=>setProfileField("registration80g",e.target.value)}/>
              </div>
              <div className="cg-field-group">
                <label className="cg-field-label field"><FileText size={14} color="#64748B"/>80G registration status</label>
                <select className="cg-f-input" value={form.taxDeductionStatus} disabled={!can("foundation.profile.manage") || busy || Boolean(pending)} onChange={e=>setProfileField("taxDeductionStatus",e.target.value)}><option value="">Not configured</option><option value="NOT_GRANTED">Not granted</option><option value="GRANTED">Granted (organization declared)</option></select>
              </div>
              <div className="cg-field-group">
                <label className="cg-field-label field"><FileText size={14} color="#64748B"/>Official website</label>
                <input className="cg-f-input" value={form.organizationWebsite} maxLength={180} placeholder="https://www.example.org" disabled={!can("foundation.profile.manage") || busy || Boolean(pending)} onChange={e=>setProfileField("organizationWebsite",e.target.value)}/>
              </div>
            </div>

            <div className="cg-profile-actions">
              <div className="cg-profile-left-meta">
                {profile && (
                  <span>
                    Last verified update: {new Date(profile.updatedAt).toLocaleDateString()}
                  </span>
                )}
                {profile && (
                  <button
                    type="button"
                    className="cg-btn-secondary"
                    onClick={() => void showHistory("PROFILE", "self", "Foundation profile")}
                  >
                    <Clock size={15} />
                    View change history
                  </button>
                )}
              </div>

              {can("foundation.profile.manage") && (
                <button
                  type="submit"
                  className="cg-btn-primary primary"
                  disabled={busy || Boolean(pending)}
                >
                  <ShieldCheck size={16} />
                  Save official profile
                </button>
              )}
            </div>
          </form>
        </section>
      )}

      {tab === "profile" && can("foundation.profile.view") && can("membership.documents.issue") && <DocumentBrandingPanel legalName={form.legalName}/>}
      {/* TAB 2: Geography */}
      {tab === "geography" && can("foundation.geography.view") && (
        <section className="cg-geo-layout role-workspace">
          {/* Left Column: Areas Table */}
          <div className="cg-f-card role-table-wrap">
            <div className="cg-f-card-header role-pane-heading">
              <div>
                <h2 className="cg-f-card-title">
                  <MapPin size={20} color="#2563EB" />
                  State, district and local areas
                </h2>
                <p className="cg-f-card-subtitle">Only real Foundation geography records are listed.</p>
              </div>
            </div>

            {/* Search Input */}
            <div className="cg-filter-search-wrap">
              <Search size={16} className="cg-filter-search-icon" />
              <input
                className="cg-filter-search-input"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search areas by name..."
              />
            </div>

            {/* Table */}
            <div className="cg-table-container">
              <table className="cg-data-table role-table">
                <thead>
                  <tr>
                    <th>Area</th>
                    <th>Level</th>
                    <th>Parent</th>
                    <th>Status</th>
                    <th style={{ textAlign: "right" }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleAreas.map((x) => (
                    <tr key={x.areaRef}>
                      <td style={{ fontWeight: 600 }}>{x.name}</td>
                      <td>
                        <span className={`cg-level-pill ${x.level.toLowerCase()}`}>
                          {x.level.toLowerCase()}
                        </span>
                      </td>
                      <td style={{ color: "#64748B" }}>
                        {areas.find((a) => a.areaRef === x.parentRef)?.name ?? "Foundation"}
                      </td>
                      <td>
                        <span className={`cg-status-badge ${x.status.toLowerCase()}`}>
                          {x.status === "ACTIVE" ? <CheckCircle2 size={12} /> : <XCircle size={12} />}
                          {x.status}
                        </span>
                      </td>
                      <td style={{ textAlign: "right", whiteSpace: "nowrap" }}>
                        {can("foundation.geography.manage") && (
                          <button
                            type="button"
                            className="cg-action-btn-small"
                            onClick={() => editArea(x)}
                          >
                            <Pencil size={12} />
                            Edit
                          </button>
                        )}
                        <button
                          type="button"
                          className="cg-action-btn-small"
                          onClick={() => void showHistory("AREA", x.areaRef, x.name)}
                        >
                          <Clock size={12} />
                          History
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {visibleAreas.length === 0 && (
              <p className="cg-module-empty" role="status">
                No recorded areas match the loaded filter.
              </p>
            )}

            {/* Pagination & Export Buttons */}
            <div className="toolbar" style={{ display: "flex", gap: "0.75rem", marginTop: "1.25rem", flexWrap: "wrap" }}>
              {areaNextOffset !== null && (
                <button
                  type="button"
                  className="cg-btn-secondary"
                  disabled={busy}
                  onClick={() => void loadMoreAreas()}
                >
                  Load more verified areas
                </button>
              )}
              <button
                type="button"
                className="cg-btn-secondary"
                disabled={busy}
                onClick={() => void downloadPage("AREAS")}
              >
                <Download size={15} />
                Download verified areas {exportOffset.AREAS ? "(next page)" : ""}
              </button>
            </div>
          </div>

          {/* Right Column: Add / Edit Area Form */}
          {can("foundation.geography.manage") && (
            <form
              className="cg-f-card form role-pane"
              onSubmit={(e) => {
                e.preventDefault();
                const body = {
                  name: areaName,
                  level: areaLevel,
                  parentRef: areaParent || null,
                  code: areaCode || null,
                  ...(areaRef ? { status: areaStatus, expectedVersion: areaVersion } : {}),
                };
                save(
                  areaRef ? "PATCH" : "POST",
                  areaRef ? "/geography/" + areaRef : "/geography",
                  areaRef ? "AREA_UPDATE" : "AREA_CREATE",
                  body
                );
              }}
            >
              <h2 className="cg-f-card-title" style={{ marginBottom: "1.25rem" }}>
                {areaRef ? <Pencil size={18} color="#2563EB" /> : <Plus size={18} color="#2563EB" />}
                {areaRef ? "Edit area" : "Add real geography"}
              </h2>

              <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
                <div className="cg-field-group">
                  <CustomDropdown
                    label="Level"
                    value={areaLevel}
                    disabled={Boolean(areaRef) || busy || Boolean(pending)}
                    onChange={(val) => {
                      setAreaLevel(val);
                      setAreaParent("");
                    }}
                    options={levels.map((l) => ({
                      value: l,
                      label: l.toLowerCase(),
                    }))}
                  />
                </div>

                <div className="cg-field-group">
                  <label className="cg-field-label field">Area name</label>
                  <input
                    required
                    minLength={2}
                    maxLength={100}
                    className="cg-f-input no-icon"
                    value={areaName}
                    onChange={(e) => setAreaName(e.target.value)}
                    placeholder="Enter area name"
                    disabled={busy || Boolean(pending)}
                  />
                </div>

                {areaLevel !== "STATE" && (
                  <div className="cg-field-group">
                    <CustomDropdown
                      label="Parent location"
                      value={areaParent}
                      disabled={busy || Boolean(pending)}
                      placeholder="Choose existing parent"
                      onChange={(val) => setAreaParent(val)}
                      options={eligibleParents.map((a) => ({
                        value: a.areaRef,
                        label: `${a.name} · ${a.level.toLowerCase()}`,
                      }))}
                    />
                  </div>
                )}

                <div className="cg-field-group">
                  <label className="cg-field-label field">Local code (optional)</label>
                  <input
                    maxLength={24}
                    className="cg-f-input no-icon"
                    value={areaCode}
                    onChange={(e) => setAreaCode(e.target.value)}
                    placeholder="e.g. DL, UP, BKP"
                    disabled={busy || Boolean(pending)}
                  />
                </div>

                {areaRef && (
                  <div className="cg-field-group">
                    <CustomDropdown
                      label="Status"
                      value={areaStatus}
                      disabled={busy || Boolean(pending)}
                      onChange={(val) => setAreaStatus(val)}
                      options={[
                        { value: "ACTIVE", label: "Active" },
                        { value: "INACTIVE", label: "Inactive" },
                      ]}
                    />
                  </div>
                )}

                <div style={{ display: "flex", gap: "0.75rem", marginTop: "0.5rem" }} className="toolbar">
                  <button
                    type="submit"
                    className="cg-btn-primary primary"
                    style={{ flex: 1, justifyContent: "center" }}
                    disabled={busy || Boolean(pending)}
                  >
                    {areaRef ? "Save changes" : "Add area"}
                  </button>
                  {areaRef && (
                    <button
                      type="button"
                      className="cg-btn-secondary"
                      onClick={resetArea}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </div>
            </form>
          )}
        </section>
      )}

      {/* TAB 3: Departments & Committees */}
      {tab === "departments" && can("foundation.departments.view") && (
        <section className="role-workspace" style={{ display: "flex", flexDirection: "column", gap: "1.5rem" }}>
          {!departmentEditorOpen && !focusedDept && <>
          {departmentSummary && (
            <div className="cg-reference-dept-kpis" aria-label="Foundation department overview">
              {[
                { label: "Total Departments", value: departmentSummary.total, Icon: Users, tone: "blue" },
                { label: "Active Departments", value: departmentSummary.active, Icon: CheckCircle2, tone: "green" },
                { label: "Inactive Departments", value: departmentSummary.inactive, Icon: Users, tone: "amber" },
                { label: "Total Committees", value: departmentSummary.committees, Icon: Layers, tone: "purple" },
                { label: "Total Staff Assigned", value: departmentSummary.staffCount ?? departmentSummary.assignedOfficeholders ?? 0, Icon: Users, tone: "teal" },
                { label: "Total Volunteers", value: departmentSummary.volunteerCount ?? 0, Icon: UserCheck, tone: "pink" },
              ].map(({ label, value, Icon, tone }) => (
                <div key={label} className="cg-reference-dept-card cg-reference-dept-metric">
                  <span className={`cg-dept-kpi-icon ${tone}`}><Icon size={20} /></span>
                  <div><span className="cg-dept-kpi-label">{label}</span><strong className="cg-dept-kpi-value">{value ?? "—"}</strong></div>
                </div>
              ))}
            </div>
          )}
          <div className="cg-reference-dept-grid">
            <div className="cg-reference-dept-main">
              <section className="cg-reference-dept-card">
                <div className="cg-reference-dept-heading"><h2><Search size={16} /> Advanced Search &amp; Filters</h2>
                  <button type="button" className="cg-btn-secondary" aria-expanded={departmentFiltersOpen} onClick={() => setDepartmentFiltersOpen(!departmentFiltersOpen)}>{departmentFiltersOpen ? "Hide Filters" : "Show Filters"}</button>
                </div>
                {departmentFiltersOpen && <>
                  <div className="cg-reference-dept-filters">
                    <label>Search Keyword<input value={departmentSearch} maxLength={80} onChange={e => setDepartmentSearch(e.target.value)} placeholder="Department / Committee Name" /></label>
                    <label>Department Type<select value={departmentKindFilter} onChange={e => setDepartmentKindFilter(e.target.value)}><option value="ALL">All Types</option><option value="DEPARTMENT">Department</option><option value="COMMITTEE">Committee</option></select></label>
                    <label>Parent Department<select value={departmentParentFilter} onChange={e => setDepartmentParentFilter(e.target.value)}><option value="ALL">All Departments</option><option value="">Organization root</option>{departmentOptions.map(d => <option key={d.departmentRef} value={d.departmentRef}>{d.name}</option>)}</select></label>
                    <label>Status<select value={departmentStatusFilter} onChange={e => setDepartmentStatusFilter(e.target.value)}><option value="ALL">All Status</option><option value="ACTIVE">Active</option><option value="INACTIVE">Inactive</option></select></label>
                    <label>Managed By<select value={departmentHeadFilter} onChange={e => setDepartmentHeadFilter(e.target.value)}><option value="ALL">All Managers</option><option value="">Unassigned</option>{Array.from(new Map(departmentOptions.filter(d => d.headAccountRef && d.headDisplayName).map(d => [d.headAccountRef!, d.headDisplayName!])).entries()).map(([ref, name]) => <option key={ref} value={ref}>{name}</option>)}</select></label>
                    <label>State<select value={departmentStateFilter} onChange={e=>{setDepartmentStateFilter(e.target.value);setDepartmentDistrictFilter("ALL");}}><option value="ALL">All States</option>{areas.filter(a=>a.level==="STATE").map(a=><option key={a.areaRef} value={a.areaRef}>{a.name}</option>)}</select></label>
                    <label>District<select value={departmentDistrictFilter} disabled={departmentStateFilter==="ALL"} onChange={e=>setDepartmentDistrictFilter(e.target.value)}><option value="ALL">{departmentStateFilter==="ALL"?"Select a state first":"All Districts"}</option>{areas.filter(a=>a.level==="DISTRICT"&&a.parentRef===departmentStateFilter).map(a=><option key={a.areaRef} value={a.areaRef}>{a.name}</option>)}</select></label>
                    <label>Branch / Location<select value={departmentBranchFilter} onChange={e=>setDepartmentBranchFilter(e.target.value)}><option value="ALL">All Branches</option>{branchOptions.map(b=><option key={b.branchRef} value={b.branchRef}>{b.name} ({b.branchCode})</option>)}</select></label>
                    <label>Opening Date From<input type="date" value={departmentOpeningFrom} max={departmentOpeningTo || undefined} onChange={e => setDepartmentOpeningFrom(e.target.value)} /></label>
                    <label>Opening Date To<input type="date" value={departmentOpeningTo} min={departmentOpeningFrom || undefined} onChange={e => setDepartmentOpeningTo(e.target.value)} /></label>
                  </div>
                  <div className="cg-reference-dept-heading"><small>Search matches all Foundation records. Parent and manager options show known directory entries.</small>
                    <div className="cg-reference-dept-actions"><button type="button" disabled={busy||loading} className="cg-btn-secondary" onClick={resetDepartmentFilters}>Reset</button><button type="button" disabled={busy||loading||Boolean(departmentOpeningFrom&&departmentOpeningTo&&departmentOpeningFrom>departmentOpeningTo)} className="cg-btn-primary" onClick={()=>applyDepartmentFilters()}>Apply Filters</button></div>
                  </div>
                </>}
              </section>
              <section className="cg-reference-dept-card">
                <div className="cg-reference-dept-heading">
                  <div className="cg-reference-dept-tabs" aria-label="Department status">
                    {[
                      { label: `All Departments (${departmentSummary?.total ?? visibleDepartments.length})`, kind: "ALL", status: "ALL" },
                      { label: `Active (${departmentSummary?.active ?? 0})`, kind: "ALL", status: "ACTIVE" },
                      { label: `Inactive (${departmentSummary?.inactive ?? 0})`, kind: "ALL", status: "INACTIVE" },
                      { label: `Committees (${departmentSummary?.committees ?? 0})`, kind: "COMMITTEE", status: "ALL" }
                    ].map(item => <button type="button" key={item.label} aria-pressed={departmentKindFilter === item.kind && departmentStatusFilter === item.status} disabled={busy||loading} onClick={() => { setDepartmentKindFilter(item.kind); setDepartmentStatusFilter(item.status); applyDepartmentFilters(item.kind,item.status); }}>{item.label}</button>)}
                  </div>
                  <div className="cg-reference-dept-actions">
                    <button type="button" className="cg-btn-secondary" disabled={busy} onClick={() => void downloadPage("DEPARTMENTS")}><Download size={14} /> Export {exportOffset.DEPARTMENTS ? "(next page)" : ""}</button>
                    {can("foundation.departments.manage") && <button type="button" className="cg-btn-primary" disabled={busy||loading||Boolean(pending)} onClick={() => { if(departmentRoute==="list"){router.push("/admin/departments/new");return;}resetDepartment(); setFocusedDept(null); setDepartmentEditorOpen(true); }}><Plus size={15} /> Add New Department</button>}
                  </div>
                </div>
                <div className="cg-table-container">
                  <table className="cg-data-table role-table cg-reference-dept-table">
                    <thead><tr><th>Department Code</th><th>Department / Committee Name</th><th>Type</th><th>Parent Department</th><th>Head / Manager</th><th>Status</th><th>Staff</th><th>Volunteers</th><th>Est. Opening Date</th><th>Actions</th></tr></thead>
                    <tbody>{pagedDepartments.map(x => {
                      const headInitial = (x.headDisplayName ?? "U").trim().charAt(0).toUpperCase();
                      return <tr key={x.departmentRef}>
                      <td><button type="button" className="cg-dept-code-link" disabled={busy||loading||Boolean(pending)} onClick={()=>openDepartment(x.departmentRef)}>{x.departmentCode??"—"}</button></td>
                      <td><strong>{x.name}</strong>{x.description&&<small>{x.description}</small>}</td>
                      <td><span className={`cg-level-pill ${x.kind === "COMMITTEE" ? "state" : "district"}`}>{x.kind === "COMMITTEE" ? "Committee" : "Department"}</span></td>
                      <td>{x.parentName ?? (x.parentRef ? departments.find(d => d.departmentRef === x.parentRef)?.name ?? "Parent assigned" : "—")}</td>
                      <td>{x.headDisplayName ? <span style={{display:"inline-flex",alignItems:"center",gap:"6px"}}><span className="cg-dept-avatar" aria-hidden="true">{headInitial}</span>{x.headDisplayName}</span> : (x.headAccountRef ? "Previously assigned account" : "Unassigned")}</td>
                      <td><span className={`cg-status-badge ${x.active ? "active" : "inactive"}`}>{x.active ? "Active" : "Inactive"}</span></td>
                      <td>{x.staffCount ?? x.assignedOfficeholders ?? 0}</td>
                      <td>{x.volunteerCount ?? 0}</td>
                      <td>{formatDisplayDate(x.openingDate)}</td>
                      <td><div className="cg-reference-dept-actions">
                        <button type="button" className="cg-action-btn-small primary" aria-label={"View " + x.name} title="View details" disabled={busy||loading||Boolean(pending)} onClick={() => openDepartment(x.departmentRef)}><Eye size={13} /></button>
                        {can("foundation.departments.manage") && <button type="button" className="cg-action-btn-small" aria-label={"Edit " + x.name} title="Edit department" disabled={busy||loading||Boolean(pending)} onClick={() => editDepartment(x)}><Pencil size={13} /></button>}
                        <div className="cg-dept-more-wrap">
                          <button type="button" className="cg-action-btn-small" aria-label={"More actions for " + x.name} aria-expanded={openMoreRef === x.departmentRef} onClick={() => setOpenMoreRef(openMoreRef === x.departmentRef ? null : x.departmentRef)}><MoreVertical size={13} /></button>
                          {openMoreRef === x.departmentRef && <div className="cg-dept-more-menu" role="menu">
                            <button type="button" role="menuitem" onClick={() => openDepartment(x.departmentRef)}>View Details &amp; QR</button>
                            {can("foundation.departments.manage") && <button type="button" role="menuitem" onClick={() => editDepartment(x)}>Edit Department</button>}
                            {can("foundation.departments.manage") && <button type="button" role="menuitem" onClick={() => toggleDepartmentActive(x)}>{x.active ? "Deactivate" : "Activate"}</button>}
                            <button type="button" role="menuitem" onClick={() => { setOpenMoreRef(null); void showHistory("DEPARTMENT", x.departmentRef, x.name); }}>Activity Log</button>
                          </div>}
                        </div>
                      </div></td>
                    </tr>;})}</tbody>
                  </table>
                </div>
                {visibleDepartments.length === 0 && <p className="cg-module-empty" role="status">No departments match the applied filters.</p>}
                <div className="cg-reference-dept-heading cg-reference-dept-pagination">
                  <small>Showing {visibleDepartments.length ? currentDepartmentPage * departmentPageSize + 1 : 0} to {Math.min((currentDepartmentPage + 1) * departmentPageSize, visibleDepartments.length)} of {visibleDepartments.length} entries</small>
                  <div className="cg-reference-dept-actions">
                    <button type="button" className="cg-btn-secondary" disabled={currentDepartmentPage === 0} onClick={() => setDepartmentPage(currentDepartmentPage - 1)}>Previous</button>
                    <span>{currentDepartmentPage + 1} / {departmentPageCount}</span>
                    <button type="button" className="cg-btn-secondary" disabled={currentDepartmentPage + 1 >= departmentPageCount} onClick={() => setDepartmentPage(currentDepartmentPage + 1)}>Next</button>
                    <select aria-label="Departments per page" value={departmentPageSize} onChange={e => setDepartmentPageSize(Number(e.target.value))}>{[10, 25, 50].map(n => <option key={n} value={n}>{n} / page</option>)}</select>
                    {departmentNextOffset !== null && <button type="button" className="cg-btn-secondary" disabled={busy} onClick={() => void loadMoreDepartments()}>Load more</button>}
                  </div>
                </div>
              </section>
            </div>
            {departmentSummary && <aside className="cg-reference-dept-main" aria-label="Department insights">
              <section className="cg-reference-dept-card"><h2>Department Overview</h2>
                <div className="cg-reference-dept-overview"><div className="cg-reference-dept-ring" style={{ background: departmentSummary.total ? `conic-gradient(#16a34a 0 ${100 * departmentSummary.active / departmentSummary.total}%, #f59e0b 0)` : "#e2e8f0" }}><div><strong>{departmentSummary.total}</strong><small>Total</small></div></div><div><p style={{display:"flex",alignItems:"center",gap:"6px",margin:"0 0 4px"}}><span style={{width:8,height:8,borderRadius:"50%",background:"#16a34a",display:"inline-block"}}/> Active Departments: <strong>{departmentSummary.active}</strong></p>{departmentSummary.inactive > 0 && <p style={{display:"flex",alignItems:"center",gap:"6px",margin:0}}><span style={{width:8,height:8,borderRadius:"50%",background:"#f59e0b",display:"inline-block"}}/> Inactive: <strong>{departmentSummary.inactive}</strong></p>}</div></div>
              </section>
              <section className="cg-reference-dept-card"><h2>Department Types</h2><div className="cg-reference-dept-types"><div><strong>{departmentSummary.total - departmentSummary.committees}</strong><small>Departments · Regular Departments</small></div><div><strong>{departmentSummary.committees}</strong><small>Committees · Special Committees</small></div></div></section>
              <section className="cg-reference-dept-card"><h2>Top Departments (by Staff)</h2>
                {(() => {
                  const ranked = departmentSummary.topDepartments??[];
                  const maxStaff = Math.max(1, ...ranked.map(d => d.staffCount));
                  return ranked.length ? ranked.map((d, idx) => {
                    const sc = d.staffCount;
                    return <div className="cg-reference-dept-ranking" key={d.departmentRef} style={{flexDirection:"column",alignItems:"stretch"}}>
                      <div style={{display:"flex",justifyContent:"space-between",gap:8}}><span><strong style={{marginRight:6,color:"#64748b"}}>{idx+1}</strong>{d.name}</span><strong>{sc} Staff</strong></div>
                      <div className="cg-dept-bar-track"><div className="cg-dept-bar-fill" style={{width:`${Math.round((100*sc)/maxStaff)}%`}}/></div>
                    </div>;
                  }) : <p>No department staffing records yet.</p>;
                })()}
              </section>
              <section className="cg-reference-dept-card"><h2>Recent Activities</h2>
                {recentActivities.length === 0 ? <p>No recent department activities recorded.</p> : recentActivities.map((act, idx) => <div className="cg-reference-dept-ranking" key={act.recordedAt + "-" + idx}><span>Department &ldquo;{act.departmentName}&rdquo; {act.action.replace("DEPARTMENT_", "").replaceAll("_", " ").toLowerCase()}</span><small>{new Date(act.recordedAt).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" })}</small></div>)}
              </section>
            </aside>}
          </div>

          </>}
          {/* Full-page department information editor; original protected command contract retained. */}
          {!departmentEditorOpen&&!focusedDept&&<details className="cg-reference-dept-card cg-dept-approval-disclosure" open={undefined}><summary>Drafts &amp; Approval Workflow</summary><DepartmentDrafts key={detailRevision} blocked={busy||Boolean(pending)} canManage={can("foundation.departments.manage")} canViewDocuments={can("documents.files.view")} canManageDocuments={can("documents.files.manage")} onEdit={resumeDepartmentDraft} onSave={(path,action,body)=>save("POST",path,action,body)}/></details>}
          {can("foundation.departments.manage") && departmentEditorOpen && (
            <section className="cg-reference-dept-editor" aria-labelledby="foundation-department-editor-title">
              <form
                className="cg-dialog-inner form cg-dept-reference-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  const projectPayload = !deptRef ? draftProjects.map(p => ({
                    projectRef: p.projectRef,
                    allocatedBudgetMinor: p.allocatedBudgetRupees.trim() ? rupeesToMinor(p.allocatedBudgetRupees) : null
                  })) : undefined;
                  if (projectPayload && projectPayload.some(p => p.allocatedBudgetMinor === undefined as unknown as null)) {
                    setError("Enter valid non-negative rupee amounts for staged project budgets.");
                    return;
                  }
                  const body = {
                    name: deptName,
                    kind: deptKind,
                    description: deptDescription,
                    openingDate: deptOpening || null,
                    geographyRef: deptArea || null,
                    parentRef: deptParent || null,
                    headAccountRef: deptHead || null,
                    ...(deptRef
                      ? { expectedVersion: deptVersion, active: deptActive }
                      : {
                          ...(draftRef ? { expectedVersion: deptVersion } : {}),
                          branchRefs: draftBranchRefs,
                          teamMembers: draftTeamMembers.map(m => ({ accountRef: m.accountRef, officeRole: m.officeRole })),
                          projectAllocations: projectPayload,
                          stageReviewers: draftStageReviewers.map(r => r || null),
                        }),
                  };
                  save(
                    deptRef||draftRef ? "PATCH" : "POST",
                    deptRef ? "/departments/" + deptRef : draftRef?"/department-drafts/"+draftRef:"/department-drafts",
                    deptRef ? "DEPARTMENT_UPDATE" : "DEPARTMENT_DRAFT_SAVE",
                    body
                  );
                }}
              >
                <div className="cg-reference-dept-editor-banner">
                  <div><h2 id="foundation-department-editor-title">
                    {deptRef ? "Edit Department / Committee" : "Add New Department"}
                  </h2><p>{deptRef ? "Maintain department information, reporting hierarchy and department head." : "A department code is assigned automatically upon approval. Save as draft to attach compliance documents and submit."}</p></div>
                  <button
                    type="button"
                    className="cg-modal-close-btn"
                    onClick={resetDepartment}
                    disabled={busy || Boolean(pending)}
                    aria-label="Return to department directory"
                  >
                    <X size={18} />
                  </button>
                </div>

                <div className="cg-reference-dept-editor-fields cg-reference-dept-card">
                  <h2><FileText size={16}/> Department Information</h2>
                  <div className="cg-field-group" style={{gridColumn:"1/-1"}}>
                    <label className="cg-field-label field" htmlFor="dept-reference-name">Department / Committee Name *</label>
                    <input
                      id="dept-reference-name"
                      required
                      minLength={2}
                      maxLength={100}
                      className="cg-f-input no-icon"
                      value={deptName}
                      onChange={(e) => setDeptName(e.target.value)}
                      placeholder="e.g. Finance Department"
                      disabled={busy || Boolean(pending)}
                    />
                  </div>

                  <div className="cg-field-group" style={{gridColumn:"1/-1"}}>
                    <label className="cg-field-label field" htmlFor="dept-reference-description">Description</label>
                    <textarea
                      id="dept-reference-description"
                      value={deptDescription}
                      maxLength={800}
                      className="cg-f-textarea no-icon"
                      onChange={(e) => setDeptDescription(e.target.value)}
                      placeholder="What this department is responsible for"
                      disabled={busy || Boolean(pending)}
                    />
                  </div>

                  <div className="cg-field-group">
                    <CustomDropdown
                      label="Type"
                      value={deptKind}
                      disabled={busy || Boolean(pending)}
                      onChange={(val) => setDeptKind(val)}
                      options={[
                        { value: "DEPARTMENT", label: "Department" },
                        { value: "COMMITTEE", label: "Committee" },
                      ]}
                    />
                  </div>

                  <div className="cg-field-group">
                    <label className="cg-field-label field" htmlFor="dept-reference-opening">Opening Date</label>
                    <input
                      id="dept-reference-opening"
                      type="date"
                      className="cg-f-input no-icon"
                      value={deptOpening}
                      onChange={(e) => setDeptOpening(e.target.value)}
                      disabled={busy || Boolean(pending)}
                    />
                  </div>

                  <div className="cg-field-group">
                    <CustomDropdown
                      label="Parent Department"
                      value={deptParent}
                      disabled={busy || Boolean(pending)}
                      placeholder="None (top-level)"
                      onChange={(val) => setDeptParent(val)}
                      options={[
                        { value: "", label: "None (top-level)" },
                        ...(deptParent&&!departmentOptions.some(x=>x.departmentRef===deptParent)?[{value:deptParent,label:selectedDept?.parentName??"Previously assigned parent"}]:[]),
                        ...departmentOptions
                          .filter((x) => x.active && x.departmentRef !== deptRef)
                          .map((x) => ({
                            value: x.departmentRef,
                            label: x.name,
                          })),
                      ]}
                    />
                  </div>

                  {can("foundation.departments.assign") && (
                    <div className="cg-field-group">
                      <CustomDropdown
                        label="Head / Manager"
                        value={deptHead}
                        disabled={busy || Boolean(pending)}
                        placeholder="Unassigned"
                        onChange={(val) => setDeptHead(val)}
                        options={[
                          { value: "", label: "Unassigned" },
                          ...(deptHead && !officeholders.some((x) => x.value === deptHead)
                            ? [
                                {
                                  value: deptHead,
                                  label:
                                    departments.find((x) => x.departmentRef === deptRef)?.headDisplayName ??
                                    "Previously assigned account",
                                },
                              ]
                            : []),
                          ...officeholders.map((x) => ({
                            value: x.value,
                            label: x.label,
                          })),
                        ]}
                      />
                    </div>
                  )}

                  {can("foundation.departments.assign") && (
                    <div className="cg-field-group">
                      <label className="cg-field-label field">Find eligible staff by name</label>
                      <div style={{ display: "flex", gap: "0.5rem" }}>
                        <input
                          value={officeholderSearch}
                          maxLength={80}
                          className="cg-f-input no-icon"
                          onChange={(e) => setOfficeholderSearch(e.target.value)}
                          placeholder="Type staff member name"
                          disabled={busy || Boolean(pending)}
                        />
                        <button
                          type="button"
                          className="cg-btn-secondary"
                          disabled={busy || Boolean(pending)}
                          onClick={() => void findEligibleOfficeholders()}
                        >
                          <Search size={14} />
                          Search
                        </button>
                      </div>
                    </div>
                  )}

                  {can("foundation.geography.view") && (
                    <div className="cg-field-group">
                      <CustomDropdown
                        label="Foundation Area (optional)"
                        value={deptArea}
                        disabled={busy || Boolean(pending)}
                        placeholder="No specific area"
                        onChange={(val) => setDeptArea(val)}
                        options={[
                          { value: "", label: "No specific area" },
                          ...areas
                            .filter((x) => x.status === "ACTIVE")
                            .map((x) => ({
                              value: x.areaRef,
                              label: `${x.name} · ${x.level.toLowerCase()}`,
                            })),
                        ]}
                      />
                    </div>
                  )}

                  <div className="cg-field-group">
                    <label className="cg-field-label field">Department Code</label>
                    <input className="cg-f-input no-icon" readOnly value={deptRef?(selectedDept?.departmentCode??departments.find(d=>d.departmentRef===deptRef)?.departmentCode??"Unavailable"):"Assigned automatically on approval"} />
                  </div>

                  {deptRef && (
                    <div className="cg-field-group">
                      <CustomDropdown
                        label="Status"
                        value={deptActive ? "ACTIVE" : "INACTIVE"}
                        disabled={busy || Boolean(pending)}
                        onChange={(val) => setDeptActive(val === "ACTIVE")}
                        options={[
                          { value: "ACTIVE", label: "Active" },
                          { value: "INACTIVE", label: "Inactive" },
                        ]}
                      />
                    </div>
                  )}

                  {!deptRef && can("foundation.branches.manage") && (
                    <div className="cg-field-group" style={{gridColumn:"1/-1"}}>
                      <label className="cg-field-label field">Branch / Location (link on creation)</label>
                      {creationOptions.eligibleBranches.length === 0 ? <small>No active branches available to link.</small> : (
                        <div style={{display:"flex",flexWrap:"wrap",gap:8}}>
                          {creationOptions.eligibleBranches.map(b => {
                            const checked = draftBranchRefs.includes(b.value);
                            return <label key={b.value} style={{display:"inline-flex",alignItems:"center",gap:6,padding:"6px 10px",border:"1px solid #cbd5e1",borderRadius:8,background:checked?"#eef2ff":"#f8fafc",fontSize:12,cursor:"pointer"}}>
                              <input type="checkbox" checked={checked} disabled={busy||Boolean(pending)} onChange={e => setDraftBranchRefs(prev => e.target.checked ? [...prev, b.value] : prev.filter(v => v !== b.value))} />
                              <span>{b.label} ({b.code})</span>
                            </label>;
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                <div className="cg-dept-editor-middle">
                {!deptRef && can("foundation.departments.assign") && (
                  <div className="cg-reference-dept-card">
                    <h2><Users size={16}/> Team &amp; Responsibility Assignment (Creation Staging)</h2>
                    <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8,alignItems:"end"}}>
                      <CustomDropdown
                        label="Staff member"
                        value={draftTeamAccount}
                        placeholder="Choose staff account"
                        onChange={val => setDraftTeamAccount(val)}
                        options={officeholders.map(o => ({ value: o.value, label: o.label }))}
                      />
                      <div className="cg-field-group">
                        <label className="cg-field-label field">Role / Responsibility</label>
                        <input className="cg-f-input no-icon" maxLength={80} value={draftTeamRole} onChange={e => setDraftTeamRole(e.target.value)} placeholder="e.g. Coordinator, Secretary" />
                      </div>
                      <button type="button" className="cg-btn-secondary" disabled={busy||!draftTeamAccount||draftTeamRole.trim().length<2} onClick={() => {
                        const acc = officeholders.find(o => o.value === draftTeamAccount);
                        const role = draftTeamRole.trim();
                        if (!acc || role.length < 2) return;
                        if (draftTeamMembers.some(m => m.accountRef === acc.value && m.officeRole.toLowerCase() === role.toLowerCase())) {
                          setError("This staff member already has that role staged.");
                          return;
                        }
                        setDraftTeamMembers(prev => [...prev, { accountRef: acc.value, displayName: acc.label, officeRole: role }]);
                        setDraftTeamAccount(""); setDraftTeamRole("");
                      }}><Plus size={14}/> Add Member</button>
                    </div>
                    {draftTeamMembers.length > 0 && <div className="cg-dept-staged-list">
                      {draftTeamMembers.map((m, idx) => <div key={m.accountRef + "-" + idx} className="cg-dept-staged-row">
                        <span><strong>{m.displayName}</strong> — {m.officeRole}</span>
                        <button type="button" className="cg-action-btn-small" onClick={() => setDraftTeamMembers(prev => prev.filter((_, i) => i !== idx))} aria-label={"Remove " + m.displayName}><Trash2 size={12}/> Remove</button>
                      </div>)}
                    </div>}
                  </div>
                )}

                {!deptRef && can("projects.view") && can("projects.manage") && (
                  <div className="cg-reference-dept-card">
                    <h2><Layers size={16}/> Project Mapping &amp; Budget Allocation (Before Approval)</h2>
                    {creationOptions.eligibleProjects.length === 0 ? <p><small>No unmapped active/planned projects are currently available in your scope.</small></p> : (
                      <div style={{display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:8,alignItems:"end"}}>
                        <CustomDropdown
                          label="Eligible project"
                          value={draftProjectPick}
                          placeholder="Choose unmapped project"
                          onChange={val => {
                            setDraftProjectPick(val);
                            const found = creationOptions.eligibleProjects.find(p => p.value === val);
                            if (found) setDraftProjectBudget(minorToRupees(found.plannedBudgetMinor));
                          }}
                          options={creationOptions.eligibleProjects.filter(p => !draftProjects.some(dp => dp.projectRef === p.value)).map(p => ({ value: p.value, label: `${p.label} (${p.code})` }))}
                        />
                        <div className="cg-field-group">
                          <label className="cg-field-label field">Proposed Budget (INR)</label>
                          <input className="cg-f-input no-icon" value={draftProjectBudget} onChange={e => setDraftProjectBudget(e.target.value)} placeholder="e.g. 50000" />
                        </div>
                        <button type="button" className="cg-btn-secondary" disabled={busy||!draftProjectPick} onClick={() => {
                          const found = creationOptions.eligibleProjects.find(p => p.value === draftProjectPick);
                          if (!found) return;
                          if (draftProjectBudget.trim() && rupeesToMinor(draftProjectBudget) === undefined as unknown as null) {
                            setError("Enter a valid non-negative rupee amount.");
                            return;
                          }
                          setDraftProjects(prev => [...prev, { projectRef: found.value, title: found.label, code: found.code, allocatedBudgetRupees: draftProjectBudget.trim() }]);
                          setDraftProjectPick(""); setDraftProjectBudget("");
                        }}><Plus size={14}/> Stage Project</button>
                      </div>
                    )}
                    {draftProjects.length > 0 && <div className="cg-dept-staged-list">
                      {draftProjects.map((p, idx) => <div key={p.projectRef} className="cg-dept-staged-row">
                        <span><strong>{p.title}</strong> ({p.code}) — {p.allocatedBudgetRupees ? "₹" + p.allocatedBudgetRupees : "Existing budget retained"}</span>
                        <button type="button" className="cg-action-btn-small" onClick={() => setDraftProjects(prev => prev.filter((_, i) => i !== idx))}><Trash2 size={12}/> Remove</button>
                      </div>)}
                    </div>}
                  </div>
                )}

                {!deptRef && can("documents.files.view") && (
                  <div className="cg-reference-dept-card">
                    <h2><FileText size={16}/> Compliance Documents (Up to 15 MB · PDF, Images, Word, Excel, CSV, TXT)</h2>
                    {draftRef ? (
                      <ProjectCoverPanel
                        key={"creation-draft-docs-" + draftRef + "-" + deptVersion}
                        sourceKind="departmentDraft"
                        projectRef={draftRef}
                        version={deptVersion}
                        canUpload={can("documents.files.manage") && !busy && !pending}
                      />
                    ) : (
                      <p role="status"><small>Click <strong>Save as Draft</strong> first to generate the draft record, then attach and scanner-verify compliance documents directly here before submitting.</small></p>
                    )}
                  </div>
                )}

                </div>
                <div className="cg-dept-editor-right">
                {!deptRef && (
                  <div className="cg-reference-dept-card">
                    <h2><ShieldCheck size={16}/> Approval Stage Reviewer Assignment (Optional)</h2>
                    <div className="cg-dept-stage-grid">
                      {["Program Head (Stage 1)", "Finance Head (Stage 2)", "COO / Director (Stage 3)"].map((label, i) => (
                        <div className="cg-field-group" key={label}>
                          <label className="cg-field-label field">{label}</label>
                          <select className="cg-f-input no-icon" value={draftStageReviewers[i]} disabled={busy||Boolean(pending)} onChange={e => {
                            const val = e.target.value;
                            setDraftStageReviewers(prev => {
                              const next: [string, string, string] = [...prev] as [string, string, string];
                              next[i] = val;
                              return next;
                            });
                          }}>
                            <option value="">Any eligible role holder</option>
                            {(creationOptions.stageReviewerOptions[i] ?? []).map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
                          </select>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="cg-reference-dept-card">
                  <h2>Next Action</h2>
                  <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap", justifyContent: "flex-end" }} className="toolbar">
                    <button
                      type="button"
                      className="cg-btn-secondary"
                      onClick={resetDepartment}
                      disabled={busy || Boolean(pending)}
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="cg-btn-primary primary"
                      disabled={busy || Boolean(pending)}
                    >
                      {deptRef ? "Save Department" : draftRef ? "Update Draft" : "Save as Draft"}
                    </button>
                    {!deptRef && draftRef && (
                      <button
                        type="button"
                        className="cg-btn-primary"
                        style={{background:"#16a34a"}}
                        disabled={busy || Boolean(pending)}
                        onClick={() => save("POST", "/department-approvals/drafts/" + draftRef + "/submit", "DEPARTMENT_DRAFT_SUBMIT", { expectedVersion: deptVersion })}
                      >
                        <Send size={15} /> Submit for Approval
                      </button>
                    )}
                  </div>
                </div>
                </div>
              </form>
            </section>
          )}

          {!departmentEditorOpen&&focusedDept&&!selectedDept&&<section className="cg-reference-dept-card"><h2>{detailFailed?"Department information unavailable":"Checking department information…"}</h2><button className="cg-btn-secondary" type="button" disabled={busy||Boolean(pending)} onClick={backToDepartmentDirectory}>Back to departments</button>{detailFailed&&<button className="cg-btn-secondary" type="button" onClick={()=>setDetailRevision(x=>x+1)}>Retry</button>}</section>}
          {/* Full-page department overview and interactive detail tabs */}
          {!departmentEditorOpen && focusedDept && selectedDept && (
            <>
            <section id="cg-department-qr" className="cg-reference-dept-card cg-reference-dept-detail-banner">
              <div className="cg-reference-dept-heading"><button type="button" className="cg-btn-secondary" disabled={busy||Boolean(pending)} onClick={backToDepartmentDirectory}>Back to departments</button><div className="cg-reference-dept-actions">{can("foundation.departments.manage")&&<button type="button" className="cg-btn-secondary" disabled={busy||Boolean(pending)} onClick={()=>toggleDepartmentActive(selectedDept)}><Power size={14}/> {selectedDept.active?"Deactivate":"Activate"}</button>}{can("foundation.departments.manage")&&<button type="button" className="cg-btn-primary" disabled={busy||Boolean(pending)} onClick={()=>editDepartment(selectedDept)}><Pencil size={14}/> Edit Department</button>}<button type="button" className="cg-btn-secondary" onClick={()=>void showHistory("DEPARTMENT",selectedDept.departmentRef,selectedDept.name)}><Clock size={14}/> Activity Log</button></div></div>
              <div className="cg-reference-dept-profile"><span className="cg-dept-kpi-icon blue"><Building2 size={24}/></span><div><small>{selectedDept.departmentCode??"Code unavailable"}</small><h2>{selectedDept.name}</h2><p>{selectedDept.description||"No description recorded."}</p><span className={`cg-status-badge ${selectedDept.active?"active":"inactive"}`}>{selectedDept.active?"Active":"Inactive"}</span></div><DepartmentQr matrix={departmentQr} code={selectedDept.departmentCode}/></div>
            </section>
            <nav className="cg-reference-dept-section-nav" role="tablist" aria-label="Department sections">
              <button type="button" role="tab" aria-selected={detailTab==="overview"} onClick={()=>setDetailTab("overview")}>Overview</button>
              <button type="button" role="tab" aria-selected={detailTab==="team"} onClick={()=>setDetailTab("team")}>Team &amp; Roles</button>
              {can("projects.view")&&<button type="button" role="tab" aria-selected={detailTab==="projects"} onClick={()=>setDetailTab("projects")}>Projects &amp; Budget</button>}
              <button type="button" role="tab" aria-selected={detailTab==="branches"} onClick={()=>setDetailTab("branches")}>Branches &amp; Units</button>
              {can("documents.files.view")&&<button type="button" role="tab" aria-selected={detailTab==="documents"} onClick={()=>setDetailTab("documents")}>Documents</button>}
              <button type="button" role="tab" aria-selected={detailTab==="approvals"} onClick={()=>setDetailTab("approvals")}>Approval History</button>
              <button type="button" role="tab" aria-selected={detailTab==="comments"} onClick={()=>setDetailTab("comments")}>Comments</button>
            </nav>
            {detailTab==="overview" && <>
              <section className="cg-reference-dept-card"><h2>Quick Actions</h2><div className="cg-reference-dept-actions"><a className="cg-btn-secondary" href="#cg-department-qr">View QR</a>{can("foundation.departments.assign")&&<button type="button" className="cg-btn-secondary" onClick={()=>setDetailTab("team")}>Assign officeholder</button>}{can("documents.files.view")&&<button type="button" className="cg-btn-secondary" onClick={()=>setDetailTab("documents")}>Documents</button>}{can("projects.view")&&<button type="button" className="cg-btn-secondary" onClick={()=>setDetailTab("projects")}>Projects &amp; Budget</button>}<button type="button" className="cg-btn-secondary" onClick={()=>setDetailTab("comments")}>Comments</button><button type="button" className="cg-btn-secondary" onClick={()=>void showHistory("DEPARTMENT",selectedDept.departmentRef,selectedDept.name)}>Activity Log</button></div></section>
              <div id="cg-dept-overview" className="cg-reference-dept-detail-grid">
                <section className="cg-reference-dept-card"><h2><FileText size={16}/> Department Information</h2><dl>
                  <dt>Department code</dt><dd>{selectedDept.departmentCode??"Unavailable"}</dd><dt>Department name</dt><dd>{selectedDept.name}</dd><dt>Entity type</dt><dd>{selectedDept.kind==="COMMITTEE"?"Committee":"Department"}</dd><dt>Parent department</dt><dd>{selectedDept.parentName??(selectedDept.parentRef?"Parent assigned":"Organization root")}</dd><dt>Opening date</dt><dd>{formatDisplayDate(selectedDept.openingDate)}</dd><dt>Foundation area</dt><dd>{selectedDept.geographyName??(selectedDept.geographyRef?(areas.find(a=>a.areaRef===selectedDept.geographyRef)?.name??"Area assigned"):"No specific area")}</dd><dt>Status</dt><dd>{selectedDept.active?"Active":"Inactive"}</dd>
                </dl></section>
                <section className="cg-reference-dept-card"><h2><UserCheck size={16}/> Department Head</h2><p>{selectedDept.headDisplayName??(selectedDept.headAccountRef?"Previously assigned account":"Unassigned")}</p>{can("foundation.departments.manage")&&can("foundation.departments.assign")&&<button className="cg-btn-secondary" type="button" disabled={busy||Boolean(pending)} onClick={()=>editDepartment(selectedDept)}>Assign / change head</button>}</section>
                <section className="cg-reference-dept-card"><h2><Users size={16}/> Workforce &amp; Activity</h2><dl>
                  <dt>Total Staff</dt><dd><strong>{selectedDept.staffCount ?? selectedDept.assignedOfficeholders ?? 0}</strong></dd>
                  <dt>Volunteers</dt><dd><strong>{selectedDept.volunteerCount ?? 0}</strong></dd>
                  <dt>Mapped Projects</dt><dd><strong>{selectedDept.projectCount ?? 0}</strong></dd>
                  <dt>Linked Branches</dt><dd><strong>{selectedDept.branchCount ?? 0}</strong></dd>
                </dl></section>
              </div>
            </>}
            {detailTab==="documents" && can("documents.files.view")&&<div id="cg-dept-documents"><ProjectCoverPanel key={"documents-"+selectedDept.departmentRef} sourceKind="department" projectRef={selectedDept.departmentRef} version={selectedDept.version} canUpload={can("documents.files.manage")&&can("foundation.departments.manage")&&selectedDept.active&&!busy&&!pending}/></div>}
            {detailTab==="approvals" && <DepartmentApprovalHistory key={selectedDept.departmentRef} departmentRef={selectedDept.departmentRef}/>}
            {detailTab==="comments" && <div id="cg-dept-comments"><DepartmentComments key={selectedDept.departmentRef} departmentRef={selectedDept.departmentRef} canManage={can("foundation.departments.manage")} blocked={busy||Boolean(pending)} onAdd={message=>save("POST","/departments/"+encodeURIComponent(selectedDept.departmentRef)+"/comments","DEPARTMENT_COMMENT_ADD",{message})}/></div>}
            {detailTab==="projects" && can("projects.view")&&<div id="cg-dept-projects"><DepartmentProjects key={selectedDept.departmentRef} department={selectedDept} blocked={busy||Boolean(pending)} canViewBudgets={can("finance.budgets.view")} canManageBudgets={can("finance.budgets.manage")} saveProject={(path,body)=>save("POST",path,"PROJECT_DEPARTMENT_CHANGE",body)}/></div>}
            {detailTab==="branches" && <section id="cg-dept-branches" className="cg-reference-dept-card"><h2><Network size={16}/> Branches &amp; Units</h2>
              <div className="cg-reference-dept-detail-grid">
                <div><h3>Sub-departments</h3>{departmentChildren.length===0?<p>No sub-departments mapped.</p>:departmentChildren.map(child=><div className="cg-reference-dept-ranking" key={child.departmentRef}><button type="button" className="cg-btn-secondary" disabled={busy||Boolean(pending)} onClick={()=>{if(departmentRoute)router.push("/admin/departments/"+encodeURIComponent(child.departmentRef));else openDepartment(child.departmentRef);}}>{child.name}</button><span>{child.active?"Active":"Inactive"}</span></div>)}{moreDepartmentChildren&&<p>First 100 sub-departments shown. Use directory parent filter for additional records.</p>}</div>
                {can("foundation.branches.view")&&<DepartmentBranchAssociations key={selectedDept.departmentRef} department={selectedDept} canManage={can("foundation.branches.manage")} blocked={busy||Boolean(pending)} saveBranch={(path,action,body)=>save("POST",path,action,body)}/>}
              </div>
            </section>}
            {detailTab==="team" && <section id="cg-dept-team" className="cg-f-card role-pane">
              <div className="cg-f-card-header">
                <h2 className="cg-f-card-title">
                  <UserCheck size={20} color="#2563EB" />
                  Team &amp; Roles — {selectedDept.name}
                </h2>
                <button
                  type="button"
                  className="cg-modal-close-btn"
                  disabled={busy||Boolean(pending)}
                  onClick={()=>setDetailTab("overview")}
                  aria-label="Back to department overview"
                >
                  <X size={18} />
                </button>
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem", marginBottom: "1.5rem" }}>
                {participantsReadyFor!==focusedDept&&<p role="status">Officeholder records are being checked or are unavailable. Refresh to retry.</p>}
                {(participantsReadyFor===focusedDept?participants:[]).map((p) => (
                  <div
                    key={p.participationRef}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "0.75rem 1rem",
                      background: "#F8FAFC",
                      border: "1px solid #E2E8F0",
                      borderRadius: "8px",
                      flexWrap: "wrap",
                      gap: "0.5rem",
                    }}
                  >
                    <div>
                      <strong style={{ color: "#1E293B" }}>
                        {p.displayName ?? "Previously assigned account"}
                      </strong>{" "}
                      — <span style={{ color: "#475569" }}>{p.officeRole}</span>
                      <span
                        className={`cg-status-badge ${
                          p.activeUntil ? "inactive" : "active"
                        }`}
                        style={{ marginLeft: "0.5rem" }}
                      >
                        {p.activeUntil ? "former" : "active"}
                      </span>
                    </div>

                    <div style={{ display: "flex", gap: "0.4rem" }}>
                      {!p.activeUntil && can("foundation.departments.assign") && (
                        <button
                          type="button"
                          className="cg-action-btn-small"
                          disabled={busy || Boolean(pending)}
                          onClick={() =>
                            save(
                              "POST",
                              "/departments/" + focusedDept + "/participants/" + p.participationRef + "/end",
                              "PARTICIPANT_END",
                              {}
                            )
                          }
                        >
                          End assignment
                        </button>
                      )}
                      <button
                        type="button"
                        className="cg-action-btn-small"
                        onClick={() =>
                          void showHistory("PARTICIPANT", p.participationRef, "Officeholder assignment")
                        }
                      >
                        <Clock size={12} />
                        History
                      </button>
                    </div>
                  </div>
                ))}

                {participantsReadyFor===focusedDept && participants.length === 0 && (
                  <p className="cg-empty-state" style={{ padding: "1rem" }}>
                    No officeholders have been recorded.
                  </p>
                )}
              </div>

              {/* Assign New Officeholder Form */}
              {can("foundation.departments.assign") && selectedDept.active && participantsReadyFor===focusedDept && (
                <form
                  className="form"
                  style={{
                    paddingTop: "1.25rem",
                    borderTop: "1px solid #E2E8F0",
                    display: "flex",
                    flexDirection: "column",
                    gap: "1rem",
                  }}
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!participantAccount) {
                      setError("Please select a staff member from the eligible accounts list.");
                      return;
                    }
                    if (!participantRole.trim()) {
                      setError("Please enter or select a responsibility (e.g. Chairperson, Secretary).");
                      return;
                    }
                    save("POST", "/departments/" + focusedDept + "/participants", "PARTICIPANT_ADD", {
                      accountRef: participantAccount,
                      officeRole: participantRole.trim(),
                    });
                  }}
                >
                  <h3 style={{ fontSize: "0.9375rem", fontWeight: 700, margin: 0, color: "#1E293B" }}>
                    Assign new officeholder
                  </h3>

                  <div className="cg-field-group">
                    <label className="cg-field-label field">Step 1 · Find staff by name</label>
                    <div style={{ display: "flex", gap: "0.5rem" }}>
                      <input
                        maxLength={80}
                        className="cg-f-input no-icon"
                        value={officeholderSearch}
                        onChange={(e) => setOfficeholderSearch(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter") {
                            e.preventDefault();
                            void findEligibleOfficeholders();
                          }
                        }}
                        placeholder="Type staff name and press Search"
                        disabled={busy || Boolean(pending)}
                      />
                      <button
                        type="button"
                        className="cg-btn-secondary"
                        disabled={busy || Boolean(pending)}
                        onClick={() => void findEligibleOfficeholders()}
                      >
                        <Search size={14} />
                        Search
                      </button>
                    </div>
                  </div>

                  <div className="cg-field-group">
                    <CustomDropdown
                      label="Select staff account"
                      value={participantAccount}
                      placeholder="Choose staff account"
                      onChange={(val) => setParticipantAccount(val)}
                      options={officeholders.map((a) => ({
                        value: a.value,
                        label: a.label,
                      }))}
                    />
                  </div>

                  <div className="cg-field-group">
                    <label className="cg-field-label field">Step 2 · Responsibility / Role</label>
                    <input
                      required
                      minLength={2}
                      maxLength={80}
                      className="cg-f-input no-icon"
                      value={participantRole}
                      onChange={(e) => setParticipantRole(e.target.value)}
                      placeholder="e.g. Chairperson, Secretary, Coordinator..."
                    />
                    {/* Quick Role Suggestions */}
                    <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginTop: "0.35rem" }}>
                      {["Chairperson", "Secretary", "Coordinator", "Head", "Member"].map((role) => (
                        <button
                          key={role}
                          type="button"
                          className="cg-action-btn-small"
                          style={{
                            background: participantRole === role ? "#EEF2FF" : "#F8FAFC",
                            borderColor: participantRole === role ? "#4F46E5" : "#CBD5E1",
                            color: participantRole === role ? "#4F46E5" : "#475569",
                            fontWeight: participantRole === role ? 700 : 500,
                          }}
                          onClick={() => setParticipantRole(role)}
                        >
                          {role}
                        </button>
                      ))}
                    </div>
                  </div>

                  <button
                    type="submit"
                    className="cg-btn-primary primary"
                    style={{ alignSelf: "flex-start" }}
                    disabled={busy || Boolean(pending)}
                  >
                    <UserCheck size={16} />
                    Assign officeholder
                  </button>
                </form>
              )}
            </section>}
            </>
          )}
        </section>
      )}
    </div>
  );
}

function DepartmentBranchAssociations({department,canManage,blocked,saveBranch}:{department:Dept;canManage:boolean;blocked:boolean;saveBranch:(path:string,action:string,body:Record<string,unknown>)=>void}){
  const [rows,setRows]=useState<DepartmentBranch[]>([]);
  const [search,setSearch]=useState("");
  const [applied,setApplied]=useState("");
  const [next,setNext]=useState<number|null>(null);
  const [offset,setOffset]=useState(0);
  const [revision,setRevision]=useState(0);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  useEffect(()=>{
    let current=true;
    setLoading(true);setRows([]);setNext(null);setError("");
    void json<BranchAssociationPage>("/operating-branches/department-associations/"+encodeURIComponent(department.departmentRef)+"?offset="+offset+"&search="+encodeURIComponent(applied))
      .then(result=>{if(current){setRows(result.branches);setNext(result.nextOffset);}})
      .catch(e=>{if(current)setError(e instanceof Error?e.message:"Branch associations cannot be verified.");})
      .finally(()=>{if(current)setLoading(false);});
    return()=>{current=false;};
  },[department.departmentRef,applied,offset,revision]);
  function change(row:DepartmentBranch){
    if(!canManage||loading||blocked||row.status!=="ACTIVE"||(!row.linkRef&&!department.active))return;
    if(row.linkRef&&!window.confirm("End the association with "+row.branchName+"? Its history will be retained."))return;
    const base="/operating-branches/"+encodeURIComponent(row.branchRef)+"/department-links";
    saveBranch(row.linkRef?base+"/"+encodeURIComponent(row.linkRef)+"/end":base,row.linkRef?"DEPARTMENT_BRANCH_UNLINK":"DEPARTMENT_BRANCH_LINK",row.linkRef?{}:{departmentRef:department.departmentRef});
  }
  return <div style={{gridColumn:"span 2",minWidth:0}} className="cg-reference-dept-branch-associations">
    <h3>Branch / Location</h3>
    <form className="cg-reference-dept-actions" onSubmit={e=>{e.preventDefault();setApplied(search.trim());setOffset(0);setRevision(x=>x+1);}}>
      <input aria-label="Search branches" className="cg-f-input no-icon" value={search} maxLength={80} onChange={e=>setSearch(e.target.value)} placeholder="Search branch name or code" disabled={blocked}/>
      <button type="submit" className="cg-btn-secondary" disabled={loading||blocked}>Search</button>
    </form>
    {error&&<p role="alert">{error}</p>}
    {loading?<p role="status">Checking branch associations…</p>:!error&&rows.length===0?<p>No permitted branches match.</p>:null}
    {rows.map(row=><div className="cg-reference-dept-ranking" key={row.branchRef}><span><strong>{row.branchName}</strong><small>{row.branchCode} · {row.status.toLowerCase()}</small></span><span>{row.linkRef?"Linked":"Not linked"}</span>{canManage&&row.status==="ACTIVE"&&(row.linkRef||department.active)&&<button type="button" className="cg-btn-secondary" disabled={loading||blocked} onClick={()=>change(row)}>{row.linkRef?"Unlink":"Link branch"}</button>}</div>)}
    <div className="cg-reference-dept-actions"><button type="button" className="cg-btn-secondary" disabled={offset===0||loading||blocked} onClick={()=>setOffset(Math.max(0,offset-50))}>Previous</button><button type="button" className="cg-btn-secondary" disabled={next===null||loading||blocked} onClick={()=>next!==null&&setOffset(next)}>Next</button><button type="button" className="cg-btn-secondary" disabled={loading||blocked} onClick={()=>setRevision(x=>x+1)}>Refresh</button></div>
  </div>;
}

function DepartmentQr({matrix,code}:{matrix:boolean[][];code?:string}){
  if(!code||matrix.length!==29||matrix.some(row=>row.length!==29))return null;
  const path=matrix.flatMap((row,y)=>row.flatMap((black,x)=>black?["M"+(x+4)+" "+(y+4)+"h1v1h-1z"]:[])).join("");
  return <figure className="cg-dept-qr"><small>Department Code</small><strong>{code}</strong><svg role="img" aria-label={"QR code containing "+code} viewBox="0 0 37 37" shapeRendering="crispEdges"><rect width="37" height="37" fill="#fff"/><path d={path} fill="#111827"/></svg><figcaption>Scan department code</figcaption></figure>;
}

function DepartmentProjects({department,blocked,canViewBudgets,canManageBudgets,saveProject}:{department:Dept;blocked:boolean;canViewBudgets:boolean;canManageBudgets:boolean;saveProject:(path:string,body:Record<string,unknown>)=>void}){
  const [data,setData]=useState<DepartmentProjectPage|null>(null),[search,setSearch]=useState(""),[applied,setApplied]=useState(""),[offset,setOffset]=useState(0),[revision,setRevision]=useState(0),[loading,setLoading]=useState(true),[error,setError]=useState("");
  useEffect(()=>{let live=true;setLoading(true);setData(null);setError("");
    void json<DepartmentProjectPage>("/department/"+encodeURIComponent(department.departmentRef)+"?offset="+offset+"&q="+encodeURIComponent(applied),undefined,"/api/projects").then(result=>{if(live)setData(result);}).catch(e=>{if(live)setError(e instanceof Error?e.message:"Projects unavailable.");}).finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[department.departmentRef,offset,applied,revision]);
  function change(p:DepartmentProject){
    if(blocked||loading||!p.canChange||!p.linked&&!department.active)return;
    if(p.linked&&!window.confirm("Unlink "+p.title+"? Project and financial history will remain."))return;
    saveProject("/"+encodeURIComponent(p.ref)+"/department-change",{expectedVersion:p.version,expectedDepartmentRef:p.linked?department.departmentRef:null,departmentRef:p.linked?null:department.departmentRef});
  }
  const verified=data?.finance.status==="LINKED"||data?.finance.status==="NOT_LINKED";
  return <section className="cg-reference-dept-card"><div className="cg-reference-dept-heading"><h2><Layers size={16}/> Projects &amp; Budget</h2>{canViewBudgets&&!blocked&&<a className="cg-btn-secondary" href="/admin/finance/budgets">Open budget ledger</a>}</div>
    {loading&&<p role="status">Checking projects and budget records…</p>}{error&&<p role="alert">{error}</p>}
    {data&&<div className="cg-reference-dept-detail-grid">
      <div><h3>Projects Overview</h3><p>Total: {data.counts.total} · Active: {data.counts.active} · Planned/on hold: {data.counts.planned} · Completed: {data.counts.completed}</p></div>
      <div><h3>Budget Overview</h3>{verified?<><p>Approved ceiling: {departmentMoney(data.finance.ceilingMinor)}</p><p>Allocated: {departmentMoney(data.finance.allocatedMinor)}</p><p>Utilized: {departmentMoney(data.finance.utilizedMinor)}</p></>:<p>{data.finance.status==="RESTRICTED"?"Finance access restricted.":"Verified financial information unavailable."}</p>}<small>Current mapped project budgets only; not cash received or payments.</small></div>
    </div>}
    <form className="cg-reference-dept-actions" onSubmit={e=>{e.preventDefault();setApplied(search.trim());setOffset(0);setRevision(x=>x+1);}}><input aria-label="Search projects" className="cg-f-input no-icon" placeholder="Search mapped or eligible project" maxLength={80} value={search} disabled={blocked} onChange={e=>setSearch(e.target.value)}/><button type="submit" disabled={blocked||loading} className="cg-btn-secondary">Search</button></form>
    {data&&data.items.length===0&&<p>No mapped or eligible projects in your scope.</p>}
    {data&&data.items.length>0&&<div className="cg-table-container"><table className="cg-data-table role-table"><thead><tr><th>Project / program</th><th>Planned amount</th><th>Allocated (verified)</th><th>Utilized (verified)</th><th>Planned period</th><th>Status</th><th>Action</th></tr></thead><tbody>{data.items.map(p=>{const b=data.finance.projectRows?.find(r=>r.projectRef===p.ref);return <tr key={p.ref}><td><strong>{p.title}</strong><small> {p.code} · {p.branch??"Foundation"}</small></td><td>{departmentMoney(p.plannedBudgetMinor)}</td><td>{p.linked&&verified?departmentMoney(b?.allocatedMinor??"0"):"—"}</td><td>{p.linked&&verified?departmentMoney(b?.utilizedMinor??"0"):"—"}</td><td>{p.plannedStart??"—"} – {p.plannedEnd??"—"}</td><td>{p.status.replaceAll("_"," ")} · {p.linked?"Mapped":"Available"}</td><td><div className="cg-reference-dept-actions">{p.canChange&&(p.linked||department.active)&&<button type="button" className="cg-btn-secondary" disabled={blocked||loading} onClick={()=>change(p)}>{p.linked?"Unmap":"Map project"}</button>}{p.linked&&canViewBudgets&&canManageBudgets&&!blocked&&<a className="cg-btn-secondary" href={"/admin/finance/budgets?projectRef="+encodeURIComponent(p.ref)}>Set budget</a>}</div></td></tr>;})}</tbody></table></div>}
    <div className="cg-reference-dept-actions"><button type="button" className="cg-btn-secondary" disabled={blocked||loading||offset===0} onClick={()=>setOffset(Math.max(0,offset-25))}>Previous</button><button type="button" className="cg-btn-secondary" disabled={blocked||loading||data?.nextOffset==null} onClick={()=>data?.nextOffset!=null&&setOffset(data.nextOffset)}>Next</button><button type="button" className="cg-btn-secondary" disabled={blocked||loading} onClick={()=>setRevision(x=>x+1)}>Refresh</button></div>
  </section>;
}

type DepartmentCommentPage={comments:{commentRef:string;author:string;message:string;recordedAt:string}[];nextOffset:number|null};
function DepartmentComments({departmentRef,canManage,blocked,onAdd}:{departmentRef:string;canManage:boolean;blocked:boolean;onAdd:(message:string)=>void}){
  const [rows,setRows]=useState<DepartmentCommentPage["comments"]>([]),[offset,setOffset]=useState(0),[next,setNext]=useState<number|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[message,setMessage]=useState(""),[revision,setRevision]=useState(0);
  useEffect(()=>{
    let current=true;setLoading(true);setError("");
    void json<DepartmentCommentPage>("/departments/"+encodeURIComponent(departmentRef)+"/comments?offset="+offset)
      .then(x=>{if(current){setRows(x.comments);setNext(x.nextOffset);}})
      .catch(()=>{if(current){setRows([]);setNext(null);setError("Comments could not be verified.");}})
      .finally(()=>{if(current)setLoading(false);});
    return()=>{current=false;};
  },[departmentRef,offset,revision]);
  return <section className="cg-reference-dept-card">
    <h2>Comments</h2>
    {loading?<p role="status">Loading comments…</p>:error?<p role="alert">{error}</p>:rows.length===0?<p>No comments yet.</p>:rows.map(x=><div className="cg-reference-dept-ranking" key={x.commentRef}><div style={{minWidth:0}}><strong>{x.author}</strong><small>{new Date(x.recordedAt).toLocaleString("en-IN")}</small><p style={{overflowWrap:"anywhere",whiteSpace:"pre-wrap"}}>{x.message}</p></div></div>)}
    <div className="cg-reference-dept-actions"><button type="button" className="cg-btn-secondary" disabled={loading||blocked||offset===0} onClick={()=>setOffset(x=>Math.max(0,x-50))}>Previous</button><button type="button" className="cg-btn-secondary" disabled={loading||blocked||next===null} onClick={()=>next!==null&&setOffset(next)}>Next</button><button type="button" className="cg-btn-secondary" disabled={loading||blocked} onClick={()=>setRevision(x=>x+1)}>Refresh</button></div>
    {canManage&&<form onSubmit={e=>{e.preventDefault();if(message.trim()&&!blocked)onAdd(message.trim());}}><label htmlFor="department-comment">Add comment</label><textarea id="department-comment" className="cg-f-input" rows={3} maxLength={2000} value={message} onChange={e=>setMessage(e.target.value)} disabled={blocked} placeholder="Enter a department update"/><button type="submit" className="cg-btn-primary" disabled={blocked||!message.trim()}>Post comment</button></form>}
  </section>;
}

function DepartmentDrafts({blocked,canManage,canViewDocuments,canManageDocuments,onEdit,onSave}:{blocked:boolean;canManage:boolean;canViewDocuments:boolean;canManageDocuments:boolean;onEdit:(d:DepartmentDraftItem)=>void;onSave:(path:string,action:string,body:Record<string,unknown>)=>void}){
 const [data,setData]=useState<DepartmentDraftPage|null>(null),[offset,setOffset]=useState(0),[error,setError]=useState(""),[selected,setSelected]=useState<DepartmentDraftItem|null>(null),[action,setAction]=useState("APPROVE"),[remarks,setRemarks]=useState(""),[password,setPassword]=useState(""),[routeRoles,setRouteRoles]=useState(["","",""]),[routePassword,setRoutePassword]=useState(""),[documentDraft,setDocumentDraft]=useState<DepartmentDraftItem|null>(null);
 useEffect(()=>{let current=true;setData(null);setError("");void json<DepartmentDraftPage>("/department-approvals?offset="+offset).then(x=>{if(current){setData(x);setRouteRoles(x.route?.map(r=>r.roleRef)??["","",""]);}}).catch(()=>{if(current)setError("Department applications unavailable.");});return()=>{current=false;};},[offset]);
 return <section className="cg-reference-dept-card"><h2>Drafts &amp; Approval Workflow</h2><p>Save a draft, attach compliance documents, and submit through Program Head, Finance Head and COO / Director review. No operational department is created until final approval.</p>{data&&<div className="cg-reference-dept-card" style={{marginBottom:12}}><h3>Approval Route</h3>{data.route?data.route.map((r,i)=><p key={i}>{i+1}. {r.label} — <strong>{r.roleName}</strong></p>):<p role="status">Approval route not configured.</p>}{data.canConfigure&&<form style={{display:"grid",gap:10,marginTop:8}} onSubmit={e=>{e.preventDefault();onSave("/department-approvals/route","DEPARTMENT_ROUTE_CONFIGURE",{roles:routeRoles,currentPassword:routePassword});setRoutePassword("");}}><div className="cg-dept-stage-grid">{["Program Head","Finance Head","COO / Director"].map((label,i)=><label key={label} style={{display:"grid",gap:4,fontSize:12,fontWeight:600}}>{label}<select className="cg-f-input no-icon" value={routeRoles[i]} disabled={blocked} onChange={e=>setRouteRoles(old=>old.map((v,j)=>j===i?e.target.value:v))}><option value="">Select reviewer role</option>{data.roleOptions[i].map(o=><option key={o.value} value={o.value}>{o.label}</option>)}</select></label>)}</div><div style={{display:"flex",gap:8,alignItems:"end",flexWrap:"wrap"}}><label style={{display:"grid",gap:4,fontSize:12,fontWeight:600}}>Current password<input className="cg-f-input no-icon" type="password" autoComplete="current-password" value={routePassword} disabled={blocked} onChange={e=>setRoutePassword(e.target.value)}/></label><button type="submit" className="cg-btn-secondary" disabled={blocked||routeRoles.some(v=>!v)||new Set(routeRoles).size!==3||routePassword.length<8}>Save approval route</button></div></form>}</div>}
 {error?<p role="alert">{error}</p>:!data?<p>Checking applications…</p>:!data.items.length?<p>No department applications.</p>:data.items.map(d=><div className="cg-reference-dept-ranking" key={d.draftRef} style={{alignItems:"flex-start"}}><div style={{minWidth:0}}><strong>{d.payload.name}</strong><small style={{display:"block"}}>{d.payload.kind} · {d.caseNumber??"Draft"} · {d.status}{d.stageLabel?" · "+d.stageLabel:""}</small>{d.payload.description&&<p style={{margin:"4px 0"}}>{d.payload.description}</p>}<small style={{display:"block"}}>{d.headDisplayName?"Head: "+d.headDisplayName+" · ":""}{d.teamMemberLabels?.length?`${d.teamMemberLabels.length} team member(s) · `:""}{d.branchLabels?.length?`${d.branchLabels.length} branch(es) · `:""}{d.projectLabels?.length?`${d.projectLabels.length} project(s)`:""}</small>{d.reviewerLabels?.some(Boolean)&&<small style={{display:"block"}}>Assigned reviewers: {d.reviewerLabels.map((rv,i)=>rv?`S${i+1}: ${rv}`:null).filter(Boolean).join(" · ")}</small>}</div><div className="cg-reference-dept-actions">{canManage&&d.canEdit&&<button type="button" className="cg-btn-secondary" disabled={blocked} onClick={()=>onEdit(d)}>Edit draft</button>}{canManage&&d.canSubmit&&<button type="button" className="cg-btn-primary" disabled={blocked||!data.route} onClick={()=>onSave("/department-approvals/drafts/"+d.draftRef+"/submit","DEPARTMENT_DRAFT_SUBMIT",{expectedVersion:d.version})}>Submit for Approval</button>}{canViewDocuments&&<button type="button" className="cg-btn-secondary" disabled={blocked} onClick={()=>setDocumentDraft(d)}>Documents</button>}{d.canReview&&<button type="button" className="cg-btn-secondary" disabled={blocked} onClick={()=>{setSelected(d);setAction("APPROVE");setRemarks("");setPassword("");}}>Review</button>}</div></div>)}
 {documentDraft&&canViewDocuments&&<div className="cg-reference-dept-card" style={{marginTop:12}}><h3>Documents — {documentDraft.payload.name}</h3><ProjectCoverPanel key={documentDraft.draftRef+"-"+documentDraft.version} sourceKind="departmentDraft" projectRef={documentDraft.draftRef} version={documentDraft.version} canUpload={canManage&&canManageDocuments&&documentDraft.canEdit&&documentDraft.status==="DRAFT"&&!blocked}/><button type="button" className="cg-btn-secondary" disabled={blocked} onClick={()=>setDocumentDraft(null)}>Close documents</button></div>}
 {selected&&selected.caseRef&&<form className="cg-reference-dept-card" style={{marginTop:12,display:"grid",gap:10}} onSubmit={e=>{e.preventDefault();onSave("/department-approvals/cases/"+selected.caseRef+"/decide","DEPARTMENT_DRAFT_DECIDE",{expectedRevision:selected.caseRevision,action,remarks,currentPassword:password});setPassword("");}}><h3>Review {selected.payload.name}</h3><p>{selected.stageLabel} · {selected.stageRole??"Protected reviewer"} · {selected.caseNumber}</p><label style={{display:"grid",gap:4,fontSize:12,fontWeight:600}}>Decision<select className="cg-f-input no-icon" value={action} onChange={e=>setAction(e.target.value)} disabled={blocked}><option>APPROVE</option>{!selected.requiresPassword&&<option>FORWARD</option>}<option>RETURN</option><option>REJECT</option></select></label><label style={{display:"grid",gap:4,fontSize:12,fontWeight:600}}>Remarks<textarea className="cg-f-textarea no-icon" value={remarks} onChange={e=>setRemarks(e.target.value)} maxLength={500} disabled={blocked}/></label>{selected.requiresPassword&&<label style={{display:"grid",gap:4,fontSize:12,fontWeight:600}}>Current password<input className="cg-f-input no-icon" type="password" autoComplete="current-password" value={password} onChange={e=>setPassword(e.target.value)} disabled={blocked}/></label>}<div className="cg-reference-dept-actions"><button type="submit" className="cg-btn-primary" disabled={blocked||(selected.requiresPassword&&password.length<8)||(action!=="APPROVE"&&remarks.trim().length<3)}>Confirm decision</button><button type="button" className="cg-btn-secondary" disabled={blocked} onClick={()=>{setSelected(null);setPassword("");}}>Cancel</button></div></form>}
 <div className="cg-reference-dept-actions" style={{marginTop:12}}><button type="button" className="cg-btn-secondary" disabled={blocked||offset===0} onClick={()=>setOffset(x=>Math.max(0,x-25))}>Previous</button><button type="button" className="cg-btn-secondary" disabled={blocked||data?.nextOffset==null} onClick={()=>data?.nextOffset!=null&&setOffset(data.nextOffset)}>Next</button></div></section>;
}

type DepartmentDecisionHistory={items:{caseNumber:string;stage:number;stageLabel:string;action:string;remarks:string;revision:number;roleName:string|null;status:string}[]};
function DepartmentApprovalHistory({departmentRef}:{departmentRef:string}){
 const [data,setData]=useState<DepartmentDecisionHistory|null>(null),[error,setError]=useState(false),[reload,setReload]=useState(0);
 useEffect(()=>{let live=true;setData(null);setError(false);void json<DepartmentDecisionHistory>("/department-approvals/departments/"+encodeURIComponent(departmentRef)+"/history").then(v=>{if(live)setData(v);}).catch(()=>{if(live)setError(true);});return()=>{live=false;};},[departmentRef,reload]);
 return <section id="cg-dept-approvals" className="cg-reference-dept-card"><h2>Approval History</h2>{error?<p role="alert">Approval history could not be verified.</p>:!data?<p role="status">Loading approval history…</p>:data.items.length===0?<p>No creation approval decisions recorded for this department.</p>:data.items.map(v=><div key={v.caseNumber+"-"+v.revision} className="cg-reference-dept-ranking"><div><strong>{v.stageLabel}</strong><small>{v.caseNumber} · {v.roleName??"Protected reviewer"}</small><p>{v.remarks||"No remarks recorded."}</p></div><span>{v.action}</span></div>)}<button type="button" className="cg-btn-secondary" onClick={()=>setReload(v=>v+1)}>Refresh approval history</button></section>;
}
