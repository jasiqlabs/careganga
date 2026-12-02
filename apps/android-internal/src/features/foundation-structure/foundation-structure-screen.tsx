import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  BackHandler,
  KeyboardAvoidingView,
  Modal,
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
import { identityRequest } from "../identity-access/http-client";
import {NativeProjectCoverPanel} from "../projects/native-project-cover-panel";
import {FinanceNativeBudgets} from "../finance-accounting/finance-native-budgets";
import {
  IconArrowLeft,
  IconCheckCircle,
  IconXCircle,
  IconClock,
  IconBuilding,
  IconUsers,
  IconSearch,
  IconRefresh,
  IconPlusCircle,
  IconCalendar,
  IconFileText,
  IconShieldCheck,
  IconClose,
  IconLayers,
  IconPhone,
  IconPencil,
  IconDownload,
  IconMapPin
} from "../dashboard/dashboard-icons";
import { NativeCustomDropdown, NativeDropdownOption } from "../../shared/native-custom-dropdown";

export interface FoundationStructureScreenProps {
  token: string;
  roleActions: string[];
  onExit: () => void;
  onExpired: () => void;
}

type TabMode = "PROFILE" | "GEOGRAPHY" | "DEPARTMENTS";

type Profile = {
  legalName: string;
  officialContact: string;
  postalAddress: string;
  registrationRef: string | null;
  registrationAuthority: string | null;
  registrationDate: string | null;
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
  headAccountRef: string | null;
  headDisplayName: string | null;
  parentName?: string | null;
  assignedOfficeholders?: number;
  staffCount?:number;volunteerCount?:number;projectCount?:number;branchCount?:number;
};

type DepartmentChild = { departmentRef:string; name:string; kind:string; active:boolean };
type DepartmentBranch = { branchRef:string;branchName:string;branchCode:string;status:string;linkRef:string|null;linkedAt:string|null };
type DepartmentDetail = {department:Dept;qrMatrix:boolean[][];subdepartments:DepartmentChild[];moreSubdepartments:boolean};
type BranchAssociationPage = {branches:DepartmentBranch[];nextOffset:number|null};

type DepartmentProject={ref:string;code:string;title:string;status:string;branch:string|null;branchRef:string|null;version:number;linked:boolean;canChange:boolean;plannedStart:string|null;plannedEnd:string|null;plannedBudgetMinor:string|null};
type ProjectBudgetRow={projectRef:string;linked:number;approved:number;ceilingMinor:string;allocatedMinor:string;utilizedMinor:string};
type DepartmentProjectPage={items:DepartmentProject[];counts:{total:number;active:number;planned:number;completed:number};finance:{status:string;linked:number|null;approved:number|null;ceilingMinor:string|null;allocatedMinor:string|null;utilizedMinor:string|null;projectRows?:ProjectBudgetRow[]};nextOffset:number|null};
const departmentMoney=(minor:string|null|undefined)=>{if(minor==null)return "—";try{const n=BigInt(minor);return "₹"+(n/100n).toLocaleString("en-IN")+"."+(n%100n).toString().padStart(2,"0");}catch{return "Unavailable";}};

type DepartmentDraftItem={draftRef:string;version:number;status:string;payload:{name:string;kind:string;description:string;openingDate:string|null;geographyRef:string|null;parentRef:string|null;headRef:string|null};caseRef:string|null;caseNumber:string|null;caseRevision:number|null;departmentRef:string|null;stageLabel:string|null;stageRole:string|null;requiresPassword:boolean;canEdit:boolean;canSubmit:boolean;canReview:boolean};
type DepartmentDraftPage={items:DepartmentDraftItem[];nextOffset:number|null;canConfigure:boolean;route:{roleRef:string;roleName:string;label:string}[]|null;roleOptions:{value:string;label:string}[][]};

type DeptSummary = {
  total: number;
  active: number;
  inactive: number;
  committees: number;
  assignedOfficeholders?: number;
  staffCount?:number;volunteerCount?:number;projectCount?:number;topDepartments?:{departmentRef:string;name:string;staffCount:number}[];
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

type HistoryEvent = {
  action: string;
  version: number;
  recordedAt: string;
};

const levels = ["STATE", "DISTRICT", "SUBDIVISION", "BLOCK"];
const parentLevels: Record<string, string[]> = {
  STATE: [],
  DISTRICT: ["STATE"],
  SUBDIVISION: ["DISTRICT"],
  BLOCK: ["DISTRICT", "SUBDIVISION"]
};

function departmentQuery(search:string,kind:string,status:string,parent:string,head:string,from:string,to:string,area:string){
  const params=new URLSearchParams();
  if(search.trim())params.set("search",search.trim());
  if(kind!=="ALL")params.set("kind",kind);
  if(status!=="ALL")params.set("status",status);
  if(parent!=="ALL")params.set("parent",parent||"NONE");
  if(head!=="ALL")params.set("head",head||"NONE");
  if(from)params.set("from",from);
  if(to)params.set("to",to);
  if(area!=="ALL")params.set("area",area);
  return params.toString();
}

export function FoundationStructureScreen({
  token,
  roleActions,
  onExit,
  onExpired
}: FoundationStructureScreenProps) {
  const can = (permission: string) => roleActions.includes(permission);

  const canViewProfile = can("foundation.profile.view");
  const canManageProfile = can("foundation.profile.manage");
  const canViewGeography = can("foundation.geography.view");
  const canManageGeography = can("foundation.geography.manage");
  const canViewDepartments = can("foundation.departments.view");
  const canManageDepartments = can("foundation.departments.manage");
  const canAssignDepartments = can("foundation.departments.assign");

  const [tab, setTab] = useState<TabMode>(
    canViewProfile ? "PROFILE" : canViewGeography ? "GEOGRAPHY" : "DEPARTMENTS"
  );

  // Profile state
  const [profile, setProfile] = useState<Profile | null>(null);
  const [legalName, setLegalName] = useState("");
  const [officialContact, setOfficialContact] = useState("");
  const [postalAddress, setPostalAddress] = useState("");
  const [registrationRef, setRegistrationRef] = useState("");
  const [registrationAuthority, setRegistrationAuthority] = useState("");
  const [registrationDate, setRegistrationDate] = useState("");

  // Geography state
  const [areas, setAreas] = useState<Area[]>([]);
  const [areaNextOffset, setAreaNextOffset] = useState<number | null>(null);
  const [geoSearch, setGeoSearch] = useState("");
  const [geoMode, setGeoMode] = useState<"LIST" | "FORM">("LIST");
  const [areaRef, setAreaRef] = useState<string | null>(null);
  const [areaName, setAreaName] = useState("");
  const [areaLevel, setAreaLevel] = useState("STATE");
  const [areaParent, setAreaParent] = useState("");
  const [areaCode, setAreaCode] = useState("");
  const [areaStatus, setAreaStatus] = useState("ACTIVE");
  const [areaVersion, setAreaVersion] = useState(0);

  // Departments state
  const [departments, setDepartments] = useState<Dept[]>([]);
  const [deptSummary, setDeptSummary] = useState<DeptSummary | null>(null);
  const [recentDeptActivities,setRecentDeptActivities]=useState<{action:string;departmentName:string;recordedAt:string}[]>([]);
  const [deptNextOffset, setDeptNextOffset] = useState<number | null>(null);
  const [deptSearch, setDeptSearch] = useState("");
  const [deptKindFilter, setDeptKindFilter] = useState("ALL");
  const [deptStatusFilter, setDeptStatusFilter] = useState("ALL");
  const [deptParentFilter, setDeptParentFilter] = useState("ALL");
  const [deptHeadFilter, setDeptHeadFilter] = useState("ALL");
  const [deptOpeningFrom, setDeptOpeningFrom] = useState("");
  const [deptOpeningTo, setDeptOpeningTo] = useState("");
  const [deptFiltersOpen, setDeptFiltersOpen] = useState(true);
  const [deptAreaFilter,setDeptAreaFilter]=useState("ALL");
  const [appliedDeptQuery,setAppliedDeptQuery]=useState("");
  const [deptOptions,setDeptOptions]=useState<Dept[]>([]);
  const [deptFilterRequest,setDeptFilterRequest]=useState(0);
  const [deptModalOpen, setDeptModalOpen] = useState(false);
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

  // Officeholders state
  const [focusedDeptRef, setFocusedDeptRef] = useState<string | null>(null);
  const [officeholdersModalOpen, setOfficeholdersModalOpen] = useState(false);
  const [officeholders, setOfficeholders] = useState<Officeholder[]>([]);
  const [officeholderSearch, setOfficeholderSearch] = useState("");
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [participantsReadyFor,setParticipantsReadyFor]=useState<string|null>(null);
  const [participantRevision,setParticipantRevision]=useState(0);
  const [detailRecord,setDetailRecord]=useState<Dept|null>(null);
  const [budgetWorkspace,setBudgetWorkspace]=useState<{projectRef?:string}|null>(null);
  const exitBudgetWorkspace=useCallback(()=>{setBudgetWorkspace(null);setParticipantRevision(x=>x+1);},[]);
  const [departmentChildren,setDepartmentChildren]=useState<DepartmentChild[]>([]);
  const [departmentQr,setDepartmentQr]=useState<boolean[][]>([]);
  const [moreDepartmentChildren,setMoreDepartmentChildren]=useState(false);
  const [participantAccount, setParticipantAccount] = useState("");
  const [participantRole, setParticipantRole] = useState("");

  // History & Audit modal
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const [historyTitle, setHistoryTitle] = useState("");
  const [historyEvents, setHistoryEvents] = useState<HistoryEvent[]>([]);

  // UI state
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState<Pending | null>(null);

  // Hardware back button
  useEffect(() => {
    const handler = BackHandler.addEventListener("hardwareBackPress", () => {
      if (historyModalOpen) {
        setHistoryModalOpen(false);
        return true;
      }
      if (officeholdersModalOpen) {
        setOfficeholdersModalOpen(false);
        return true;
      }
      if (deptModalOpen) {
        setDeptModalOpen(false);
        return true;
      }
      if (geoMode === "FORM") {
        setGeoMode("LIST");
        return true;
      }
      onExit();
      return true;
    });
    return () => handler.remove();
  }, [historyModalOpen, officeholdersModalOpen, deptModalOpen, geoMode, onExit]);

  // API caller helper
  const api = useCallback(
    async <T,>(
      path: string,
      method: "GET" | "POST" | "PATCH" = "GET",
      body?: Record<string, unknown>,
      base="/api/foundation-structure/"
    ): Promise<T> => {
      const response = await identityRequest(base + path, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          "Content-Type": "application/json"
        },
        body: body ? JSON.stringify(body) : undefined
      });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        if (response.status === 401) {
          onExpired();
          throw new Error("Your session expired. Please sign in again.");
        }
        if (data && typeof data === "object" && "message" in data && typeof data.message === "string") {
          throw Object.assign(new Error(data.message), { status: response.status });
        }
        throw Object.assign(new Error("The Foundation service is unavailable."), { status: response.status });
      }
      return data as T;
    },
    [token, onExpired]
  );

  // Reload data
  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    setParticipantRevision(x=>x+1);
    const tasks: Promise<void>[] = [];

    if (canViewProfile) {
      tasks.push(
        api<{ profile: Profile | null }>("profile")
          .then((res) => {
            setProfile(res.profile);
            if (res.profile) {
              setLegalName(res.profile.legalName || "");
              setOfficialContact(res.profile.officialContact || "");
              setPostalAddress(res.profile.postalAddress || "");
              setRegistrationRef(res.profile.registrationRef || "");
              setRegistrationAuthority(res.profile.registrationAuthority || "");
              setRegistrationDate(res.profile.registrationDate || "");
            }
          })
          .catch((err) => {
            setProfile(null);
            throw err;
          })
      );
    }

    if (canViewGeography) {
      tasks.push(
        api<{ areas: Area[]; nextOffset: number | null }>("geography")
          .then((res) => {
            setAreas(res.areas);
            setAreaNextOffset(res.nextOffset);
          })
          .catch((err) => {
            setAreas([]);
            setAreaNextOffset(null);
            throw err;
          })
      );
    }

    if (canViewDepartments) {
      tasks.push(
        api<{ departments: Dept[]; summary: DeptSummary; nextOffset: number | null;recentActivities?:{action:string;departmentName:string;recordedAt:string}[] }>("departments"+(appliedDeptQuery?"?"+appliedDeptQuery:""))
          .then((res) => {
            setDepartments(res.departments);
            if(!appliedDeptQuery)setDeptOptions(res.departments);
            setDeptSummary(res.summary);setRecentDeptActivities(res.recentActivities??[]);
            setDeptNextOffset(res.nextOffset);
          })
          .catch((err) => {
            setDepartments([]);
            if(!appliedDeptQuery)setDeptOptions([]);
            setDeptSummary(null);setRecentDeptActivities([]);
            setDeptNextOffset(null);
            throw err;
          })
      );
    }

    if(canViewDepartments&&appliedDeptQuery){
      tasks.push(api<{departments:Dept[]}>("departments").then(x=>setDeptOptions(x.departments)).catch(()=>setDeptOptions([])));
    }
    if (canAssignDepartments) {
      tasks.push(
        api<{ options: Officeholder[] }>("officeholders/options")
          .then((res) => setOfficeholders(res.options))
          .catch(() => setOfficeholders([]))
      );
    }

    const results = await Promise.allSettled(tasks);
    if (results.some((r) => r.status === "rejected")) {
      setError("Some Foundation information could not be verified. Tap refresh to retry.");
    }
    setLoading(false);
  }, [api, canViewProfile, canViewGeography, canViewDepartments, canAssignDepartments,appliedDeptQuery,deptFilterRequest]);

  useEffect(() => {
    void reload();
  }, [reload]);

  useEffect(()=>{
    setDetailRecord(null);setDepartmentChildren([]);setMoreDepartmentChildren(false);setDepartmentQr([]);
    if(!focusedDeptRef||!canViewDepartments)return;
    let active=true;
    void api<DepartmentDetail>("departments/"+encodeURIComponent(focusedDeptRef)).then(result=>{if(active){setDetailRecord(result.department);setDepartmentQr(result.qrMatrix??[]);setDepartmentChildren(result.subdepartments);setMoreDepartmentChildren(result.moreSubdepartments);}}).catch(()=>{if(active)setError("Department information cannot be verified.");});
    return ()=>{active=false;};
  },[focusedDeptRef,api,canViewDepartments,participantRevision]);

  // Load participants for focused department
  useEffect(() => {
    if (!focusedDeptRef || !canViewDepartments) {
      setParticipants([]);
      return;
    }
    let alive = true;
    setParticipantsReadyFor(null);setParticipants([]);
    void api<{ participants: Participant[] }>(
      "departments/" + encodeURIComponent(focusedDeptRef) + "/participants"
    )
      .then((res) => {
        if (alive) {setParticipants(res.participants);setParticipantsReadyFor(focusedDeptRef);}
      })
      .catch(() => {
        if (alive) {
          setParticipants([]);
          setError("Officeholder history cannot be verified.");
        }
      });
    return () => {
      alive = false;
    };
  }, [focusedDeptRef, api, canViewDepartments,participantRevision]);

  // Mutations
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
      const res = await api<{ status: string }>(
        "changes/" + pending.action + "/" + pending.requestKey
      );
      if (res.status === "CONFIRMED") {
        setPending(null);
        setNotice("Your previous change is confirmed.");
        if(pending.action==="DEPARTMENT_CREATE"||pending.action==="DEPARTMENT_UPDATE"||pending.action==="DEPARTMENT_DRAFT_SAVE"){resetDeptForm();setDeptModalOpen(false);}
        if(pending.action==="PARTICIPANT_ADD"||pending.action==="PARTICIPANT_END")setParticipantRevision(x=>x+1);
        await reload();
      } else {
        setNotice("Not confirmed yet. You may retry the original request.");
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Confirmation is unavailable.");
    } finally {
      setBusy(false);
    }
  }

  async function downloadPage(kind: "AREAS" | "DEPARTMENTS") {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const data = await api<{ csv: string; count: number; nextOffset: number | null }>(
        "export?kind=" + kind
      );
      Alert.alert(
        "Foundation Verified Export",
        `Exported ${data.count} verified ${kind.toLowerCase()} records.`
      );
      setNotice(`Exported verified ${kind.toLowerCase()} records.`);
    } catch {
      setError("Cannot confirm the Foundation export. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function send(write: Pending) {
    setBusy(true);
    setNotice("");
    setError("");
    setPending(write);
    try {
      await api<{ status: string }>(write.url, write.method, write.body,write.action==="PROJECT_DEPARTMENT_CHANGE"?"/api/v1/projects/":"/api/foundation-structure/");
      setPending(null);
      setNotice("Change confirmed successfully.");
      if (write.action === "AREA_CREATE" || write.action === "AREA_UPDATE") {
        resetAreaForm();
        setGeoMode("LIST");
      }
      if (write.action === "DEPARTMENT_CREATE" || write.action === "DEPARTMENT_UPDATE" || write.action === "DEPARTMENT_DRAFT_SAVE") {
        resetDeptForm();
        setDeptModalOpen(false);
      }
      if (write.action === "PARTICIPANT_ADD") {
        setParticipantAccount("");
        setParticipantRole("");
      }
      if(write.action==="PARTICIPANT_ADD"||write.action==="PARTICIPANT_END")setParticipantRevision(x=>x+1);
      await reload();
    } catch (e) {
      setError(e instanceof Error ? e.message : "The operation cannot be confirmed.");
      const status=e&&typeof e==="object"&&"status" in e?Number(e.status):503;
      if([400,401,403,404,409,429].includes(status))setPending(null);
    } finally {
      setBusy(false);
    }
  }

  function save(method: "POST" | "PATCH", url: string, action: string, data: Record<string, unknown>) {
    if (pending || busy) return;
    const requestKey = Crypto.randomUUID();
    void send({ method, url, action, requestKey, body: { ...data, requestKey } });
  }

  // Profile save
  function handleSaveProfile() {
    save("PATCH", "profile", "PROFILE_SAVE", {
      legalName,
      officialContact,
      postalAddress,
      registrationRef: registrationRef || null,
      registrationAuthority: registrationAuthority || null,
      registrationDate: registrationDate || null,
      expectedVersion: profile?.version ?? 0
    });
  }

  // Geography helpers
  const eligibleParents = useMemo(() => {
    return areas.filter(
      (x) => parentLevels[areaLevel]?.includes(x.level) && x.status === "ACTIVE" && x.areaRef !== areaRef
    );
  }, [areas, areaLevel, areaRef]);

  const visibleAreas = useMemo(() => {
    return areas.filter((x) => x.name.toLowerCase().includes(geoSearch.toLowerCase()));
  }, [areas, geoSearch]);

  function resetAreaForm() {
    setAreaRef(null);
    setAreaName("");
    setAreaLevel("STATE");
    setAreaParent("");
    setAreaCode("");
    setAreaStatus("ACTIVE");
    setAreaVersion(0);
  }

  function editArea(item: Area) {
    setAreaRef(item.areaRef);
    setAreaName(item.name);
    setAreaLevel(item.level);
    setAreaParent(item.parentRef ?? "");
    setAreaCode(item.code ?? "");
    setAreaStatus(item.status);
    setAreaVersion(item.version);
    setGeoMode("FORM");
  }

  function handleSaveArea() {
    const body = {
      name: areaName,
      level: areaLevel,
      parentRef: areaParent || null,
      code: areaCode || null,
      ...(areaRef ? { status: areaStatus, expectedVersion: areaVersion } : {})
    };
    save(
      areaRef ? "PATCH" : "POST",
      areaRef ? "geography/" + areaRef : "geography",
      areaRef ? "AREA_UPDATE" : "AREA_CREATE",
      body
    );
  }

  async function loadMoreAreas() {
    if (areaNextOffset === null || busy) return;
    setBusy(true);
    try {
      const next = await api<{ areas: Area[]; nextOffset: number | null }>(
        "geography?offset=" + areaNextOffset
      );
      setAreas((prev) => {
        const prior = new Set(prev.map((x) => x.areaRef));
        return [...prev, ...next.areas.filter((x) => !prior.has(x.areaRef))];
      });
      setAreaNextOffset(next.nextOffset);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Additional areas could not be loaded.");
    } finally {
      setBusy(false);
    }
  }

  // Departments helpers
  const visibleDepartments=departments;
  function applyDeptFilters(kind=deptKindFilter,status=deptStatusFilter){
    setAppliedDeptQuery(departmentQuery(deptSearch,kind,status,deptParentFilter,deptHeadFilter,deptOpeningFrom,deptOpeningTo,deptAreaFilter));
    setFocusedDeptRef(null);setDeptFilterRequest(x=>x+1);
  }
  function resetDeptFilters(){
    setDeptSearch("");setDeptKindFilter("ALL");setDeptStatusFilter("ALL");setDeptParentFilter("ALL");setDeptHeadFilter("ALL");setDeptOpeningFrom("");setDeptOpeningTo("");setDeptAreaFilter("ALL");setAppliedDeptQuery("");setFocusedDeptRef(null);setDeptFilterRequest(x=>x+1);
  }
  const focusedDept = detailRecord?.departmentRef===focusedDeptRef?detailRecord:null;

  function resetDeptForm() {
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
  }

  function resumeDepartmentDraft(d:DepartmentDraftItem){
    setDraftRef(d.draftRef);setDeptRef(null);setDeptVersion(d.version);setDeptName(d.payload.name);setDeptKind(d.payload.kind);setDeptDescription(d.payload.description);setDeptArea(d.payload.geographyRef??"");setDeptParent(d.payload.parentRef??"");setDeptHead(d.payload.headRef??"");setDeptOpening(d.payload.openingDate??"");setDeptActive(true);setDeptModalOpen(true);
  }
  function editDept(x: Dept) {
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
    setDeptModalOpen(true);
  }

  function handleSaveDept() {
    const body = {
      name: deptName,
      kind: deptKind,
      description: deptDescription,
      openingDate: deptOpening || null,
      geographyRef: deptArea || null,
      parentRef: deptParent || null,
      headAccountRef: deptHead || null,
      ...(deptRef ? { expectedVersion: deptVersion, active: deptActive } : draftRef?{expectedVersion:deptVersion}:{})
    };
    save(
      deptRef||draftRef ? "PATCH" : "POST",
      deptRef ? "departments/" + deptRef : draftRef?"department-drafts/"+draftRef:"department-drafts",
      deptRef ? "DEPARTMENT_UPDATE" : "DEPARTMENT_DRAFT_SAVE",
      body
    );
  }

  async function loadMoreDepartments() {
    if (deptNextOffset === null || busy) return;
    setBusy(true);
    try {
      const data = await api<{ departments: Dept[]; nextOffset: number | null }>(
        "departments?offset=" + deptNextOffset+(appliedDeptQuery?"&"+appliedDeptQuery:"")
      );
      setDepartments((prev) => {
        const seen = new Set(prev.map((x) => x.departmentRef));
        return [...prev, ...data.departments.filter((x) => !seen.has(x.departmentRef))];
      });
      if(!appliedDeptQuery)setDeptOptions(previous=>Array.from(new Map([...previous,...data.departments].map(d=>[d.departmentRef,d])).values()));
      setDeptNextOffset(data.nextOffset);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Additional departments could not be loaded.");
    } finally {
      setBusy(false);
    }
  }

  // History helper
  async function showHistory(kind: "PROFILE" | "AREA" | "DEPARTMENT" | "PARTICIPANT", ref: string, title: string) {
    setBusy(true);
    try {
      const res = await api<{ events: HistoryEvent[] }>(
        "history/" + kind + "/" + encodeURIComponent(ref)
      );
      setHistoryTitle(title);
      setHistoryEvents(res.events);
      setHistoryModalOpen(true);
    } catch {
      setError("This Foundation history cannot be verified.");
    } finally {
      setBusy(false);
    }
  }

  // Officeholders search
  async function findEligibleOfficeholders() {
    if (busy || !canAssignDepartments) return;
    setBusy(true);
    try {
      const res = await api<{ options: Officeholder[] }>(
        "officeholders/options?search=" + encodeURIComponent(officeholderSearch.trim())
      );
      setOfficeholders(res.options);
      if (res.options.length === 0) setNotice("No eligible staff account matched. Try another name.");
    } catch (e) {
      setOfficeholders([]);
      setError(e instanceof Error ? e.message : "Eligible staff accounts cannot be verified.");
    } finally {
      setBusy(false);
    }
  }

  if(budgetWorkspace&&can("finance.budgets.view"))return <FinanceNativeBudgets token={token} canManage={can("finance.budgets.manage")} initialProjectRef={budgetWorkspace.projectRef} onExpired={onExpired} onExit={exitBudgetWorkspace}/>;
  return (
    <SafeAreaView style={styles.safeArea} edges={["top", "bottom"]}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        {/* Top Header Bar */}
        <View style={styles.topBar}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Back"
            style={styles.arrowBackButton}
            onPress={onExit}
          >
            <IconArrowLeft size={22} color="#0F172A" />
          </Pressable>

          <View style={styles.topBarTextWrap}>
            <View style={styles.topBarTitleRow}>
              <IconShieldCheck size={20} color="#2563EB" />
              <Text style={styles.topBarTitle} numberOfLines={1}>
                Foundation Structure
              </Text>
            </View>
            <Text style={styles.topBarSubtitle} numberOfLines={1}>
              Official profile, geography, departments & committees
            </Text>
          </View>

          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Refresh records"
            style={styles.refreshButton}
            onPress={() => void reload()}
            disabled={loading || busy}
          >
            <IconRefresh size={18} color="#475569" />
          </Pressable>
        </View>

        {/* Tab Switcher */}
        <View style={styles.tabBar}>
          {canViewProfile && (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === "PROFILE" }}
              style={[styles.tabButton, tab === "PROFILE" && styles.tabButtonActive]}
              onPress={() => {
                setTab("PROFILE");
                setError("");
              }}
            >
              <IconBuilding size={16} color={tab === "PROFILE" ? "#FFFFFF" : "#64748B"} />
              <Text style={[styles.tabButtonText, tab === "PROFILE" && styles.tabButtonTextActive]}>
                Profile
              </Text>
            </Pressable>
          )}

          {canViewGeography && (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === "GEOGRAPHY" }}
              style={[styles.tabButton, tab === "GEOGRAPHY" && styles.tabButtonActive]}
              onPress={() => {
                setTab("GEOGRAPHY");
                setError("");
              }}
            >
              <IconMapPin size={16} color={tab === "GEOGRAPHY" ? "#FFFFFF" : "#64748B"} />
              <Text style={[styles.tabButtonText, tab === "GEOGRAPHY" && styles.tabButtonTextActive]}>
                Geography
              </Text>
            </Pressable>
          )}

          {canViewDepartments && (
            <Pressable
              accessibilityRole="tab"
              accessibilityState={{ selected: tab === "DEPARTMENTS" }}
              style={[styles.tabButton, tab === "DEPARTMENTS" && styles.tabButtonActive]}
              onPress={() => {
                setTab("DEPARTMENTS");
                setError("");
              }}
            >
              <IconLayers size={16} color={tab === "DEPARTMENTS" ? "#FFFFFF" : "#64748B"} />
              <Text style={[styles.tabButtonText, tab === "DEPARTMENTS" && styles.tabButtonTextActive]}>
                Departments
              </Text>
            </Pressable>
          )}
        </View>

        {/* Status / Alert Banners */}
        {loading && (
          <View style={styles.loadingBanner}>
            <ActivityIndicator size="small" color="#2563EB" />
            <Text style={styles.loadingText}>Checking Foundation records…</Text>
          </View>
        )}
        {notice !== "" && (
          <View style={styles.noticeBanner}>
            <IconCheckCircle size={16} color="#15803D" />
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        )}
        {error !== "" && (
          <View style={styles.errorBanner}>
            <IconXCircle size={16} color="#B91C1C" />
            <Text style={styles.errorText}>{error}</Text>
          </View>
        )}
        {pending && (
          <View style={styles.pendingBanner}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <IconClock size={16} color="#B45309" />
              <Text style={styles.pendingText}>
                The previous save is not confirmed. Do not submit a different request yet.
              </Text>
            </View>
            <View style={{ flexDirection: "row", gap: 8, marginTop: 8 }}>
              <Pressable
                style={[styles.itemSmallButton, { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }]}
                disabled={busy}
                onPress={() => void checkPending()}
              >
                <Text style={[styles.itemSmallButtonText, { color: "#2563EB" }]}>Check request</Text>
              </Pressable>
              <Pressable
                style={styles.itemSmallButton}
                disabled={busy}
                onPress={() => void send(pending)}
              >
                <Text style={styles.itemSmallButtonText}>Retry same request</Text>
              </Pressable>
            </View>
          </View>
        )}

        {/* TAB 1: PROFILE */}
        {tab === "PROFILE" && canViewProfile && (
          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardHeaderIconWrap}>
                  <IconBuilding size={20} color="#2563EB" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>Official Foundation profile</Text>
                  <Text style={styles.cardSubtitle}>
                    Private records; publication is controlled separately.
                  </Text>
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Legal Foundation name</Text>
                <View style={styles.inputWrap}>
                  <TextInput
                    style={styles.input}
                    value={legalName}
                    onChangeText={setLegalName}
                    placeholder="CareGanga Health"
                    placeholderTextColor="#94A3B8"
                    editable={canManageProfile && !busy}
                  />
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Official contact</Text>
                <View style={styles.inputWrap}>
                  <TextInput
                    style={styles.input}
                    value={officialContact}
                    onChangeText={setOfficialContact}
                    placeholder="Phone number or official contact"
                    placeholderTextColor="#94A3B8"
                    editable={canManageProfile && !busy}
                  />
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Postal address</Text>
                <View style={styles.textareaWrap}>
                  <TextInput
                    style={styles.textarea}
                    value={postalAddress}
                    onChangeText={setPostalAddress}
                    placeholder="Registered headquarter or official address"
                    placeholderTextColor="#94A3B8"
                    multiline
                    numberOfLines={3}
                    editable={canManageProfile && !busy}
                  />
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Registration reference</Text>
                <View style={styles.inputWrap}>
                  <TextInput
                    style={styles.input}
                    value={registrationRef}
                    onChangeText={setRegistrationRef}
                    placeholder="Trust / Society / Section 8 reference"
                    placeholderTextColor="#94A3B8"
                    editable={canManageProfile && !busy}
                  />
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Registration authority</Text>
                <View style={styles.inputWrap}>
                  <TextInput
                    style={styles.input}
                    value={registrationAuthority}
                    onChangeText={setRegistrationAuthority}
                    placeholder="Registrar of Societies / MCA"
                    placeholderTextColor="#94A3B8"
                    editable={canManageProfile && !busy}
                  />
                </View>
              </View>

              <View style={styles.formGroup}>
                <Text style={styles.formLabel}>Registration date (YYYY-MM-DD)</Text>
                <View style={styles.inputWrap}>
                  <TextInput
                    style={styles.input}
                    value={registrationDate}
                    onChangeText={setRegistrationDate}
                    placeholder="2026-11-18"
                    placeholderTextColor="#94A3B8"
                    editable={canManageProfile && !busy}
                  />
                </View>
              </View>

              {profile && (
                <Text style={styles.metaTimestamp}>
                  Last verified update: {new Date(profile.updatedAt).toLocaleDateString()}
                </Text>
              )}

              <View style={styles.actionRow}>
                {profile && (
                  <Pressable
                    style={styles.secondaryButton}
                    onPress={() => void showHistory("PROFILE", "self", "Foundation Profile")}
                    disabled={busy}
                  >
                    <IconClock size={16} color="#334155" />
                    <Text style={styles.secondaryButtonText}>View history</Text>
                  </Pressable>
                )}

                {canManageProfile && (
                  <Pressable
                    style={[styles.primaryButton, busy && styles.buttonDisabled]}
                    onPress={handleSaveProfile}
                    disabled={busy}
                  >
                    <IconShieldCheck size={18} color="#FFFFFF" />
                    <Text style={styles.primaryButtonText}>Save official profile</Text>
                  </Pressable>
                )}
              </View>
            </View>
          </ScrollView>
        )}

        {/* TAB 2: GEOGRAPHY */}
        {tab === "GEOGRAPHY" && canViewGeography && (
          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Top Toggle: List vs Add Area */}
            <View style={styles.subModeRow}>
              <Pressable
                style={[styles.subModePill, geoMode === "LIST" && styles.subModePillActive]}
                onPress={() => setGeoMode("LIST")}
              >
                <Text
                  style={[
                    styles.subModePillText,
                    geoMode === "LIST" && styles.subModePillTextActive
                  ]}
                >
                  Areas List ({visibleAreas.length})
                </Text>
              </Pressable>

              {canManageGeography && (
                <Pressable
                  style={[styles.subModePill, geoMode === "FORM" && styles.subModePillActive]}
                  onPress={() => {
                    resetAreaForm();
                    setGeoMode("FORM");
                  }}
                >
                  <IconPlusCircle size={15} color={geoMode === "FORM" ? "#FFFFFF" : "#2563EB"} />
                  <Text
                    style={[
                      styles.subModePillText,
                      geoMode === "FORM" && styles.subModePillTextActive
                    ]}
                  >
                    {areaRef ? "Edit Area" : "+ Add Area"}
                  </Text>
                </Pressable>
              )}
            </View>

            {geoMode === "LIST" ? (
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.cardHeaderIconWrap}>
                    <IconMapPin size={20} color="#2563EB" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>State, district & local areas</Text>
                    <Text style={styles.cardSubtitle}>
                      Only real Foundation geography records are listed.
                    </Text>
                  </View>
                </View>

                {/* Search Box */}
                <View style={styles.searchBox}>
                  <IconSearch size={16} color="#94A3B8" />
                  <TextInput
                    style={styles.searchInput}
                    value={geoSearch}
                    onChangeText={setGeoSearch}
                    placeholder="Search areas by name..."
                    placeholderTextColor="#94A3B8"
                  />
                </View>

                {/* Areas List */}
                <View style={styles.itemsList}>
                  {visibleAreas.map((item) => (
                    <View key={item.areaRef} style={styles.listItemCard}>
                      <View style={styles.listItemTopRow}>
                        <Text style={styles.listItemName}>{item.name}</Text>
                        <View style={[styles.levelBadge, getLevelBadgeStyle(item.level)]}>
                          <Text style={[styles.levelBadgeText, getLevelBadgeTextStyle(item.level)]}>
                            {item.level.toLowerCase()}
                          </Text>
                        </View>
                      </View>

                      <View style={styles.listItemMetaRow}>
                        <Text style={styles.listItemMetaText}>
                          Parent:{" "}
                          <Text style={{ fontWeight: "600", color: "#1E293B" }}>
                            {areas.find((a) => a.areaRef === item.parentRef)?.name ?? "Foundation"}
                          </Text>
                        </Text>

                        <View
                          style={[
                            styles.statusBadge,
                            item.status === "ACTIVE"
                              ? styles.statusBadgeActive
                              : styles.statusBadgeInactive
                          ]}
                        >
                          {item.status === "ACTIVE" ? (
                            <IconCheckCircle size={12} color="#15803D" />
                          ) : (
                            <IconXCircle size={12} color="#64748B" />
                          )}
                          <Text
                            style={[
                              styles.statusBadgeText,
                              item.status === "ACTIVE"
                                ? styles.statusBadgeTextActive
                                : styles.statusBadgeTextInactive
                            ]}
                          >
                            {item.status}
                          </Text>
                        </View>
                      </View>

                      {/* Action buttons */}
                      <View style={styles.itemActionRow}>
                        {canManageGeography && (
                          <Pressable
                            style={styles.itemSmallButton}
                            onPress={() => editArea(item)}
                          >
                            <IconPencil size={13} color="#334155" />
                            <Text style={styles.itemSmallButtonText}>Edit</Text>
                          </Pressable>
                        )}
                        <Pressable
                          style={styles.itemSmallButton}
                          onPress={() => void showHistory("AREA", item.areaRef, item.name)}
                        >
                          <IconClock size={13} color="#334155" />
                          <Text style={styles.itemSmallButtonText}>History</Text>
                        </Pressable>
                      </View>
                    </View>
                  ))}

                  {visibleAreas.length === 0 && (
                    <Text style={styles.emptyText}>No recorded areas match the search filter.</Text>
                  )}
                </View>

                <View style={{ flexDirection: "row", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                  {areaNextOffset !== null && (
                    <Pressable
                      style={[styles.secondaryButton, { flex: 1 }]}
                      onPress={() => void loadMoreAreas()}
                      disabled={busy}
                    >
                      <Text style={styles.secondaryButtonText}>Load more</Text>
                    </Pressable>
                  )}
                  <Pressable
                    style={[styles.secondaryButton, { flex: 1 }]}
                    onPress={() => void downloadPage("AREAS")}
                    disabled={busy}
                  >
                    <IconDownload size={14} color="#334155" />
                    <Text style={styles.secondaryButtonText}>Download areas CSV</Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              /* Add/Edit Geography Form */
              <View style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.cardHeaderIconWrap}>
                    <IconMapPin size={20} color="#2563EB" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.cardTitle}>
                      {areaRef ? "Edit geography area" : "Add real geography"}
                    </Text>
                    <Text style={styles.cardSubtitle}>
                      Configure hierarchical area under Foundation scope
                    </Text>
                  </View>
                </View>

                <View style={styles.formGroup}>
                  <NativeCustomDropdown
                    label="Level"
                    value={areaLevel}
                    disabled={Boolean(areaRef) || busy}
                    onChange={(val) => {
                      setAreaLevel(val);
                      setAreaParent("");
                    }}
                    options={levels.map((l) => ({
                      value: l,
                      label: l.toLowerCase()
                    }))}
                  />
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>Area name</Text>
                  <View style={styles.inputWrap}>
                    <TextInput
                      style={styles.input}
                      value={areaName}
                      onChangeText={setAreaName}
                      placeholder="e.g. Uttar Pradesh, Varanasi, Kashi Vidyapeeth"
                      placeholderTextColor="#94A3B8"
                      editable={!busy}
                    />
                  </View>
                </View>

                {areaLevel !== "STATE" && (
                  <View style={styles.formGroup}>
                    <NativeCustomDropdown
                      label="Parent location"
                      value={areaParent}
                      disabled={busy}
                      placeholder="Choose existing parent"
                      searchable
                      onChange={(val) => setAreaParent(val)}
                      options={eligibleParents.map((a) => ({
                        value: a.areaRef,
                        label: `${a.name} · ${a.level.toLowerCase()}`
                      }))}
                    />
                  </View>
                )}

                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>Local code (optional)</Text>
                  <View style={styles.inputWrap}>
                    <TextInput
                      style={styles.input}
                      value={areaCode}
                      onChangeText={setAreaCode}
                      placeholder="e.g. UP, VAR, KVP"
                      placeholderTextColor="#94A3B8"
                      editable={!busy}
                    />
                  </View>
                </View>

                {areaRef && (
                  <View style={styles.formGroup}>
                    <NativeCustomDropdown
                      label="Status"
                      value={areaStatus}
                      disabled={busy}
                      onChange={(val) => setAreaStatus(val)}
                      options={[
                        { value: "ACTIVE", label: "Active" },
                        { value: "INACTIVE", label: "Inactive" }
                      ]}
                    />
                  </View>
                )}

                <View style={styles.actionRow}>
                  <Pressable
                    style={styles.secondaryButton}
                    onPress={() => {
                      resetAreaForm();
                      setGeoMode("LIST");
                    }}
                  >
                    <Text style={styles.secondaryButtonText}>Cancel</Text>
                  </Pressable>

                  <Pressable
                    style={[styles.primaryButton, (!areaName.trim() || busy) && styles.buttonDisabled]}
                    onPress={handleSaveArea}
                    disabled={!areaName.trim() || busy}
                  >
                    <Text style={styles.primaryButtonText}>
                      {areaRef ? "Save changes" : "Add area"}
                    </Text>
                  </Pressable>
                </View>
              </View>
            )}
          </ScrollView>
        )}

        {/* TAB 3: DEPARTMENTS & COMMITTEES */}
        {tab === "DEPARTMENTS" && canViewDepartments && (
          <ScrollView
            style={styles.scrollArea}
            contentContainerStyle={styles.scrollContent}
            keyboardShouldPersistTaps="handled"
          >
            {/* Source-backed department metrics */}
            {deptSummary && (
              <View style={styles.kpiGrid}>
                <View style={styles.kpiCard}>
                  <View style={[styles.kpiIconWrap, { backgroundColor: "#EFF6FF" }]}>
                    <IconLayers size={20} color="#2563EB" />
                  </View>
                  <View>
                    <Text style={styles.kpiLabel}>Total records</Text>
                    <Text style={styles.kpiValue}>{deptSummary.total}</Text>
                  </View>
                </View>

                <View style={styles.kpiCard}>
                  <View style={[styles.kpiIconWrap, { backgroundColor: "#DCFCE7" }]}>
                    <IconCheckCircle size={20} color="#16A34A" />
                  </View>
                  <View>
                    <Text style={styles.kpiLabel}>Active</Text>
                    <Text style={styles.kpiValue}>{deptSummary.active}</Text>
                  </View>
                </View>

                <View style={styles.kpiCard}>
                  <View style={[styles.kpiIconWrap, { backgroundColor: "#FEF3C7" }]}>
                    <IconXCircle size={20} color="#D97706" />
                  </View>
                  <View>
                    <Text style={styles.kpiLabel}>Inactive</Text>
                    <Text style={styles.kpiValue}>{deptSummary.inactive}</Text>
                  </View>
                </View>

                <View style={styles.kpiCard}>
                  <View style={[styles.kpiIconWrap, { backgroundColor: "#F3E8FF" }]}>
                    <IconUsers size={20} color="#9333EA" />
                  </View>
                  <View>
                    <Text style={styles.kpiLabel}>Total committees</Text>
                    <Text style={styles.kpiValue}>{deptSummary.committees}</Text>
                  </View>
                </View>
                <View style={styles.kpiCard}>
                  <View style={[styles.kpiIconWrap, { backgroundColor: "#DCFCE7" }]}>
                    <IconUsers size={20} color="#15803D" />
                  </View>
                  <View>
                    <Text style={styles.kpiLabel}>Total staff assigned</Text>
                    <Text style={styles.kpiValue}>{deptSummary.staffCount ?? "—"}</Text>
                  </View>
                </View>
                <View style={styles.kpiCard}><View style={[styles.kpiIconWrap,{backgroundColor:"#FCE7F3"}]}><IconUsers size={20} color="#BE185D"/></View><View><Text style={styles.kpiLabel}>Total volunteers</Text><Text style={styles.kpiValue}>{deptSummary.volunteerCount??"—"}</Text></View></View>
              </View>
            )}
            {deptSummary&&<View style={styles.card}><Text style={styles.cardTitle}>Department Overview</Text><View style={{flexDirection:"row",height:12,borderRadius:6,overflow:"hidden",backgroundColor:"#e2e8f0",marginVertical:8}}>{deptSummary.active>0&&<View style={{backgroundColor:"#16a34a",flex:deptSummary.active}}/>}{deptSummary.inactive>0&&<View style={{backgroundColor:"#f59e0b",flex:deptSummary.inactive}}/>}</View><Text style={styles.listItemMetaText}>{deptSummary.active} active · {deptSummary.inactive} inactive</Text>
             <Text style={styles.cardTitle}>Department Types</Text><Text style={styles.listItemMetaText}>{deptSummary.total-deptSummary.committees} departments · {deptSummary.committees} committees</Text>
             <Text style={styles.cardTitle}>Top Departments (by Staff)</Text>{deptSummary.topDepartments?.length?deptSummary.topDepartments.map(d=><View key={d.departmentRef} style={{gap:4}}><Text style={styles.listItemMetaText}>{d.name} · {d.staffCount} staff</Text><View style={{height:6,backgroundColor:"#e2e8f0",borderRadius:3,overflow:"hidden"}}><View style={{height:6,backgroundColor:"#4f46e5",width:(100*d.staffCount/Math.max(1,...(deptSummary.topDepartments??[]).map(v=>v.staffCount)))+"%" as `${number}%`}}/></View></View>):<Text style={styles.listItemMetaText}>No department staffing records.</Text>}
             <Text style={styles.cardTitle}>Recent Activities</Text>{recentDeptActivities.length?recentDeptActivities.map((v,i)=><Text key={v.recordedAt+i} style={styles.listItemMetaText}>{v.departmentName} · {v.action.replace("DEPARTMENT_","").replaceAll("_"," ").toLowerCase()} · {new Date(v.recordedAt).toLocaleDateString("en-GB")}</Text>):<Text style={styles.listItemMetaText}>No recent department activities.</Text>}</View>}
            {/* Main Departments Card */}
            <View style={styles.card}>
              <View style={styles.cardHeader}>
                <View style={styles.cardHeaderIconWrap}>
                  <IconLayers size={20} color="#2563EB" />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.cardTitle}>Foundation departments & committees</Text>
                  <Text style={styles.cardSubtitle}>
                    Foundation-wide records only; branch management is separate.
                  </Text>
                </View>
              </View>

              {/* Add Button */}
              <NativeDepartmentDrafts key={participantRevision} blocked={busy||Boolean(pending)} canManage={canManageDepartments} canViewDocuments={can("documents.files.view")} canManageDocuments={can("documents.files.manage")} token={token} onExpired={onExpired} api={api} onEdit={resumeDepartmentDraft} onSave={(path,action,body)=>save("POST",path,action,body)}/>
              {canManageDepartments && (
                <Pressable
                  style={[styles.primaryButton, { alignSelf: "flex-start", marginBottom: 12 }]}
                  onPress={() => {
                    resetDeptForm();
                    setDeptModalOpen(true);
                  }}
                >
                  <IconPlusCircle size={16} color="#FFFFFF" />
                  <Text style={styles.primaryButtonText}>+ Add department / committee</Text>
                </Pressable>
              )}

              {/* Search and Filters */}
              <Pressable accessibilityRole="button" accessibilityState={{ expanded: deptFiltersOpen }} style={[styles.secondaryButton, {marginBottom: 12}]} onPress={() => setDeptFiltersOpen(!deptFiltersOpen)}>
                <Text style={styles.secondaryButtonText}>Advanced Search &amp; Filters · {deptFiltersOpen ? "Hide" : "Show"}</Text>
              </Pressable>
              {deptFiltersOpen && <>
              <View style={styles.searchBox}>
                <IconSearch size={16} color="#94A3B8" />
                <TextInput
                  style={styles.searchInput}
                  value={deptSearch}
                  onChangeText={setDeptSearch}
                  placeholder="Department name or code"
                  maxLength={80}
                  placeholderTextColor="#94A3B8"
                />
              </View>

              <View style={{ flexDirection: "row", gap: 10, marginBottom: 12 }}>
                <View style={{ flex: 1 }}>
                  <NativeCustomDropdown
                    value={deptKindFilter}
                    onChange={setDeptKindFilter}
                    options={[
                      { value: "ALL", label: "All types" },
                      { value: "DEPARTMENT", label: "Departments" },
                      { value: "COMMITTEE", label: "Committees" }
                    ]}
                  />
                </View>
                <View style={{ flex: 1 }}>
                  <NativeCustomDropdown
                    value={deptStatusFilter}
                    onChange={setDeptStatusFilter}
                    options={[
                      { value: "ALL", label: "All statuses" },
                      { value: "ACTIVE", label: "Active" },
                      { value: "INACTIVE", label: "Inactive" }
                    ]}
                  />
                </View>
              </View>

              <Text style={styles.listItemMetaText}>Parent department</Text>
              <NativeCustomDropdown value={deptParentFilter} onChange={setDeptParentFilter} options={[{ value: "ALL", label: "All departments" }, { value: "", label: "Organization root" }, ...deptOptions.map(d => ({value:d.departmentRef,label:d.name}))]} />
              <Text style={styles.listItemMetaText}>Managed by</Text>
              <NativeCustomDropdown value={deptHeadFilter} onChange={setDeptHeadFilter} options={[{value:"ALL",label:"All managers"},{value:"",label:"Unassigned"},...Array.from(new Map(deptOptions.filter(d => d.headAccountRef && d.headDisplayName).map(d => [d.headAccountRef!, d.headDisplayName!])).entries()).map(([value,label]) => ({value,label}))]} />
              {canViewGeography&&<NativeCustomDropdown label="Foundation area" value={deptAreaFilter} onChange={setDeptAreaFilter} options={[{value:"ALL",label:"All areas"},...areas.map(a=>({value:a.areaRef,label:a.name+" · "+a.level.toLowerCase()}))]} />}
              <Text style={styles.listItemMetaText}>Opening date from / to (YYYY-MM-DD)</Text>
              <View style={{flexDirection:"row",gap:8,marginVertical:8}}>
                <View style={[styles.searchBox,{flex:1}]}><TextInput accessibilityLabel="Opening date from" style={styles.searchInput} value={deptOpeningFrom} onChangeText={setDeptOpeningFrom} placeholder="YYYY-MM-DD" maxLength={10} /></View>
                <View style={[styles.searchBox,{flex:1}]}><TextInput accessibilityLabel="Opening date to" style={styles.searchInput} value={deptOpeningTo} onChangeText={setDeptOpeningTo} placeholder="YYYY-MM-DD" maxLength={10} /></View>
              </View>
              <Text style={styles.listItemMetaText}>Search matches all Foundation records. Parent and manager options show known directory entries.</Text>
              <View style={[styles.actionRow,{marginVertical:8}]}><Pressable accessibilityRole="button" disabled={busy||loading} style={styles.secondaryButton} onPress={resetDeptFilters}><Text style={styles.secondaryButtonText}>Reset filters</Text></Pressable><Pressable accessibilityRole="button" disabled={busy||loading||Boolean(deptOpeningFrom&&deptOpeningTo&&deptOpeningFrom>deptOpeningTo)} style={styles.primaryButton} onPress={()=>applyDeptFilters()}><Text style={styles.primaryButtonText}>Apply Filters</Text></Pressable></View>
              </>}
              <View style={{flexDirection:"row",flexWrap:"wrap",gap:6,marginBottom:12}}>
                {[{label:"All departments",kind:"ALL",status:"ALL"},{label:"Active",kind:"ALL",status:"ACTIVE"},{label:"Inactive",kind:"ALL",status:"INACTIVE"},{label:"Committees",kind:"COMMITTEE",status:"ALL"}].map(item => {
                  const selected = deptKindFilter === item.kind && deptStatusFilter === item.status;
                  return <Pressable key={item.label} accessibilityRole="button" accessibilityState={{selected}} style={[styles.itemSmallButton,selected && {backgroundColor:"#EEEBFF",borderColor:"#C7D2FE"}]} disabled={busy||loading} onPress={() => {setDeptKindFilter(item.kind);setDeptStatusFilter(item.status);applyDeptFilters(item.kind,item.status);}}><Text style={[styles.itemSmallButtonText,selected && {color:"#5138EE"}]}>{item.label}</Text></Pressable>;
                })}
              </View>
              {/* Departments List */}
              <View style={styles.itemsList}>
                {visibleDepartments.map((item) => (
                  <View key={item.departmentRef} style={styles.listItemCard}>
                    <View style={styles.listItemTopRow}>
                      <Text style={styles.listItemName}>{item.name}</Text>
                      <View
                        style={[
                          styles.levelBadge,
                          item.kind === "COMMITTEE"
                            ? { backgroundColor: "#F3E8FF" }
                            : { backgroundColor: "#EFF6FF" }
                        ]}
                      >
                        <Text
                          style={[
                            styles.levelBadgeText,
                            item.kind === "COMMITTEE"
                              ? { color: "#7C3AED" }
                              : { color: "#2563EB" }
                          ]}
                        >
                          {item.kind.toLowerCase()}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.listItemMetaRow}>
                      <Text style={styles.listItemMetaText}>
                        Head:{" "}
                        <Text style={{ fontWeight: "600", color: "#1E293B" }}>
                          {item.headDisplayName ??
                            (item.headAccountRef ? "Assigned account" : "Unassigned")}
                        </Text>
                      </Text>

                      <View
                        style={[
                          styles.statusBadge,
                          item.active ? styles.statusBadgeActive : styles.statusBadgeInactive
                        ]}
                      >
                        {item.active ? (
                          <IconCheckCircle size={12} color="#15803D" />
                        ) : (
                          <IconXCircle size={12} color="#64748B" />
                        )}
                        <Text
                          style={[
                            styles.statusBadgeText,
                            item.active ? styles.statusBadgeTextActive : styles.statusBadgeTextInactive
                          ]}
                        >
                          {item.active ? "Active" : "Inactive"}
                        </Text>
                      </View>
                    </View>

                    <Text style={[styles.listItemMetaText,{color:"#4f46e5"}]}>{item.departmentCode??"Code unavailable"}</Text>
                    {!!item.description && <Text style={styles.listItemMetaText}>{item.description}</Text>}
                    <Text style={styles.listItemMetaText}>Parent: {item.parentName ?? (item.parentRef ? "Parent assigned" : "Organization root")}</Text>
                    <Text style={styles.listItemMetaText}>Opening date: {item.openingDate ?? "—"}</Text>
                    <Text style={styles.listItemMetaText}>Staff: {item.staffCount ?? "—"} · Volunteers: {item.volunteerCount ?? "—"}</Text><Text style={styles.listItemMetaText}>Projects: {item.projectCount ?? "—"} · Branches: {item.branchCount ?? "—"}</Text>
                    {/* Action buttons */}
                    <View style={styles.itemActionRow}>
                      <Pressable
                        style={[styles.itemSmallButton, { backgroundColor: "#EFF6FF", borderColor: "#BFDBFE" }]}
                        onPress={() => {
                          setParticipantsReadyFor(null);setParticipants([]);setParticipantAccount("");setParticipantRole("");
                          setFocusedDeptRef(item.departmentRef);
                          setParticipantRevision(x=>x+1);
                          setOfficeholdersModalOpen(true);
                        }}
                      >
                        <IconUsers size={13} color="#2563EB" />
                        <Text style={[styles.itemSmallButtonText, { color: "#2563EB" }]}>
                          View
                        </Text>
                      </Pressable>

                      {canManageDepartments && (
                        <Pressable
                          style={styles.itemSmallButton}
                          onPress={() => editDept(item)}
                        >
                          <IconPencil size={13} color="#334155" />
                          <Text style={styles.itemSmallButtonText}>Edit</Text>
                        </Pressable>
                      )}

                      <Pressable
                        style={styles.itemSmallButton}
                        onPress={() => void showHistory("DEPARTMENT", item.departmentRef, item.name)}
                      >
                        <IconClock size={13} color="#334155" />
                        <Text style={styles.itemSmallButtonText}>History</Text>
                      </Pressable>
                    </View>
                  </View>
                ))}

                {visibleDepartments.length === 0 && (
                  <Text style={styles.emptyText}>No recorded departments match the filter.</Text>
                )}
              </View>

              <View style={{ flexDirection: "row", gap: 8, marginTop: 12, flexWrap: "wrap" }}>
                {deptNextOffset !== null && (
                  <Pressable
                    style={[styles.secondaryButton, { flex: 1 }]}
                    onPress={() => void loadMoreDepartments()}
                    disabled={busy}
                  >
                    <Text style={styles.secondaryButtonText}>Load more</Text>
                  </Pressable>
                )}
                <Pressable
                  style={[styles.secondaryButton, { flex: 1 }]}
                  onPress={() => void downloadPage("DEPARTMENTS")}
                  disabled={busy}
                >
                  <IconDownload size={14} color="#334155" />
                  <Text style={styles.secondaryButtonText}>Download departments CSV</Text>
                </Pressable>
              </View>
            </View>
          </ScrollView>
        )}

        {/* MODAL: Add / Edit Department */}
        <Modal
          visible={deptModalOpen}
          animationType="slide"
          transparent={false}
          onRequestClose={() => {if(!busy&&!pending)setDeptModalOpen(false);}}
        >
          <SafeAreaView style={{flex:1,backgroundColor:"#F8FAFC"}} edges={["top","bottom"]}>
            <View style={{flex:1,backgroundColor:"#FFFFFF"}}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle}>
                  {deptRef ? "Edit Department / Committee" : "Add New Department / Committee"}
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  disabled={busy||Boolean(pending)}
                  onPress={() => setDeptModalOpen(false)}
                >
                  <IconClose size={20} color="#64748B" />
                </Pressable>
              </View>

              <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ padding: 16 }}
                keyboardShouldPersistTaps="handled"
              >
                {error!==""&&<View style={styles.errorBanner}><Text style={styles.errorText}>{error}</Text></View>}
                {notice!==""&&<View style={styles.noticeBanner}><Text style={styles.noticeText}>{notice}</Text></View>}
                {pending&&<View style={styles.pendingBanner}><Text style={styles.pendingText}>The previous save is not confirmed.</Text><View style={styles.actionRow}><Pressable style={styles.secondaryButton} disabled={busy} onPress={()=>void checkPending()}><Text style={styles.secondaryButtonText}>Check request</Text></Pressable><Pressable style={styles.secondaryButton} disabled={busy} onPress={()=>void send(pending)}><Text style={styles.secondaryButtonText}>Retry original</Text></Pressable></View></View>}

                <View style={{backgroundColor:"#124b9c",padding:16,borderRadius:12,marginBottom:16}}><Text style={{color:"#fff",fontWeight:"700",fontSize:18}}>Department Information</Text><Text style={{color:"#e3efff",marginTop:4}}>Maintain department details, reporting hierarchy and head.</Text></View>
                <View style={styles.formGroup}><Text style={styles.formLabel}>Department code</Text><Text style={styles.listItemMetaText}>{deptRef?(focusedDept?.departmentRef===deptRef?focusedDept.departmentCode:departments.find(d=>d.departmentRef===deptRef)?.departmentCode)??"Unavailable":"Generated on creation"}</Text></View>
                <View style={styles.formGroup}>
                  <NativeCustomDropdown
                    label="Entity type"
                    value={deptKind}
                    disabled={busy}
                    onChange={setDeptKind}
                    options={[
                      { value: "DEPARTMENT", label: "Department" },
                      { value: "COMMITTEE", label: "Committee" }
                    ]}
                  />
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>Department / Committee Name *</Text>
                  <View style={styles.inputWrap}>
                    <TextInput
                      style={styles.input}
                      value={deptName}
                      onChangeText={setDeptName}
                      placeholder="Department or committee name"
                      placeholderTextColor="#94A3B8"
                      editable={!busy}
                    />
                  </View>
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>Description</Text>
                  <View style={styles.textareaWrap}>
                    <TextInput
                      style={styles.textarea}
                      value={deptDescription}
                      onChangeText={setDeptDescription}
                      placeholder="Brief purpose or charter"
                      placeholderTextColor="#94A3B8"
                      multiline
                      numberOfLines={3}
                      editable={!busy}
                    />
                  </View>
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.formLabel}>Opening date (YYYY-MM-DD)</Text>
                  <View style={styles.inputWrap}>
                    <TextInput
                      style={styles.input}
                      value={deptOpening}
                      onChangeText={setDeptOpening}
                      placeholder="YYYY-MM-DD"
                      placeholderTextColor="#94A3B8"
                      editable={!busy}
                    />
                  </View>
                </View>

                {canViewGeography && (
                  <View style={styles.formGroup}>
                    <NativeCustomDropdown
                      label="Foundation area (optional)"
                      value={deptArea}
                      disabled={busy}
                      placeholder="No specific area"
                      searchable
                      onChange={setDeptArea}
                      options={[
                        { value: "", label: "No specific area" },
                        ...areas
                          .filter((x) => x.status === "ACTIVE")
                          .map((x) => ({
                            value: x.areaRef,
                            label: `${x.name} · ${x.level.toLowerCase()}`
                          }))
                      ]}
                    />
                  </View>
                )}

                <View style={styles.formGroup}>
                  <NativeCustomDropdown
                    label="Parent department (optional)"
                    value={deptParent}
                    disabled={busy}
                    placeholder="Foundation top level"
                    searchable
                    onChange={setDeptParent}
                    options={[
                      { value: "", label: "Foundation top level" },
                      ...(deptParent&&!deptOptions.some(x=>x.departmentRef===deptParent)?[{value:deptParent,label:focusedDept?.parentName??"Previously assigned parent"}]:[]),
                      ...deptOptions
                        .filter((x) => x.active && x.departmentRef !== deptRef)
                        .map((x) => ({
                          value: x.departmentRef,
                          label: x.name
                        }))
                    ]}
                  />
                </View>

                {canAssignDepartments && (
                  <View style={styles.formGroup}>
                    <NativeCustomDropdown
                      label="Head officeholder (optional)"
                      value={deptHead}
                      disabled={busy}
                      placeholder="Unassigned"
                      searchable
                      onChange={setDeptHead}
                      options={[
                        { value: "", label: "Unassigned" },
                        ...(deptHead&&!officeholders.some(x=>x.value===deptHead)?[{value:deptHead,label:departments.find(x=>x.departmentRef===deptRef)?.headDisplayName??"Previously assigned account"}]:[]),
                        ...officeholders.map((x) => ({
                          value: x.value,
                          label: x.label
                        }))
                      ]}
                    />
                  </View>
                )}

                {deptRef && (
                  <View style={styles.formGroup}>
                    <NativeCustomDropdown
                      label="Status"
                      value={deptActive ? "ACTIVE" : "INACTIVE"}
                      disabled={busy}
                      onChange={(val) => setDeptActive(val === "ACTIVE")}
                      options={[
                        { value: "ACTIVE", label: "Active" },
                        { value: "INACTIVE", label: "Inactive" }
                      ]}
                    />
                  </View>
                )}

                <View style={[styles.actionRow, { marginTop: 16 }]}>
                  <Pressable
                    style={styles.secondaryButton}
                    onPress={() => setDeptModalOpen(false)}
                  >
                    <Text style={styles.secondaryButtonText}>Cancel</Text>
                  </Pressable>

                  <Pressable
                    style={[styles.primaryButton, (!deptName.trim() || busy || Boolean(pending)) && styles.buttonDisabled]}
                    onPress={handleSaveDept}
                    disabled={!deptName.trim() || busy || Boolean(pending)}
                  >
                    <Text style={styles.primaryButtonText}>
                      {deptRef ? "Save department" : "Save as Draft"}
                    </Text>
                  </Pressable>
                </View>
              </ScrollView>
            </View>
          </SafeAreaView>
        </Modal>

        {/* MODAL: Officeholders Sheet */}
        <Modal
          visible={officeholdersModalOpen}
          animationType="slide"
          transparent={false}
          onRequestClose={() => {if(!busy&&!pending)setOfficeholdersModalOpen(false);}}
        >
          <SafeAreaView style={{flex:1,backgroundColor:"#F8FAFC"}} edges={["top","bottom"]}>
            <View style={{flex:1,backgroundColor:"#FFFFFF"}}>
              <View style={styles.modalHeader}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.modalTitle} numberOfLines={1}>
                    {focusedDept?.name ?? "Department"}
                  </Text>
                  <Text style={styles.cardSubtitle}>
                    Department overview and Team & Roles
                  </Text>
                </View>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  disabled={busy||Boolean(pending)}
                  onPress={() => setOfficeholdersModalOpen(false)}
                >
                  <IconClose size={20} color="#64748B" />
                </Pressable>
              </View>

              <ScrollView
                style={{ flex: 1 }}
                contentContainerStyle={{ padding: 16 }}
                keyboardShouldPersistTaps="handled"
              >
                {error!==""&&<View style={styles.errorBanner}><Text style={styles.errorText}>{error}</Text></View>}
                {notice!==""&&<View style={styles.noticeBanner}><Text style={styles.noticeText}>{notice}</Text></View>}
                {pending&&<View style={styles.pendingBanner}><Text style={styles.pendingText}>The previous save is not confirmed.</Text><View style={styles.actionRow}><Pressable style={styles.secondaryButton} disabled={busy} onPress={()=>void checkPending()}><Text style={styles.secondaryButtonText}>Check request</Text></Pressable><Pressable style={styles.secondaryButton} disabled={busy} onPress={()=>void send(pending)}><Text style={styles.secondaryButtonText}>Retry original</Text></Pressable></View></View>}

                {!focusedDept&&<View style={styles.card}><Text style={styles.emptyText}>Department information is being checked or unavailable.</Text><Pressable style={styles.secondaryButton} disabled={busy} onPress={()=>setParticipantRevision(x=>x+1)}><Text style={styles.secondaryButtonText}>Refresh</Text></Pressable></View>}
                {focusedDept&&<View style={styles.card}>
                  <Text style={styles.cardTitle}>Department Information</Text>
                  <Text style={[styles.listItemMetaText,{color:"#4f46e5"}]}>{focusedDept.departmentCode??"Code unavailable"}</Text>
                  <NativeDepartmentQr matrix={departmentQr} code={focusedDept.departmentCode}/>
                  <Text style={styles.listItemMetaText}>{focusedDept.description||"No description recorded."}</Text>
                  <Text style={styles.listItemMetaText}>Entity type: {focusedDept.kind==="COMMITTEE"?"Committee":"Department"}</Text>
                  <Text style={styles.listItemMetaText}>Parent: {focusedDept.parentName??(focusedDept.parentRef?"Parent assigned":"Organization root")}</Text>
                  <Text style={styles.listItemMetaText}>Opening date: {focusedDept.openingDate??"Not recorded"}</Text>
                  <Text style={styles.listItemMetaText}>Status: {focusedDept.active?"Active":"Inactive"}</Text>
                  <Text style={styles.cardTitle}>Department Head</Text>
                  <Text style={styles.listItemMetaText}>{focusedDept.headDisplayName??(focusedDept.headAccountRef?"Previously assigned account":"Unassigned")}</Text>
                  <Text style={styles.cardTitle}>Assigned Officeholders: {focusedDept.assignedOfficeholders??"—"}</Text>
                  <View style={styles.actionRow}>
                    {canManageDepartments&&<Pressable style={styles.primaryButton} disabled={busy||Boolean(pending)} onPress={()=>{setOfficeholdersModalOpen(false);editDept(focusedDept);}}><Text style={styles.primaryButtonText}>Edit Department</Text></Pressable>}
                    <Pressable style={styles.secondaryButton} disabled={busy} onPress={()=>void showHistory("DEPARTMENT",focusedDept.departmentRef,focusedDept.name)}><Text style={styles.secondaryButtonText}>Activity Log</Text></Pressable>
                    <Pressable style={styles.secondaryButton} disabled={busy} onPress={()=>{setParticipantRevision(x=>x+1);void reload();}}><Text style={styles.secondaryButtonText}>Refresh</Text></Pressable>
                  </View>
                </View>}
                {focusedDept&&can("documents.files.view")&&<NativeProjectCoverPanel key={"documents-"+focusedDept.departmentRef} sourceKind="department" projectRef={focusedDept.departmentRef} version={focusedDept.version} token={token} onExpired={onExpired} canUpload={can("documents.files.manage")&&canManageDepartments&&focusedDept.active&&!busy&&!pending}/>}
                {focusedDept&&<NativeDepartmentApprovalHistory key={focusedDept.departmentRef} departmentRef={focusedDept.departmentRef} api={api}/>}
                {focusedDept&&<NativeDepartmentComments key={focusedDept.departmentRef} departmentRef={focusedDept.departmentRef} canManage={canManageDepartments} blocked={busy||Boolean(pending)} api={api} onAdd={message=>save("POST","departments/"+encodeURIComponent(focusedDept.departmentRef)+"/comments","DEPARTMENT_COMMENT_ADD",{message})}/>}
                {focusedDept&&can("projects.view")&&<NativeDepartmentProjects key={focusedDept.departmentRef} department={focusedDept} blocked={busy||Boolean(pending)} api={api} saveProject={(path,body)=>save("POST",path,"PROJECT_DEPARTMENT_CHANGE",body)} canViewBudgets={can("finance.budgets.view")} canManageBudgets={can("finance.budgets.manage")} openBudget={projectRef=>{if(!busy&&!pending)setBudgetWorkspace({projectRef});}}/>}
                {focusedDept&&<View style={styles.card}>
                  <Text style={styles.cardTitle}>Branches &amp; Units</Text><Text style={styles.formLabel}>Sub-departments</Text>
                  {departmentChildren.length===0?<Text style={styles.emptyText}>No sub-departments mapped.</Text>:departmentChildren.map(child=><Pressable key={child.departmentRef} accessibilityRole="button" style={styles.secondaryButton} disabled={busy||Boolean(pending)} onPress={()=>{setParticipantsReadyFor(null);setParticipants([]);setParticipantAccount("");setParticipantRole("");setFocusedDeptRef(child.departmentRef);}}><Text style={styles.secondaryButtonText}>{child.name} · {child.active?"Active":"Inactive"}</Text></Pressable>)}
                  {moreDepartmentChildren&&<Text style={styles.listItemMetaText}>First 100 sub-departments shown. Use directory parent filter for more.</Text>}
                  {can("foundation.branches.view")&&<NativeDepartmentBranchAssociations key={focusedDept.departmentRef} department={focusedDept} canManage={can("foundation.branches.manage")} blocked={busy||Boolean(pending)} saveBranch={(path,action,body)=>save("POST",path,action,body)} api={api}/>}
                </View>}
                <Text style={[styles.cardTitle,{marginBottom:8}]}>Team &amp; Roles</Text>
                {participantsReadyFor!==focusedDeptRef&&<Text style={styles.emptyText}>Checking officeholder records… If unavailable, refresh to retry.</Text>}
                {/* Participants List */}
                <View style={{ marginBottom: 16 }}>
                  {(focusedDept&&participantsReadyFor===focusedDeptRef?participants:[]).map((p) => (
                    <View key={p.participationRef} style={styles.participantItem}>
                      <View style={{ flex: 1 }}>
                        <Text style={styles.participantName}>
                          {p.displayName ?? "Assigned staff account"}
                        </Text>
                        <Text style={styles.participantRole}>{p.officeRole}</Text>
                        <View
                          style={[
                            styles.statusBadge,
                            p.activeUntil ? styles.statusBadgeInactive : styles.statusBadgeActive,
                            { alignSelf: "flex-start", marginTop: 4 }
                          ]}
                        >
                          <Text
                            style={[
                              styles.statusBadgeText,
                              p.activeUntil
                                ? styles.statusBadgeTextInactive
                                : styles.statusBadgeTextActive
                            ]}
                          >
                            {p.activeUntil ? "Former" : "Active"}
                          </Text>
                        </View>
                      </View>

                      <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
                        {!p.activeUntil && canAssignDepartments && (
                          <Pressable
                            style={styles.itemSmallButton}
                            disabled={busy}
                            onPress={() =>
                              save(
                                "POST",
                                "departments/" +
                                  focusedDeptRef +
                                  "/participants/" +
                                  p.participationRef +
                                  "/end",
                                "PARTICIPANT_END",
                                {}
                              )
                            }
                          >
                            <Text style={styles.itemSmallButtonText}>End</Text>
                          </Pressable>
                        )}
                        <Pressable
                          style={styles.itemSmallButton}
                          onPress={() =>
                            void showHistory("PARTICIPANT", p.participationRef, "Officeholder assignment")
                          }
                        >
                          <IconClock size={12} color="#334155" />
                        </Pressable>
                      </View>
                    </View>
                  ))}

                  {focusedDept&&participantsReadyFor===focusedDeptRef&&participants.length === 0 && (
                    <Text style={styles.emptyText}>No officeholders recorded for this record.</Text>
                  )}
                </View>

                {/* Assign New Officeholder */}
                {canAssignDepartments && focusedDept?.active && participantsReadyFor===focusedDeptRef && (
                  <View style={{ paddingTop: 12, borderTopWidth: 1, borderColor: "#E2E8F0" }}>
                    <Text style={[styles.cardTitle, { fontSize: 14, marginBottom: 8 }]}>
                      Assign new officeholder
                    </Text>

                    <View style={styles.formGroup}>
                      <NativeCustomDropdown
                        label="Eligible staff account"
                        value={participantAccount}
                        placeholder="Choose staff account"
                        searchable
                        onChange={setParticipantAccount}
                        options={officeholders.map((a) => ({
                          value: a.value,
                          label: a.label
                        }))}
                      />
                    </View>

                    <View style={styles.formGroup}>
                      <Text style={styles.formLabel}>Responsibility / Role</Text>
                      <View style={styles.inputWrap}>
                        <TextInput
                          style={styles.input}
                          value={participantRole}
                          onChangeText={setParticipantRole}
                          placeholder="Chairperson, Secretary, Coordinator…"
                          placeholderTextColor="#94A3B8"
                        />
                      </View>
                    </View>

                    <Pressable
                      style={[
                        styles.primaryButton,
                        (!participantAccount || !participantRole.trim() || busy) &&
                          styles.buttonDisabled
                      ]}
                      disabled={!participantAccount || !participantRole.trim() || busy}
                      onPress={() =>
                        save("POST", "departments/" + focusedDeptRef + "/participants", "PARTICIPANT_ADD", {
                          accountRef: participantAccount,
                          officeRole: participantRole
                        })
                      }
                    >
                      <IconShieldCheck size={16} color="#FFFFFF" />
                      <Text style={styles.primaryButtonText}>Assign officeholder</Text>
                    </Pressable>
                  </View>
                )}
              </ScrollView>
            </View>
          </SafeAreaView>
        </Modal>

        {/* MODAL: Audit Trail / History */}
        <Modal
          visible={historyModalOpen}
          animationType="fade"
          transparent
          onRequestClose={() => setHistoryModalOpen(false)}
        >
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <View style={styles.modalHeader}>
                <Text style={styles.modalTitle} numberOfLines={1}>
                  {historyTitle} — History
                </Text>
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel="Close"
                  onPress={() => setHistoryModalOpen(false)}
                >
                  <IconClose size={20} color="#64748B" />
                </Pressable>
              </View>

              <ScrollView
                style={{ maxHeight: 400 }}
                contentContainerStyle={{ padding: 16 }}
              >
                {historyEvents.map((evt, idx) => (
                  <View key={evt.action + "-" + evt.recordedAt + "-" + idx} style={styles.historyItem}>
                    <IconClock size={16} color="#64748B" />
                    <View style={{ flex: 1 }}>
                      <Text style={styles.historyAction}>
                        {evt.action.replaceAll("_", " ").toLowerCase()}
                      </Text>
                      <Text style={styles.historyMeta}>
                        Version {evt.version} · {new Date(evt.recordedAt).toLocaleString()}
                      </Text>
                    </View>
                  </View>
                ))}

                {historyEvents.length === 0 && (
                  <Text style={styles.emptyText}>No recorded changes found.</Text>
                )}
              </ScrollView>
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function getLevelBadgeStyle(level: string) {
  switch (level.toUpperCase()) {
    case "STATE":
      return { backgroundColor: "#F3E8FF" };
    case "DISTRICT":
      return { backgroundColor: "#EFF6FF" };
    case "SUBDIVISION":
      return { backgroundColor: "#CCFBF1" };
    case "BLOCK":
      return { backgroundColor: "#FEF3C7" };
    default:
      return { backgroundColor: "#F1F5F9" };
  }
}

function getLevelBadgeTextStyle(level: string) {
  switch (level.toUpperCase()) {
    case "STATE":
      return { color: "#7C3AED" };
    case "DISTRICT":
      return { color: "#2563EB" };
    case "SUBDIVISION":
      return { color: "#0D9488" };
    case "BLOCK":
      return { color: "#B45309" };
    default:
      return { color: "#475569" };
  }
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: "#F8FAFC"
  },
  keyboardView: {
    flex: 1
  },
  topBar: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingVertical: 12,
    backgroundColor: "#FFFFFF",
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0"
  },
  arrowBackButton: {
    width: 38,
    height: 38,
    borderRadius: 8,
    alignItems: "center",
    justifyContent: "center",
    marginRight: 8,
    backgroundColor: "#F1F5F9"
  },
  topBarTextWrap: {
    flex: 1
  },
  topBarTitleRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6
  },
  topBarTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: "#0F172A"
  },
  topBarSubtitle: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2
  },
  refreshButton: {
    width: 36,
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    backgroundColor: "#FFFFFF",
    alignItems: "center",
    justifyContent: "center"
  },
  tabBar: {
    flexDirection: "row",
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#FFFFFF",
    gap: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0"
  },
  tabButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
    backgroundColor: "#F1F5F9"
  },
  tabButtonActive: {
    backgroundColor: "#2563EB"
  },
  tabButtonText: {
    fontSize: 13,
    fontWeight: "600",
    color: "#475569"
  },
  tabButtonTextActive: {
    color: "#FFFFFF"
  },
  loadingBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#EFF6FF"
  },
  loadingText: {
    fontSize: 12,
    color: "#1E40AF"
  },
  noticeBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#DCFCE7"
  },
  noticeText: {
    fontSize: 12,
    color: "#15803D"
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    paddingVertical: 8,
    backgroundColor: "#FEE2E2"
  },
  errorText: {
    fontSize: 12,
    color: "#B91C1C"
  },
  pendingBanner: {
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: "#FFFBEB",
    borderBottomWidth: 1,
    borderBottomColor: "#FDE68A"
  },
  pendingText: {
    fontSize: 12,
    color: "#92400E",
    fontWeight: "500",
    flex: 1
  },
  scrollArea: {
    flex: 1
  },
  scrollContent: {
    padding: 16,
    gap: 16
  },
  card: {
    backgroundColor: "#FFFFFF",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E2E8F0",
    padding: 16,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.04,
    shadowRadius: 3,
    elevation: 2
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    marginBottom: 16
  },
  cardHeaderIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 8,
    backgroundColor: "#EFF6FF",
    alignItems: "center",
    justifyContent: "center"
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#1E293B"
  },
  cardSubtitle: {
    fontSize: 12,
    color: "#64748B",
    marginTop: 2
  },
  formGroup: {
    marginBottom: 12
  },
  formLabel: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155",
    marginBottom: 4
  },
  inputWrap: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    backgroundColor: "#FFFFFF"
  },
  input: {
    height: 42,
    paddingHorizontal: 12,
    fontSize: 14,
    color: "#0F172A"
  },
  textareaWrap: {
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    backgroundColor: "#FFFFFF"
  },
  textarea: {
    minHeight: 70,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    color: "#0F172A",
    textAlignVertical: "top"
  },
  metaTimestamp: {
    fontSize: 11,
    color: "#64748B",
    marginVertical: 8
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-end",
    gap: 10,
    marginTop: 12
  },
  primaryButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 42,
    paddingHorizontal: 16,
    backgroundColor: "#2563EB",
    borderRadius: 8,
    justifyContent: "center"
  },
  primaryButtonText: {
    color: "#FFFFFF",
    fontSize: 13,
    fontWeight: "600"
  },
  secondaryButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 42,
    paddingHorizontal: 14,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    justifyContent: "center"
  },
  secondaryButtonText: {
    color: "#334155",
    fontSize: 13,
    fontWeight: "600"
  },
  buttonDisabled: {
    opacity: 0.5
  },
  subModeRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 4
  },
  subModePill: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 20,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0"
  },
  subModePillActive: {
    backgroundColor: "#2563EB",
    borderColor: "#2563EB"
  },
  subModePillText: {
    fontSize: 12,
    fontWeight: "600",
    color: "#334155"
  },
  subModePillTextActive: {
    color: "#FFFFFF"
  },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    height: 40,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 8,
    paddingHorizontal: 10,
    marginBottom: 12
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: "#0F172A",
    padding: 0
  },
  itemsList: {
    gap: 10
  },
  listItemCard: {
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 10,
    padding: 12
  },
  listItemTopRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6
  },
  listItemName: {
    fontSize: 14,
    fontWeight: "700",
    color: "#0F172A",
    flex: 1
  },
  listItemMetaRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8
  },
  listItemMetaText: {
    fontSize: 12,
    color: "#64748B"
  },
  levelBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 9999
  },
  levelBadgeText: {
    fontSize: 11,
    fontWeight: "700",
    textTransform: "uppercase"
  },
  statusBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 9999
  },
  statusBadgeActive: {
    backgroundColor: "#DCFCE7"
  },
  statusBadgeInactive: {
    backgroundColor: "#F1F5F9"
  },
  statusBadgeText: {
    fontSize: 11,
    fontWeight: "600"
  },
  statusBadgeTextActive: {
    color: "#15803D"
  },
  statusBadgeTextInactive: {
    color: "#64748B"
  },
  itemActionRow: {
    flexDirection: "row",
    gap: 8,
    borderTopWidth: 1,
    borderTopColor: "#E2E8F0",
    paddingTop: 8,
    justifyContent: "flex-end"
  },
  itemSmallButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    height: 28,
    paddingHorizontal: 10,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#CBD5E1",
    borderRadius: 6
  },
  itemSmallButtonText: {
    fontSize: 11,
    fontWeight: "600",
    color: "#334155"
  },
  emptyText: {
    textAlign: "center",
    paddingVertical: 20,
    color: "#64748B",
    fontSize: 13
  },
  kpiGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 10
  },
  kpiCard: {
    width: "48%",
    flexGrow: 1,
    backgroundColor: "#FFFFFF",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 12,
    padding: 12,
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    shadowColor: "#0F172A",
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.03,
    shadowRadius: 2,
    elevation: 1
  },
  kpiIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: "center",
    justifyContent: "center"
  },
  kpiLabel: {
    fontSize: 11,
    fontWeight: "500",
    color: "#64748B"
  },
  kpiValue: {
    fontSize: 18,
    fontWeight: "700",
    color: "#0F172A",
    lineHeight: 22
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: "rgba(15, 23, 42, 0.5)",
    justifyContent: "center",
    padding: 16
  },
  modalCard: {
    backgroundColor: "#FFFFFF",
    borderRadius: 16,
    overflow: "hidden",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.2,
    shadowRadius: 15,
    elevation: 8
  },
  modalHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E2E8F0"
  },
  modalTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#0F172A"
  },
  participantItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    padding: 10,
    backgroundColor: "#F8FAFC",
    borderWidth: 1,
    borderColor: "#E2E8F0",
    borderRadius: 8,
    marginBottom: 8
  },
  participantName: {
    fontSize: 13,
    fontWeight: "700",
    color: "#0F172A"
  },
  participantRole: {
    fontSize: 12,
    color: "#475569"
  },
  historyItem: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#F1F5F9"
  },
  historyAction: {
    fontSize: 13,
    fontWeight: "600",
    color: "#0F172A",
    textTransform: "capitalize"
  },
  historyMeta: {
    fontSize: 11,
    color: "#64748B",
    marginTop: 2
  }
});

function NativeDepartmentBranchAssociations({department,canManage,blocked,saveBranch,api}:{department:Dept;canManage:boolean;blocked:boolean;saveBranch:(path:string,action:string,body:Record<string,unknown>)=>void;api:<T>(path:string,method?:"GET"|"POST"|"PATCH",body?:Record<string,unknown>)=>Promise<T>}){
  const [rows,setRows]=useState<DepartmentBranch[]>([]);
  const [search,setSearch]=useState("");
  const [applied,setApplied]=useState("");
  const [next,setNext]=useState<number|null>(null);
  const [offset,setOffset]=useState(0);
  const [revision,setRevision]=useState(0);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    setLoading(true);setRows([]);setNext(null);setError("");
    void api<BranchAssociationPage>("operating-branches/department-associations/"+encodeURIComponent(department.departmentRef)+"?offset="+offset+"&search="+encodeURIComponent(applied))
      .then(result=>{if(active){setRows(result.branches);setNext(result.nextOffset);}})
      .catch(e=>{if(active)setError(e instanceof Error?e.message:"Branch associations cannot be verified.");})
      .finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[department.departmentRef,api,applied,offset,revision]);
  function change(row:DepartmentBranch){
    if(!canManage||loading||blocked||row.status!=="ACTIVE"||(!row.linkRef&&!department.active))return;
    const base="operating-branches/"+encodeURIComponent(row.branchRef)+"/department-links";
    const submit=()=>saveBranch(row.linkRef?base+"/"+encodeURIComponent(row.linkRef)+"/end":base,row.linkRef?"DEPARTMENT_BRANCH_UNLINK":"DEPARTMENT_BRANCH_LINK",row.linkRef?{}:{departmentRef:department.departmentRef});
    if(row.linkRef)Alert.alert("Unlink branch","End the current association? Its history will be retained.",[{text:"Cancel",style:"cancel"},{text:"Unlink",style:"destructive",onPress:submit}]);
    else submit();
  }
  return <View style={{gap:8,marginTop:12}}>
    <Text style={styles.formLabel}>Branch / Location</Text>
    <View style={styles.searchBox}><TextInput style={styles.searchInput} accessibilityLabel="Search branches" value={search} maxLength={80} onChangeText={setSearch} placeholder="Search branch name or code" editable={!blocked}/></View>
    <Pressable style={styles.secondaryButton} disabled={loading||blocked} onPress={()=>{setApplied(search.trim());setOffset(0);setRevision(x=>x+1);}}><Text style={styles.secondaryButtonText}>Search branches</Text></Pressable>
    {error!==""&&<Text style={styles.errorText}>{error}</Text>}
    {loading?<ActivityIndicator/>:!error&&rows.length===0?<Text style={styles.emptyText}>No permitted branches match.</Text>:null}
    {rows.map(row=><View key={row.branchRef} style={styles.listItemCard}><Text style={styles.listItemName}>{row.branchName}</Text><Text style={styles.listItemMetaText}>{row.branchCode} · {row.status.toLowerCase()} · {row.linkRef?"Linked":"Not linked"}</Text>{canManage&&row.status==="ACTIVE"&&(row.linkRef||department.active)&&<Pressable style={styles.secondaryButton} disabled={loading||blocked} onPress={()=>change(row)}><Text style={styles.secondaryButtonText}>{row.linkRef?"Unlink":"Link branch"}</Text></Pressable>}</View>)}
    <View style={{flexDirection:"row",flexWrap:"wrap",gap:6}}><Pressable style={styles.secondaryButton} disabled={offset===0||loading||blocked} onPress={()=>setOffset(Math.max(0,offset-50))}><Text style={styles.secondaryButtonText}>Previous</Text></Pressable><Pressable style={styles.secondaryButton} disabled={next===null||loading||blocked} onPress={()=>next!==null&&setOffset(next)}><Text style={styles.secondaryButtonText}>Next</Text></Pressable><Pressable style={styles.secondaryButton} disabled={loading||blocked} onPress={()=>setRevision(x=>x+1)}><Text style={styles.secondaryButtonText}>Refresh</Text></Pressable></View>
  </View>;
}

function NativeDepartmentQr({matrix,code}:{matrix:boolean[][];code?:string}){
  const [expanded,setExpanded]=useState(false);
  if(!code||matrix.length!==29||matrix.some(row=>row.length!==29))return null;
  return <View style={{alignItems:"flex-start",gap:8,marginVertical:8}}>
    <Pressable accessibilityRole="button" accessibilityState={{expanded}} style={styles.secondaryButton} onPress={()=>setExpanded(x=>!x)}><Text style={styles.secondaryButtonText}>{expanded?"Hide QR code":"View QR code"}</Text></Pressable>
    {expanded&&<View accessible accessibilityLabel={"QR code containing "+code} style={{backgroundColor:"#fff",padding:16}}>{matrix.map((row,y)=><View key={y} style={{flexDirection:"row",height:4}}>{row.map((black,x)=><View key={x} style={{width:4,height:4,backgroundColor:black?"#000":"#fff"}}/>)}</View>)}</View>}
  </View>;
}

function NativeDepartmentProjects({department,blocked,api,saveProject,canViewBudgets,canManageBudgets,openBudget}:{department:Dept;blocked:boolean;canViewBudgets:boolean;canManageBudgets:boolean;openBudget:(projectRef?:string)=>void;api:<T>(path:string,method?:"GET"|"POST"|"PATCH",body?:Record<string,unknown>,base?:string)=>Promise<T>;saveProject:(path:string,body:Record<string,unknown>)=>void}){
  const [data,setData]=useState<DepartmentProjectPage|null>(null),[search,setSearch]=useState(""),[applied,setApplied]=useState(""),[offset,setOffset]=useState(0),[revision,setRevision]=useState(0),[loading,setLoading]=useState(true),[error,setError]=useState("");
  useEffect(()=>{let live=true;setLoading(true);setData(null);setError("");
    void api<DepartmentProjectPage>("department/"+encodeURIComponent(department.departmentRef)+"?offset="+offset+"&q="+encodeURIComponent(applied),"GET",undefined,"/api/v1/projects/").then(result=>{if(live)setData(result);}).catch(e=>{if(live)setError(e instanceof Error?e.message:"Projects unavailable.");}).finally(()=>{if(live)setLoading(false);});
    return()=>{live=false;};
  },[department.departmentRef,offset,applied,revision,api]);
  function change(p:DepartmentProject){
    if(blocked||loading||!p.canChange||!p.linked&&!department.active)return;
    const submit=()=>saveProject(encodeURIComponent(p.ref)+"/department-change",{expectedVersion:p.version,expectedDepartmentRef:p.linked?department.departmentRef:null,departmentRef:p.linked?null:department.departmentRef});
    if(p.linked)Alert.alert("Unmap project","Project and financial history will remain.",[{text:"Cancel",style:"cancel"},{text:"Unmap",style:"destructive",onPress:submit}]);else submit();
  }
  const verified=data?.finance.status==="LINKED"||data?.finance.status==="NOT_LINKED";
  return <View style={[styles.card,{gap:8}]}><Text style={styles.cardTitle}>Projects &amp; Budget</Text>
    {canViewBudgets&&<Pressable style={styles.secondaryButton} disabled={blocked} onPress={()=>openBudget()}><Text style={styles.secondaryButtonText}>Open budget ledger</Text></Pressable>}
    {loading&&<ActivityIndicator/>}{error!==""&&<Text style={styles.errorText}>{error}</Text>}
    {data&&<View style={{gap:4}}><Text style={styles.formLabel}>Projects Overview</Text><Text style={styles.listItemMetaText}>Total: {data.counts.total} · Active: {data.counts.active} · Planned/on hold: {data.counts.planned} · Completed: {data.counts.completed}</Text><Text style={styles.formLabel}>Budget Overview</Text>{verified?<><Text>Approved ceiling: {departmentMoney(data.finance.ceilingMinor)}</Text><Text>Allocated: {departmentMoney(data.finance.allocatedMinor)}</Text><Text>Utilized: {departmentMoney(data.finance.utilizedMinor)}</Text></>:<Text style={styles.listItemMetaText}>{data.finance.status==="RESTRICTED"?"Finance access restricted.":"Verified financial information unavailable."}</Text>}<Text style={styles.listItemMetaText}>Current mapped project budgets, not cash received or payments.</Text></View>}
    <View style={styles.searchBox}><TextInput accessibilityLabel="Search projects" style={styles.searchInput} value={search} maxLength={80} placeholder="Search mapped or eligible project" editable={!blocked} onChangeText={setSearch}/></View><Pressable style={styles.secondaryButton} disabled={loading||blocked} onPress={()=>{setApplied(search.trim());setOffset(0);setRevision(x=>x+1);}}><Text style={styles.secondaryButtonText}>Search projects</Text></Pressable>
    {data&&data.items.length===0&&<Text style={styles.emptyText}>No mapped or eligible projects in your scope.</Text>}
    {data?.items.map(p=>{const b=data.finance.projectRows?.find(r=>r.projectRef===p.ref);return <View key={p.ref} style={styles.listItemCard}><Text style={styles.listItemName}>{p.title}</Text><Text style={styles.listItemMetaText}>{p.code} · {p.branch??"Foundation"} · {p.status.replaceAll("_"," ")} · {p.linked?"Mapped":"Available"}</Text><Text style={styles.listItemMetaText}>Planned period: {p.plannedStart??"—"} – {p.plannedEnd??"—"}</Text><Text style={styles.listItemMetaText}>Planned amount: {departmentMoney(p.plannedBudgetMinor)}</Text><Text style={styles.listItemMetaText}>Allocated: {p.linked&&verified?departmentMoney(b?.allocatedMinor??"0"):"—"} · Utilized: {p.linked&&verified?departmentMoney(b?.utilizedMinor??"0"):"—"}</Text>{p.canChange&&(p.linked||department.active)&&<Pressable style={styles.secondaryButton} disabled={blocked||loading} onPress={()=>change(p)}><Text style={styles.secondaryButtonText}>{p.linked?"Unmap":"Map project"}</Text></Pressable>}{p.linked&&canViewBudgets&&canManageBudgets&&<Pressable style={styles.secondaryButton} disabled={blocked} onPress={()=>openBudget(p.ref)}><Text style={styles.secondaryButtonText}>Set budget</Text></Pressable>}</View>;})}
    <View style={{flexDirection:"row",gap:6,flexWrap:"wrap"}}><Pressable style={styles.secondaryButton} disabled={blocked||loading||offset===0} onPress={()=>setOffset(Math.max(0,offset-25))}><Text style={styles.secondaryButtonText}>Previous</Text></Pressable><Pressable style={styles.secondaryButton} disabled={blocked||loading||data?.nextOffset==null} onPress={()=>data?.nextOffset!=null&&setOffset(data.nextOffset)}><Text style={styles.secondaryButtonText}>Next</Text></Pressable><Pressable style={styles.secondaryButton} disabled={blocked||loading} onPress={()=>setRevision(x=>x+1)}><Text style={styles.secondaryButtonText}>Refresh</Text></Pressable></View>
  </View>;
}

type DepartmentCommentPage={comments:{commentRef:string;author:string;message:string;recordedAt:string}[];nextOffset:number|null};
function NativeDepartmentComments({departmentRef,canManage,blocked,api,onAdd}:{departmentRef:string;canManage:boolean;blocked:boolean;api:<T>(path:string,method?:"GET"|"POST"|"PATCH",body?:Record<string,unknown>)=>Promise<T>;onAdd:(message:string)=>void}){
  const [rows,setRows]=useState<DepartmentCommentPage["comments"]>([]),[offset,setOffset]=useState(0),[next,setNext]=useState<number|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(""),[message,setMessage]=useState(""),[revision,setRevision]=useState(0);
  useEffect(()=>{
    let current=true;setLoading(true);setError("");
    void api<DepartmentCommentPage>("departments/"+encodeURIComponent(departmentRef)+"/comments?offset="+offset)
      .then(x=>{if(current){setRows(x.comments);setNext(x.nextOffset);}})
      .catch(()=>{if(current){setRows([]);setNext(null);setError("Comments could not be verified.");}})
      .finally(()=>{if(current)setLoading(false);});
    return()=>{current=false;};
  },[departmentRef,offset,revision,api]);
  return <View style={styles.card}>
    <Text style={styles.cardTitle}>Comments</Text>
    {loading?<ActivityIndicator/>:error?<Text style={styles.errorText}>{error}</Text>:rows.length===0?<Text style={styles.emptyText}>No comments yet.</Text>:rows.map(x=><View style={styles.listItemCard} key={x.commentRef}><Text style={styles.listItemName}>{x.author}</Text><Text>{new Date(x.recordedAt).toLocaleString("en-IN")}</Text><Text>{x.message}</Text></View>)}
    <Pressable style={styles.secondaryButton} disabled={loading||blocked||offset===0} onPress={()=>setOffset(x=>Math.max(0,x-50))}><Text style={styles.secondaryButtonText}>Previous</Text></Pressable>
    <Pressable style={styles.secondaryButton} disabled={loading||blocked||next===null} onPress={()=>next!==null&&setOffset(next)}><Text style={styles.secondaryButtonText}>Next</Text></Pressable>
    <Pressable style={styles.secondaryButton} disabled={loading||blocked} onPress={()=>setRevision(x=>x+1)}><Text style={styles.secondaryButtonText}>Refresh</Text></Pressable>
    {canManage&&<><Text style={styles.formLabel}>Add comment</Text><TextInput style={styles.searchInput} accessibilityLabel="Add department comment" multiline maxLength={2000} value={message} onChangeText={setMessage} editable={!blocked} placeholder="Enter a department update"/><Pressable style={styles.secondaryButton} disabled={blocked||!message.trim()} onPress={()=>onAdd(message.trim())}><Text style={styles.secondaryButtonText}>Post comment</Text></Pressable></>}
  </View>;
}

function NativeDepartmentDrafts({blocked,canManage,canViewDocuments,canManageDocuments,token,onExpired,api,onEdit,onSave}:{blocked:boolean;canManage:boolean;canViewDocuments:boolean;canManageDocuments:boolean;token:string;onExpired:()=>void;api:<T>(path:string,method?:"GET"|"POST"|"PATCH",body?:Record<string,unknown>)=>Promise<T>;onEdit:(d:DepartmentDraftItem)=>void;onSave:(path:string,action:string,body:Record<string,unknown>)=>void}){
 const [data,setData]=useState<DepartmentDraftPage|null>(null),[offset,setOffset]=useState(0),[error,setError]=useState(""),[selected,setSelected]=useState<DepartmentDraftItem|null>(null),[action,setAction]=useState("APPROVE"),[remarks,setRemarks]=useState(""),[password,setPassword]=useState(""),[routeRoles,setRouteRoles]=useState(["","",""]),[routePassword,setRoutePassword]=useState(""),[documentDraft,setDocumentDraft]=useState<DepartmentDraftItem|null>(null);
 useEffect(()=>{let live=true;setData(null);setError("");void api<DepartmentDraftPage>("department-approvals?offset="+offset).then(x=>{if(live){setData(x);setRouteRoles(x.route?.map(r=>r.roleRef)??["","",""]);}}).catch(()=>{if(live)setError("Department applications unavailable.");});return()=>{live=false;};},[offset,api]);
 const button=(label:string,fn:()=>void,disabled=false)=><Pressable accessibilityRole="button" style={styles.secondaryButton} disabled={blocked||disabled} onPress={fn}><Text style={styles.secondaryButtonText}>{label}</Text></Pressable>;
 return <View style={styles.card}><Text style={styles.cardTitle}>Drafts &amp; Approval Workflow</Text><Text>Save a draft, then submit through Program Head, Finance Head and COO / Director review. Creation follows final approval.</Text>{data&&<View style={styles.card}><Text style={styles.cardTitle}>Approval Route</Text>{data.route?data.route.map((r,i)=><Text key={i}>{i+1}. {r.label} — {r.roleName}</Text>):<Text>Approval route not configured.</Text>}{data.canConfigure&&<>{["Program Head","Finance Head","COO / Director"].map((label,i)=><NativeCustomDropdown key={label} label={label} value={routeRoles[i]} disabled={blocked} onChange={v=>setRouteRoles(old=>old.map((r,j)=>j===i?v:r))} options={[{value:"",label:"Select reviewer role"},...data.roleOptions[i]]}/>)}<TextInput style={styles.input} secureTextEntry value={routePassword} onChangeText={setRoutePassword} placeholder="Current password" editable={!blocked}/>{button("Save approval route",()=>{onSave("department-approvals/route","DEPARTMENT_ROUTE_CONFIGURE",{roles:routeRoles,currentPassword:routePassword});setRoutePassword("");},routeRoles.some(v=>!v)||new Set(routeRoles).size!==3||routePassword.length<8)}</>}</View>}
 {error?<Text style={styles.errorText}>{error}</Text>:!data?<ActivityIndicator/>:!data.items.length?<Text>No department applications.</Text>:data.items.map(d=><View style={styles.listItemCard} key={d.draftRef}><Text style={styles.listItemName}>{d.payload.name}</Text><Text>{d.caseNumber??"Draft"} · {d.status}{d.stageLabel?" · "+d.stageLabel:""}</Text><Text>{d.payload.description}</Text>{canManage&&d.canEdit&&button("Edit draft",()=>onEdit(d))}{canManage&&d.canSubmit&&button("Submit for Approval",()=>onSave("department-approvals/drafts/"+d.draftRef+"/submit","DEPARTMENT_DRAFT_SUBMIT",{expectedVersion:d.version}),!data.route)}{canViewDocuments&&button("Documents",()=>setDocumentDraft(d))}{d.canReview&&button("Review",()=>{setSelected(d);setAction("APPROVE");setRemarks("");setPassword("");})}</View>)}
 {documentDraft&&canViewDocuments&&<View style={styles.card}><Text style={styles.cardTitle}>Documents — {documentDraft.payload.name}</Text><NativeProjectCoverPanel key={documentDraft.draftRef+"-"+documentDraft.version} sourceKind="departmentDraft" projectRef={documentDraft.draftRef} version={documentDraft.version} token={token} onExpired={onExpired} canUpload={canManage&&canManageDocuments&&documentDraft.canEdit&&documentDraft.status==="DRAFT"&&!blocked}/>{button("Close documents",()=>setDocumentDraft(null))}</View>}
 {selected&&selected.caseRef&&<View style={styles.card}><Text style={styles.cardTitle}>Review {selected.payload.name}</Text><Text>{selected.stageLabel} · {selected.stageRole??"Protected reviewer"}</Text>{(selected.requiresPassword?["APPROVE","RETURN","REJECT"]:["APPROVE","FORWARD","RETURN","REJECT"]).map(v=><Pressable key={v} style={styles.secondaryButton} disabled={blocked} onPress={()=>setAction(v)}><Text>{action===v?"✓ ":""}{v}</Text></Pressable>)}<TextInput style={styles.input} value={remarks} onChangeText={setRemarks} placeholder="Remarks" maxLength={500} editable={!blocked}/>{selected.requiresPassword&&<TextInput style={styles.input} secureTextEntry value={password} onChangeText={setPassword} placeholder="Current password" editable={!blocked}/> }{button("Confirm decision",()=>{onSave("department-approvals/cases/"+selected.caseRef+"/decide","DEPARTMENT_DRAFT_DECIDE",{expectedRevision:selected.caseRevision,action,remarks,currentPassword:password});setPassword("");},(selected.requiresPassword&&password.length<8)||(action!=="APPROVE"&&remarks.trim().length<3))}{button("Cancel",()=>{setSelected(null);setPassword("");})}</View>}
 {button("Previous",()=>setOffset(x=>Math.max(0,x-25)),offset===0)}{button("Next",()=>{if(data?.nextOffset!=null)setOffset(data.nextOffset);},data?.nextOffset==null)}</View>;
}

type DepartmentDecisionHistory={items:{caseNumber:string;stage:number;stageLabel:string;action:string;remarks:string;revision:number;roleName:string|null;status:string}[]};
function NativeDepartmentApprovalHistory({departmentRef,api}:{departmentRef:string;api:<T>(path:string,method?:"GET"|"POST"|"PATCH",body?:Record<string,unknown>)=>Promise<T>}){
 const [data,setData]=useState<DepartmentDecisionHistory|null>(null),[error,setError]=useState(false),[reload,setReload]=useState(0);
 useEffect(()=>{let live=true;setData(null);setError(false);void api<DepartmentDecisionHistory>("department-approvals/departments/"+encodeURIComponent(departmentRef)+"/history").then(v=>{if(live)setData(v);}).catch(()=>{if(live)setError(true);});return()=>{live=false;};},[departmentRef,api,reload]);
 return <View style={styles.card}><Text style={styles.cardTitle}>Approval History</Text>{error?<Text style={styles.errorText}>Approval history could not be verified.</Text>:!data?<ActivityIndicator/>:data.items.length===0?<Text style={styles.emptyText}>No creation approval decisions recorded for this department.</Text>:data.items.map(v=><View key={v.caseNumber+"-"+v.revision} style={styles.listItemCard}><Text style={styles.listItemName}>{v.stageLabel} · {v.action}</Text><Text>{v.caseNumber} · {v.roleName??"Protected reviewer"}</Text><Text>{v.remarks||"No remarks recorded."}</Text></View>)}<Pressable style={styles.secondaryButton} onPress={()=>setReload(v=>v+1)}><Text style={styles.secondaryButtonText}>Refresh approval history</Text></Pressable></View>;
}
