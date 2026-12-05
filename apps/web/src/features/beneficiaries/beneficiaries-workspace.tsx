"use client";

import "./beneficiaries.css";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Edit3,
  ExternalLink,
  FolderKanban,
  Gift,
  History,
  Info,
  Loader2,
  Send,
  ShieldAlert,
  ShieldCheck,
  User,
} from "lucide-react";
import { AssistancePanel } from "./assistance-panel";
import { ProjectCoverPanel } from "../projects/project-cover-panel";
import { BeneficiariesKpis } from "./beneficiaries-kpis";
import { BeneficiariesFilters } from "./beneficiaries-filters";
import { BeneficiariesTableSection } from "./beneficiaries-table";
import { BeneficiariesSidePanels } from "./beneficiaries-panels";
import { BeneficiaryForm } from "./beneficiary-form";
import {
  api,
  calcBenefitItemsTotalMinor,
  computeSha256Hex,
  EMPTY_APPLIED_FILTERS,
  emptyForm,
  evidenceApi,
  formatInrMinor,
  fromItem,
  nice,
  parseBenefitQty,
  parseRupeesToMinor,
  statusTone,
  validateIntake,
  validateStep1,
  validateStep2,
  type ActionHistory,
  type AppliedFilters,
  type BeneficiaryForm as FormState,
  type BeneficiaryItem,
  type DuplicateResponse,
  type ExistingEvidenceFile,
  type Option,
  type Options,
  type Page,
  type RecentActivityItem,
  type ReviewInfo,
  type StagedDocument,
  type VerificationHistory,
} from "./beneficiaries-types";

const MAX_DOC_BYTES = 10 * 1024 * 1024;
const ALLOWED_DOC_MIMES = new Set([
  "application/pdf",
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export function BeneficiariesWorkspace({
  initialRef,
  initialMode,
  actorDisplayName = "Staff",
  actorRoleName = "Foundation Staff",
  canManage,
  canLinkProjects,
  canManageLifecycle,
  canRevoke,
  canSubmitVerification,
  canReviewVerification,
  canReadEvidence,
  canUploadEvidence,
  canViewAssistance,
  canManageAssistance,
  canReviewAssistance,
  canDeliverAssistance,
  canIssueStock,
  canPreparePayment,
  canExportReports,
}: {
  initialRef?: string;
  initialMode?: "create";
  actorDisplayName?: string;
  actorRoleName?: string;
  canManage: boolean;
  canLinkProjects: boolean;
  canManageLifecycle: boolean;
  canRevoke: boolean;
  canSubmitVerification: boolean;
  canReviewVerification: boolean;
  canReadEvidence: boolean;
  canUploadEvidence: boolean;
  canViewAssistance: boolean;
  canManageAssistance: boolean;
  canReviewAssistance: boolean;
  canDeliverAssistance: boolean;
  canIssueStock: boolean;
  canPreparePayment: boolean;
  canExportReports: boolean;
}) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [page, setPage] = useState<Page | null>(null);
  const [busyList, setBusyList] = useState(!initialRef && !initialMode);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Dashboard filters & tabs
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [showFilters, setShowFilters] = useState(true);
  const [branch, setBranch] = useState("");
  const [cursor, setCursor] = useState("");
  const [seen, setSeen] = useState<string[]>([]);
  const [genderFilter, setGenderFilter] = useState("");
  const [ageFilter, setAgeFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [projectSearch, setProjectSearch] = useState("");
  const [filterProjects, setFilterProjects] = useState<Option[]>([]);
  const [stateFilter, setStateFilter] = useState("");
  const [districtFilter, setDistrictFilter] = useState("");
  const [blockFilter, setBlockFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [fromFilter, setFromFilter] = useState("");
  const [toFilter, setToFilter] = useState("");
  const [campaignFilter, setCampaignFilter] = useState("");
  const [filterDistricts, setFilterDistricts] = useState<Option[]>([]);
  const [filterBlocks, setFilterBlocks] = useState<Option[]>([]);
  const [filterCampaigns, setFilterCampaigns] = useState<Option[]>([]);
  const [appliedFilters, setAppliedFilters] = useState<AppliedFilters>(EMPTY_APPLIED_FILTERS);
  const [epoch, setEpoch] = useState(0);
  const [exportBusy, setExportBusy] = useState(false);

  // Recent activities
  const [activities, setActivities] = useState<RecentActivityItem[]>([]);
  const [activitiesLoading, setActivitiesLoading] = useState(false);
  const [showAllActivities, setShowAllActivities] = useState(false);

  // Detail & selection
  const [selected, setSelected] = useState<BeneficiaryItem | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [actionHistory, setActionHistory] = useState<ActionHistory[]>([]);
  const [verificationHistory, setVerificationHistory] = useState<VerificationHistory[]>([]);
  const [review, setReview] = useState<ReviewInfo | null>(null);
  const [reviewAction, setReviewAction] = useState("APPROVE");
  const [reviewRemarks, setReviewRemarks] = useState("");
  const [reviewPassword, setReviewPassword] = useState("");
  const [verificationBusy, setVerificationBusy] = useState(false);

  // Options & form state
  const [opts, setOpts] = useState<Options | null>(null);
  const [districts, setDistricts] = useState<Option[]>([]);
  const [blocks, setBlocks] = useState<Option[]>([]);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [mode, setMode] = useState<"create" | "edit" | null>(
    initialMode === "create" && canManage ? "create" : null
  );
  const [wizardStep, setWizardStep] = useState<1 | 2 | 3 | 4>(1);
  const [requestKey, setRequestKey] = useState(() => crypto.randomUUID());
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  // Project links & intake projects
  const [projects, setProjects] = useState<Option[]>([]);
  const [projectRef, setProjectRef] = useState("");
  const [linkKey, setLinkKey] = useState(() => crypto.randomUUID());
  const [linking, setLinking] = useState(false);
  const [intakeProjects, setIntakeProjects] = useState<Option[]>([]);
  const [intakeSelected, setIntakeSelected] = useState<Option[]>([]);
  const [intakeQuery, setIntakeQuery] = useState("");
  const [intakeProjectIssue, setIntakeProjectIssue] = useState("");
  const [intakeProjectLoading, setIntakeProjectLoading] = useState(false);

  // Staged / existing documents
  const [stagedDocs, setStagedDocs] = useState<StagedDocument[]>([]);
  const [existingDocs, setExistingDocs] = useState<ExistingEvidenceFile[]>([]);
  const [existingDocsLoading, setExistingDocsLoading] = useState(false);

  // Lifecycle / consent / duplicates
  const [reason, setReason] = useState("");
  const [acting, setActing] = useState(false);
  const [duplicates, setDuplicates] = useState<DuplicateResponse | null>(null);
  const [checkingDuplicates, setCheckingDuplicates] = useState(false);

  const submitKey = useRef(crypto.randomUUID());
  const decisionKey = useRef(crypto.randomUUID());
  const detailSeq = useRef(0);
  const detailTarget = useRef("");
  const seq = useRef(0);

  const updateFormField = useCallback(
    <K extends keyof FormState>(k: K, v: FormState[K]) => {
      setForm((x) => ({ ...x, [k]: v }));
      setDuplicates(null);
    },
    []
  );

  // Initial lookup options
  useEffect(() => {
    let live = true;
    void api<Options>("/options")
      .then((v) => {
        if (!live) return;
        setOpts(v);
        if (initialMode === "create" && !v.canManageFoundation && v.branches[0]) {
          setForm((prev) =>
            prev.branchRef ? prev : { ...prev, branchRef: v.branches[0].value }
          );
        }
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [initialMode]);

  // Auto-load filter projects when permitted
  useEffect(() => {
    if (!opts?.canFilterProjects || initialRef || mode === "create") return;
    let live = true;
    void api<Option[]>(
      "/project-filter-options?" + new URLSearchParams({ branchRef: branch, q: "" })
    )
      .then((v) => {
        if (live) setFilterProjects(v);
      })
      .catch(() => {
        if (live) setFilterProjects([]);
      });
    return () => {
      live = false;
    };
  }, [opts?.canFilterProjects, branch, initialRef, mode]);

  // Main beneficiaries listing effect (guarded for detail route isolation!)
  useEffect(() => {
    if(initialRef)return;
    if (mode === "create") return;
    const id = ++seq.current;
    setBusyList(true);
    setError("");
    const params = new URLSearchParams();
    if (search) params.set("q", search);
    if (branch) params.set("branchRef", branch);
    if (tab === "ACTIVE" || tab === "INACTIVE") params.set("lifecycle", tab);
    if (
      ["VERIFIED", "PENDING", "DRAFT", "SUBMITTED", "UNDER_REVIEW", "RETURNED", "REJECTED"].includes(tab)
    ) {
      params.set("verification", tab);
    }
    for (const [k, v] of Object.entries(appliedFilters)) {
      if (v.trim()) params.set(k, v.trim());
    }
    if (cursor) params.set("cursor", cursor);
    void api<Page>("?" + params)
      .then((v) => {
        if (seq.current === id) setPage(v);
      })
      .catch((e) => {
        if (seq.current === id) {
          setPage(null);
          setError(e.message);
        }
      })
      .finally(() => {
        if (seq.current === id) setBusyList(false);
      });
    return () => {
      seq.current++;
    };
  }, [initialRef, mode, search, tab, branch, cursor, epoch, appliedFilters]);

  // Recent beneficiary activities
  useEffect(() => {
    if (initialRef || mode === "create") return;
    let live = true;
    setActivitiesLoading(true);
    const params = new URLSearchParams({ limit: showAllActivities ? "20" : "6" });
    if (branch) params.set("branchRef", branch);
    void api<{ items: RecentActivityItem[] }>("/recent-activities?" + params)
      .then((v) => {
        if (live) setActivities(v.items);
      })
      .catch(() => {
        if (live) setActivities([]);
      })
      .finally(() => {
        if (live) setActivitiesLoading(false);
      });
    return () => {
      live = false;
    };
  }, [initialRef, mode, branch, epoch, showAllActivities]);

  // Filter cascading geography dropdowns
  useEffect(() => {
    let live = true;
    setFilterDistricts([]);
    if (stateFilter) {
      void api<Options>("/options?" + new URLSearchParams({ stateRef: stateFilter }))
        .then((v) => {
          if (live) setFilterDistricts(v.districts);
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    }
    return () => {
      live = false;
    };
  }, [stateFilter]);

  useEffect(() => {
    let live = true;
    setFilterBlocks([]);
    if (stateFilter && districtFilter) {
      void api<Options>(
        "/options?" + new URLSearchParams({ stateRef: stateFilter, districtRef: districtFilter })
      )
        .then((v) => {
          if (live) setFilterBlocks(v.blocks);
        })
        .catch((e) => {
          if (live) setError(e.message);
        });
    }
    return () => {
      live = false;
    };
  }, [stateFilter, districtFilter]);

  // Form cascading geography dropdowns
  useEffect(() => {
    let live = true;
    setDistricts([]);
    if (!form.stateRef) return;
    void api<Options>("/options?" + new URLSearchParams({ stateRef: form.stateRef }))
      .then((v) => {
        if (live) setDistricts(v.districts);
      })
      .catch((e) => {
        if (live) setFormError(e.message);
      });
    return () => {
      live = false;
    };
  }, [form.stateRef]);

  useEffect(() => {
    let live = true;
    setBlocks([]);
    if (form.stateRef && form.districtRef) {
      void api<Options>(
        "/options?" + new URLSearchParams({ stateRef: form.stateRef, districtRef: form.districtRef })
      )
        .then((v) => {
          if (live) setBlocks(v.blocks);
        })
        .catch((e) => {
          if (live) setFormError(e.message);
        });
    }
    return () => {
      live = false;
    };
  }, [form.stateRef, form.districtRef]);

  // Detail eligible projects
  useEffect(() => {
    if (!selected || !canLinkProjects) {
      setProjects([]);
      return;
    }
    let live = true;
    void api<Option[]>(
      "/eligible-projects?" + new URLSearchParams({ branchRef: selected.branchRef ?? "" })
    )
      .then((v) => {
        if (live) setProjects(v);
      })
      .catch(() => {
        if (live) setProjects([]);
      });
    return () => {
      live = false;
    };
  }, [selected?.ref, selected?.branchRef, canLinkProjects, epoch]);

  // Create wizard eligible projects
  useEffect(() => {
    if (mode !== "create" || !canLinkProjects) return;
    let live = true;
    setIntakeProjectLoading(true);
    setIntakeProjectIssue("");
    setIntakeProjects([]);
    void api<Option[]>(
      "/eligible-projects?" +
        new URLSearchParams({ branchRef: form.branchRef, q: intakeQuery.trim() })
    )
      .then((v) => {
        if (live) setIntakeProjects(v);
      })
      .catch((e) => {
        if (live) setIntakeProjectIssue(e instanceof Error ? e.message : "Projects unavailable");
      })
      .finally(() => {
        if (live) setIntakeProjectLoading(false);
      });
    return () => {
      live = false;
    };
  }, [mode, canLinkProjects, form.branchRef, intakeQuery]);

  // Edit mode existing evidence files
  useEffect(() => {
    if (mode !== "edit" || !selected || !canReadEvidence || selected.consentRevoked) {
      setExistingDocs([]);
      return;
    }
    let live = true;
    setExistingDocsLoading(true);
    void evidenceApi<{ files: ExistingEvidenceFile[] }>("/beneficiaries/" + selected.ref)
      .then((v) => {
        if (live) setExistingDocs(v.files ?? []);
      })
      .catch(() => {
        if (live) setExistingDocs([]);
      })
      .finally(() => {
        if (live) setExistingDocsLoading(false);
      });
    return () => {
      live = false;
    };
  }, [mode, selected?.ref, selected?.consentRevoked, canReadEvidence]);

  const resetIntakeProjects = () => {
    setIntakeProjects([]);
    setIntakeSelected([]);
    setIntakeQuery("");
  };

  const refresh = () => {
    setEpoch((x) => x + 1);
  };

  const loadCampaignFilters = async () => {
    try {
      const v = await api<{ items: Option[] }>(
        "/campaign-report-options?" +
          new URLSearchParams({ branchRef: branch, projectRef: projectFilter })
      );
      setFilterCampaigns(v.items);
      if (!v.items.some((x) => x.value === campaignFilter)) setCampaignFilter("");
    } catch (e) {
      setFilterCampaigns([]);
      setCampaignFilter("");
      setError(e instanceof Error ? e.message : "Campaigns unavailable");
    }
  };

  const loadProjectFilters = async () => {
    try {
      setFilterProjects(
        await api<Option[]>(
          "/project-filter-options?" +
            new URLSearchParams({ branchRef: branch, q: projectSearch.trim() })
        )
      );
    } catch (e) {
      setFilterProjects([]);
      setError(e instanceof Error ? e.message : "Projects unavailable");
    }
  };

  const openForm = (kind: "create" | "edit") => {
    setMode(kind);
    setWizardStep(1);
    setFormError("");
    setFieldErrors({});
    setNotice("");
    setDuplicates(null);
    setStagedDocs([]);
    resetIntakeProjects();
    setRequestKey(crypto.randomUUID());
    setForm(
      kind === "edit" && selected
        ? fromItem(selected)
        : {
            ...emptyForm(),
            branchRef:
              opts && !opts.canManageFoundation ? (opts.branches[0]?.value ?? "") : "",
          }
    );
  };

  const choose = useCallback(async (id: string) => {
    const n = ++detailSeq.current;
    if (detailTarget.current !== id) {
      detailTarget.current = id;
      submitKey.current = crypto.randomUUID();
      decisionKey.current = crypto.randomUUID();
    }
    setDetailLoading(true);
    setSelected(null);
    setReview(null);
    setNotice("");
    try {
      const [detail, actions, verification, reviewState] = await Promise.all([
        api<BeneficiaryItem>("/" + id),
        api<{ items: ActionHistory[] }>("/" + id + "/history"),
        api<{ items: VerificationHistory[] }>("/" + id + "/verification-history"),
        api<ReviewInfo>("/" + id + "/verification-review").catch(() => null),
      ]);
      if (n !== detailSeq.current) return;
      setSelected(detail);
      setActionHistory(actions.items);
      setVerificationHistory(verification.items);
      setReview(reviewState);
      setReviewPassword("");
      setReviewRemarks("");
      if (!reviewState) {
        setError(
          "Independent verification service unavailable. Private intake is available; review actions are disabled until refresh."
        );
      }
      setProjectRef("");
      setLinkKey(crypto.randomUUID());
    } catch (e) {
      if (n === detailSeq.current) {
        setError(e instanceof Error ? e.message : "Beneficiary unavailable");
      }
    } finally {
      if (n === detailSeq.current) setDetailLoading(false);
    }
  }, []);

  // Load initialRef when opening dedicated /admin/beneficiaries/[ref] route
  useEffect(() => {
    if (!initialRef) return;
    void choose(initialRef);
    return () => {
      detailSeq.current++;
    };
  }, [initialRef, choose]);

  const submitVerification = async () => {
    if (!selected || verificationBusy || !canSubmitVerification) return;
    setVerificationBusy(true);
    setError("");
    try {
      const outcome = await api<{ caseNumber: string; status: string }>(
        "/" + selected.ref + "/submit-verification",
        "POST",
        { requestKey: submitKey.current, expectedRevision: selected.revision }
      );
      submitKey.current = crypto.randomUUID();
      await choose(selected.ref);
      refresh();
      setNotice("Submitted to independent CG-03 review: " + outcome.caseNumber);
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Cannot confirm verification submission. Reuse this request to retry."
      );
    } finally {
      setVerificationBusy(false);
    }
  };

  const decideVerification = async () => {
    if (
      !selected ||
      !review?.canReview ||
      !review.caseRef ||
      !review.revision ||
      !canReviewVerification ||
      verificationBusy
    ) {
      return;
    }
    setVerificationBusy(true);
    setError("");
    try {
      const outcome = await api<{ status: string }>(
        "/verification-cases/" + review.caseRef + "/decide",
        "POST",
        {
          requestKey: decisionKey.current,
          expectedRevision: review.revision,
          action: reviewAction,
          remarks: reviewRemarks,
          currentPassword: reviewPassword,
        }
      );
      decisionKey.current = crypto.randomUUID();
      setReviewPassword("");
      setReviewRemarks("");
      await choose(selected.ref);
      refresh();
      setNotice("Original CG-03 review outcome: " + nice(outcome.status));
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Review not confirmed. Check the current case before retrying."
      );
    } finally {
      setVerificationBusy(false);
    }
  };

  const checkDuplicates = async () => {
    if (checkingDuplicates) return;
    if (form.name.trim().length < 3 && !form.contactMobile.trim()) return;
    setCheckingDuplicates(true);
    setFormError("");
    try {
      const params = new URLSearchParams({
        branchRef: form.branchRef,
        name: form.name.trim(),
        contactMobile: form.contactMobile.trim(),
      });
      if (mode === "edit" && selected) params.set("excludeRef", selected.ref);
      setDuplicates(await api<DuplicateResponse>("/duplicate-suggestions?" + params));
    } catch (e) {
      setFormError(e instanceof Error ? e.message : "Could not check possible matches");
    } finally {
      setCheckingDuplicates(false);
    }
  };

  const handleAddStagedDocs = (files: FileList | File[]) => {
    setFormError("");
    const incoming = Array.from(files);
    const rejectedReasons: string[] = [];
    const nextDocs: StagedDocument[] = [];
    for (const f of incoming) {
      if (!ALLOWED_DOC_MIMES.has(f.type)) {
        rejectedReasons.push(`${f.name}: unsupported format (PDF, JPG, PNG, WEBP only).`);
        continue;
      }
      if (f.size < 1 || f.size > MAX_DOC_BYTES) {
        rejectedReasons.push(`${f.name}: must be between 1 B and 10 MB.`);
        continue;
      }
      nextDocs.push({
        id: crypto.randomUUID(),
        file: f,
        name: f.name,
        size: f.size,
        mime: f.type,
        status: "STAGED",
      });
    }
    if (rejectedReasons.length) {
      setFormError(rejectedReasons[0]);
    }
    if (nextDocs.length) {
      setStagedDocs((prev) => [...prev, ...nextDocs].slice(0, 12));
    }
  };

  const uploadStagedDocuments = async (
    beneficiaryRef: string,
    beneficiaryVersion: number
  ): Promise<string> => {
    const pending = stagedDocs.filter((d) => d.status !== "UPLOADED");
    if (!pending.length || !canUploadEvidence) return "";
    let firstIssue = "";
    for (const doc of pending) {
      setStagedDocs((prev) =>
        prev.map((x) => (x.id === doc.id ? { ...x, status: "UPLOADING", error: undefined } : x))
      );
      try {
        const sha256 = await computeSha256Hex(doc.file);
        const intent = await evidenceApi<{
          uploadRef: string;
          status: string;
          uploadUrl?: string;
          uploadHeaders?: Record<string, string>;
        }>("/intents", "POST", {
          beneficiaryRef,
          beneficiaryVersion,
          requestKey: crypto.randomUUID(),
          mime: doc.mime,
          sizeBytes: doc.size,
          sha256,
          consentConfirmed: true,
        });
        if (intent.status !== "UPLOAD_READY" || !intent.uploadUrl) {
          throw Error("Private storage reservation unavailable");
        }
        const putRes = await fetch(intent.uploadUrl, {
          method: "PUT",
          headers: intent.uploadHeaders ?? { "Content-Type": doc.mime },
          body: doc.file,
        });
        if (!putRes.ok) {
          throw Error("Document bytes transfer failed");
        }
        const confirmed = await evidenceApi<{ cleanVerified: boolean }>(
          "/intents/" + intent.uploadRef + "/confirm",
          "POST",
          {}
        );
        if (!confirmed.cleanVerified) {
          throw Error("Document verification did not succeed");
        }
        setStagedDocs((prev) =>
          prev.map((x) => (x.id === doc.id ? { ...x, status: "UPLOADED" } : x))
        );
      } catch (e) {
        const msg = e instanceof Error ? e.message : "Upload unavailable";
        if (!firstIssue) firstIssue = `${doc.name}: ${msg}`;
        setStagedDocs((prev) =>
          prev.map((x) => (x.id === doc.id ? { ...x, status: "FAILED", error: msg } : x))
        );
      }
    }
    return firstIssue;
  };

  const save = async (submitAfterSave = false) => {
    if (!canManage || saving || (submitAfterSave && !canSubmitVerification)) return;
    setSaving(true);
    setFormError("");
    setFieldErrors({});

    const s1 = validateStep1(form);
    if (s1.summaryError) {
      setFieldErrors(s1.fieldErrors);
      setFormError(s1.summaryError);
      setWizardStep(1);
      setSaving(false);
      return;
    }
    const s2 = validateStep2(form);
    if (s2.summaryError) {
      setFieldErrors(s2.fieldErrors);
      setFormError(s2.summaryError);
      setWizardStep(2);
      setSaving(false);
      return;
    }
    const fallbackErr = validateIntake(form);
    if (fallbackErr) {
      setFormError(fallbackErr);
      setSaving(false);
      return;
    }

    const benefitItemsPayload = form.benefitItems.map((item) => {
      const qty = parseBenefitQty(item.quantity);
      const unit = parseRupeesToMinor(item.unitAmountRupees);
      return {
        itemLabel: item.itemLabel.trim(),
        quantity: qty.text,
        unitAmountMinor: unit.minor ?? "0",
      };
    });

    const manualAmount = parseRupeesToMinor(form.plannedAmountRupees);
    const itemsTotal = calcBenefitItemsTotalMinor(form.benefitItems);
    const plannedBenefitAmountMinor =
      benefitItemsPayload.length > 0
        ? itemsTotal.total.toString()
        : manualAmount.minor ?? null;

    const proofType = form.identityProofType.trim() || null;
    const proofLastFour = form.identityProofLastFour.trim() || null;

    const body: Record<string, unknown> = {
      requestKey,
      name: form.name.trim(),
      gender: form.gender,
      ageGroup: form.ageGroup,
      dateOfBirth: form.dateOfBirth.trim() || null,
      beneficiaryType: form.beneficiaryType.trim(),
      beneficiaryCategory: form.beneficiaryCategory.trim() || null,
      contactMobile: form.contactMobile.trim() || null,
      alternateMobile: form.alternateMobile.trim() || null,
      email: form.email.trim() || null,
      stateRef: form.stateRef,
      districtRef: form.districtRef || null,
      blockRef: form.blockRef || null,
      village: form.village.trim() || null,
      address: form.address.trim() || null,
      identityProofType: proofType,
      identityProofLastFour: proofLastFour,
      guardianName: form.guardianName.trim() || null,
      motherName: form.motherName.trim() || null,
      guardianOccupation: form.guardianOccupation.trim() || null,
      annualFamilyIncome: form.annualFamilyIncome.trim() || null,
      incomeGroup: form.incomeGroup.trim() || null,
      remarks: form.remarks.trim() || null,
      consentKind: form.consentKind,
      representativeName:
        form.consentKind !== "SELF" ? form.representativeName.trim() || null : null,
      representativeContact:
        form.consentKind !== "SELF" ? form.representativeContact.trim() || null : null,
      consentPurpose: form.consentPurpose.trim(),
      consentAcknowledged: form.consentAcknowledged,
      benefitScheme: form.benefitScheme.trim() || null,
      assistanceType: form.assistanceType.trim() || null,
      plannedBenefitAmountMinor,
      benefitItems: benefitItemsPayload,
    };

    if (mode === "edit") {
      body.expectedRevision = selected?.revision;
    } else {
      body.branchRef = form.branchRef || null;
      if (canLinkProjects && intakeSelected.length) {
        body.initialProjectRefs = intakeSelected.map((x) => x.value);
      }
    }

    try {
      const outcome = await api<{ ref: string; revision: number }>(
        mode === "edit" ? "/" + selected?.ref : "",
        mode === "edit" ? "PATCH" : "POST",
        body
      );

      let uploadIssue = "";
      if (stagedDocs.length > 0 && canUploadEvidence) {
        uploadIssue = await uploadStagedDocuments(outcome.ref, outcome.revision);
      }

      if (uploadIssue) {
        refresh();
        if (initialRef) {
          setMode(null);
          await choose(outcome.ref);
          setError("Profile saved, but a document could not be uploaded: " + uploadIssue);
        } else {
          setNotice("Beneficiary saved, but a document upload failed: " + uploadIssue);
          router.push("/admin/beneficiaries/" + outcome.ref);
        }
        return;
      }

      refresh();

      if (submitAfterSave) {
        const key = crypto.randomUUID();
        let message = "";
        let issue = "";
        try {
          const result = await api<{ caseNumber: string }>(
            "/" + outcome.ref + "/submit-verification",
            "POST",
            { requestKey: key, expectedRevision: outcome.revision }
          );
          message = "Saved and submitted for independent verification: " + result.caseNumber;
        } catch (e) {
          issue = e instanceof Error ? e.message : "Verification submission not confirmed.";
          message = "Profile saved. Check its verification status before retrying.";
        }
        if (!initialRef && !issue) {
          setMode(null);
          router.push("/admin/beneficiaries/" + outcome.ref);
        } else {
          setMode(null);
          await choose(outcome.ref);
          if (issue) {
            submitKey.current = key;
            setError(issue);
          }
          setNotice(message);
        }
      } else if (!initialRef) {
        setMode(null);
        router.push("/admin/beneficiaries/" + outcome.ref);
      } else {
        setMode(null);
        await choose(outcome.ref);
        setNotice("Beneficiary profile saved as draft.");
      }
    } catch (e) {
      setFormError(
        e instanceof Error ? e.message : "Result unknown. Refresh before retrying this request."
      );
    } finally {
      setSaving(false);
    }
  };

  const link = async () => {
    if (!selected || !projectRef || linking) return;
    setLinking(true);
    setFormError("");
    try {
      await api("/" + selected.ref + "/project-links", "POST", {
        requestKey: linkKey,
        expectedRevision: selected.revision,
        projectRef,
      });
      setLinkKey(crypto.randomUUID());
      setProjectRef("");
      await choose(selected.ref);
      refresh();
      setNotice("Eligible project linked.");
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Project link not confirmed. Refresh before retrying."
      );
    } finally {
      setLinking(false);
    }
  };

  const unlink = async (linkRef: string) => {
    if (!selected || acting) return;
    setActing(true);
    setError("");
    try {
      await api("/" + selected.ref + "/project-links", "DELETE", {
        requestKey: crypto.randomUUID(),
        expectedRevision: selected.revision,
        linkRef,
      });
      await choose(selected.ref);
      refresh();
      setNotice("Project link ended; historical association retained.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not end project link");
    } finally {
      setActing(false);
    }
  };

  const changeLifecycle = async () => {
    if (!selected || acting || reason.trim().length < 3) return;
    setActing(true);
    setError("");
    try {
      await api("/" + selected.ref + "/lifecycle", "PATCH", {
        requestKey: crypto.randomUUID(),
        expectedRevision: selected.revision,
        lifecycle: selected.lifecycle === "ACTIVE" ? "INACTIVE" : "ACTIVE",
        reason,
      });
      await choose(selected.ref);
      refresh();
      setReason("");
      setNotice("Beneficiary lifecycle updated.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not confirm lifecycle change");
    } finally {
      setActing(false);
    }
  };

  const revoke = async () => {
    if (!selected || acting || reason.trim().length < 3) return;
    setActing(true);
    setError("");
    try {
      await api("/" + selected.ref + "/revoke-consent", "POST", {
        requestKey: crypto.randomUUID(),
        expectedRevision: selected.revision,
        reason,
      });
      await choose(selected.ref);
      refresh();
      setReason("");
      setNotice("Consent withdrawn. Contact details are restricted.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not confirm consent withdrawal");
    } finally {
      setActing(false);
    }
  };

  const handleExportCsv = async (aidHistory: boolean) => {
    if (!canExportReports || exportBusy) return;
    setExportBusy(true);
    setError("");
    setNotice("");
    try {
      const lifecycle = tab === "ACTIVE" || tab === "INACTIVE" ? tab : "";
      const verification = [
        "VERIFIED",
        "PENDING",
        "DRAFT",
        "SUBMITTED",
        "UNDER_REVIEW",
        "RETURNED",
        "REJECTED",
      ].includes(tab)
        ? tab
        : "";
      const res = await fetch("/api/beneficiaries/report-export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...appliedFilters,
          q: search,
          branchRef: branch,
          lifecycle,
          verification,
          exportKind: aidHistory ? "AID_HISTORY" : "REGISTER",
        }),
        cache: "no-store",
      });
      if (!res.ok) throw Error("Export not permitted or unavailable.");
      const v = (await res.json()) as { csv: string; rows: number; hasMore: boolean };
      const url = URL.createObjectURL(new Blob([v.csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = aidHistory ? "assistance-history.csv" : "beneficiary-register.csv";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setNotice(
        `${v.rows} rows exported` + (v.hasMore ? "; 500-row cap reached, narrow filters." : ".")
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Export unavailable");
    } finally {
      setExportBusy(false);
    }
  };

  const applyCurrentFilters = () => {
    setSearch(q.trim());
    setTab(statusFilter || "ALL");
    setAppliedFilters({
      gender: genderFilter,
      ageGroup: ageFilter,
      type: typeFilter,
      stateRef: stateFilter,
      districtRef: districtFilter,
      blockRef: blockFilter,
      category: categoryFilter,
      registeredFrom: fromFilter,
      registeredTo: toFilter,
      projectRef: projectFilter,
      campaignRef: campaignFilter,
    });
    setCursor("");
    setSeen([]);
  };

  const resetAllFilters = () => {
    setQ("");
    setSearch("");
    setBranch("");
    setTab("ALL");
    setStatusFilter("ALL");
    setGenderFilter("");
    setAgeFilter("");
    setTypeFilter("");
    setStateFilter("");
    setDistrictFilter("");
    setBlockFilter("");
    setCategoryFilter("");
    setFromFilter("");
    setToFilter("");
    setCampaignFilter("");
    setFilterCampaigns([]);
    setProjectFilter("");
    setProjectSearch("");
    setAppliedFilters(EMPTY_APPLIED_FILTERS);
    setCursor("");
    setSeen([]);
  };

  const activeFilterCount = useMemo(() => {
    let c = search ? 1 : 0;
    if (branch) c++;
    if (tab !== "ALL") c++;
    for (const val of Object.values(appliedFilters)) {
      if (val.trim()) c++;
    }
    return c;
  }, [search, branch, tab, appliedFilters]);

  const reportFilterParams = useMemo(
    () => ({
      ...appliedFilters,
      q: search,
      branchRef: branch,
      lifecycle: tab === "ACTIVE" || tab === "INACTIVE" ? tab : "",
      verification: [
        "VERIFIED",
        "PENDING",
        "DRAFT",
        "SUBMITTED",
        "UNDER_REVIEW",
        "RETURNED",
        "REJECTED",
      ].includes(tab)
        ? tab
        : "",
    }),
    [appliedFilters, search, branch, tab]
  );

  // Render Add / Edit Beneficiary Form
  if (mode) {
    return (
      <section className="cg-ben-root" aria-label="Beneficiary intake form">
        {notice && (
          <div role="status" className="cg-ben-alert cg-ben-alert-success">
            <span>{notice}</span>
          </div>
        )}
        {error && (
          <div role="alert" className="cg-ben-alert cg-ben-alert-error">
            <span>{error}</span>
          </div>
        )}
        <BeneficiaryForm
          mode={mode}
          step={wizardStep}
          onStepChange={setWizardStep}
          form={form}
          onUpdateField={updateFormField}
          onSetForm={setForm}
          opts={opts}
          districts={districts}
          blocks={blocks}
          selected={selected}
          canLinkProjects={canLinkProjects}
          canReadEvidence={canReadEvidence}
          canUploadEvidence={canUploadEvidence}
          canSubmitVerification={canSubmitVerification}
          intakeProjects={intakeProjects}
          intakeSelected={intakeSelected}
          onToggleIntakeProject={(opt, checked) =>
            setIntakeSelected((xs) =>
              checked ? [...xs, opt] : xs.filter((y) => y.value !== opt.value)
            )
          }
          intakeQuery={intakeQuery}
          onIntakeQueryChange={setIntakeQuery}
          intakeProjectLoading={intakeProjectLoading}
          intakeProjectIssue={intakeProjectIssue}
          stagedDocs={stagedDocs}
          onAddStagedDocs={handleAddStagedDocs}
          onRemoveStagedDoc={(id) => setStagedDocs((xs) => xs.filter((d) => d.id !== id))}
          existingDocs={existingDocs}
          existingDocsLoading={existingDocsLoading}
          duplicates={duplicates}
          checkingDuplicates={checkingDuplicates}
          onCheckDuplicates={() => void checkDuplicates()}
          saving={saving}
          formError={formError}
          fieldErrors={fieldErrors}
          onClearErrors={() => {
            if (formError) setFormError("");
            if (Object.keys(fieldErrors).length) setFieldErrors({});
          }}
          onSetValidationError={(summary, fields) => {
            setFormError(summary);
            setFieldErrors(fields);
          }}
          onBackToList={() => {
            if (initialMode === "create") {
              router.push("/admin/beneficiaries");
            } else {
              setMode(null);
            }
          }}
          onReset={() => openForm(mode)}
          onSave={(submitAfter) => void save(submitAfter)}
          actorDisplayName={actorDisplayName}
          actorRoleName={actorRoleName}
        />
      </section>
    );
  }

  // Render Dedicated Full Detail Route (/admin/beneficiaries/[ref])
  if (initialRef) {
    const enterAnim = (delay = 0) =>
      reduceMotion
        ? {}
        : {
            initial: { opacity: 0, y: 8 },
            animate: { opacity: 1, y: 0 },
            transition: { duration: 0.22, delay, ease: [0.22, 1, 0.36, 1] as const },
          };

    const profileField = (label: string, rawVal: string | null | undefined, fallbackText = "Not recorded") => {
      const displayVal = rawVal && rawVal.trim() ? rawVal : fallbackText;
      const isMuted = !rawVal || !rawVal.trim();
      return (
        <div className="cg-ben-kv-item" key={label}>
          <small>{label}</small>
          <strong className={isMuted ? "is-muted" : undefined}>{displayVal}</strong>
        </div>
      );
    };

    const reasonValid = reason.trim().length >= 3;

    return (
      <section className="cg-ben-root cg-ben-detail-wrap" aria-label="Private beneficiary details">
        <div className="cg-ben-detail-topbar">
          <div className="cg-ben-detail-topbar-title">
            <nav className="cg-ben-breadcrumb" aria-label="Breadcrumb">
              <a href="/admin/beneficiaries">Beneficiaries</a>
              <span aria-hidden="true">/</span>
              <span>Details</span>
            </nav>
            <h2 className="cg-ben-detail-page-title">Beneficiary Details</h2>
          </div>
          <a className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm" href="/admin/beneficiaries">
            <ArrowLeft size={14} aria-hidden="true" />
            <span>Back to Beneficiaries</span>
          </a>
        </div>

        {error && (
          <div role="alert" className="cg-ben-alert cg-ben-alert-error">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <AlertCircle size={15} style={{ flexShrink: 0 }} aria-hidden="true" />
              <span>{error}</span>
            </span>
          </div>
        )}
        {notice && (
          <div role="status" className="cg-ben-alert cg-ben-alert-success">
            <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
              <CheckCircle2 size={15} style={{ flexShrink: 0 }} aria-hidden="true" />
              <span>{notice}</span>
            </span>
          </div>
        )}

        {detailLoading ? (
          <div style={{ display: "grid", gap: 16 }} role="status" aria-label="Loading beneficiary details">
            <div className="cg-ben-detail-hero">
              <div style={{ display: "flex", alignItems: "center", gap: 14, flex: 1 }}>
                <div className="cg-ben-skeleton" style={{ width: 56, height: 56, borderRadius: 12 }} />
                <div style={{ display: "grid", gap: 8, flex: 1, maxWidth: 320 }}>
                  <div className="cg-ben-skeleton" style={{ height: 14, width: 110 }} />
                  <div className="cg-ben-skeleton" style={{ height: 22, width: "80%" }} />
                  <div className="cg-ben-skeleton" style={{ height: 18, width: 210 }} />
                </div>
              </div>
              <div className="cg-ben-skeleton" style={{ height: 36, width: 132 }} />
            </div>
            <div className="cg-ben-detail-columns">
              <div className="cg-ben-detail-col">
                <div className="cg-ben-detail-card">
                  <div className="cg-ben-skeleton" style={{ height: 20, width: "45%" }} />
                  <div className="cg-ben-skeleton" style={{ height: 160, width: "100%" }} />
                </div>
                <div className="cg-ben-detail-card">
                  <div className="cg-ben-skeleton" style={{ height: 20, width: "40%" }} />
                  <div className="cg-ben-skeleton" style={{ height: 80, width: "100%" }} />
                </div>
              </div>
              <div className="cg-ben-detail-col">
                <div className="cg-ben-detail-card">
                  <div className="cg-ben-skeleton" style={{ height: 20, width: "50%" }} />
                  <div className="cg-ben-skeleton" style={{ height: 120, width: "100%" }} />
                </div>
                <div className="cg-ben-detail-card">
                  <div className="cg-ben-skeleton" style={{ height: 20, width: "45%" }} />
                  <div className="cg-ben-skeleton" style={{ height: 90, width: "100%" }} />
                </div>
              </div>
            </div>
          </div>
        ) : !selected ? (
          <div className="cg-ben-detail-card cg-ben-empty-box">
            <p style={{ margin: 0 }}>Beneficiary details could not be confirmed.</p>
            <button
              type="button"
              className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
              onClick={() => void choose(initialRef)}
            >
              Retry
            </button>
          </div>
        ) : (
          <div className="cg-beneficiary-sections">
            {/* Full-Width Beneficiary Profile Header Hero */}
            <motion.div className="cg-ben-detail-hero" {...enterAnim(0)}>
              <div className="cg-ben-hero-identity">
                <span className="cg-ben-hero-avatar" aria-hidden="true">
                  {selected.name
                    .split(/\s+/)
                    .filter(Boolean)
                    .slice(0, 2)
                    .map((x) => x[0]?.toUpperCase())
                    .join("") || "B"}
                </span>
                <div className="cg-ben-hero-meta">
                  <div className="cg-ben-hero-ref-row">
                    <a
                      className="cg-ben-hero-ref"
                      href={"/admin/beneficiaries/"+selected.ref}
                      title="Canonical beneficiary profile link"
                    >
                      {selected.reference}
                    </a>
                  </div>
                  <h2 className="cg-ben-hero-name">{selected.name}</h2>
                  <div className="cg-ben-hero-badges">
                    <span className={`cg-ben-badge cg-ben-badge-${statusTone(selected.verification)}`}>
                      Verification: {nice(selected.verification)}
                    </span>
                    <span className={`cg-ben-badge cg-ben-badge-${statusTone(selected.lifecycle)}`}>
                      Lifecycle: {nice(selected.lifecycle)}
                    </span>
                    <span className="cg-ben-badge cg-ben-badge-neutral">
                      Revision {selected.revision}
                    </span>
                  </div>
                </div>
              </div>

              {canManage && !selected.consentRevoked && selected.lifecycle === "ACTIVE" && (
                <div className="cg-ben-hero-actions">
                  <button
                    type="button"
                    className="cg-ben-btn cg-ben-btn-primary"
                    onClick={() => openForm("edit")}
                  >
                    <Edit3 size={15} aria-hidden="true" />
                    <span>Edit beneficiary</span>
                  </button>
                </div>
              )}
            </motion.div>

            {/* Balanced Two-Column Layout Grid */}
            <div className="cg-ben-detail-columns">
              {/* Left Primary Flow Column */}
              <motion.div className="cg-ben-detail-col" {...enterAnim(0.04)}>
                {/* Profile & Additional Information */}
                <section className="cg-ben-detail-card">
                  <div className="cg-ben-card-head">
                    <div className="cg-ben-card-title-group">
                      <span className="cg-ben-card-icon" aria-hidden="true">
                        <User size={16} />
                      </span>
                      <div>
                        <h3>Profile &amp; Additional Information</h3>
                        <p className="cg-ben-card-subtitle">
                          Verified demographic, contact, household and audit attribution fields.
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="cg-ben-kv-grid">
                    {profileField("Beneficiary Type", selected.beneficiaryType, "Not specified")}
                    {profileField("Category", selected.beneficiaryCategory, "Not specified")}
                    <div className="cg-ben-kv-item">
                      <small>Gender &amp; Age Group</small>
                      <strong>
                        {nice(selected.gender)} · {nice(selected.ageGroup)}
                        {typeof selected.age === "number" ? ` (${selected.age} yrs)` : ""}
                      </strong>
                    </div>
                    {profileField(
                      "Contact Mobile",
                      selected.contactMobile,
                      "Not recorded / restricted"
                    )}
                    <div className="cg-ben-kv-item">
                      <small>Consent Status</small>
                      <strong>
                        {selected.consentRevoked ? "Withdrawn" : nice(selected.consentKind)}
                      </strong>
                    </div>
                    <div className="cg-ben-kv-item">
                      <small>Branch</small>
                      <strong>{selected.branchName ?? "Foundation-wide"}</strong>
                    </div>

                    {!selected.consentRevoked && (
                      <>
                        {profileField("Date of Birth", selected.dateOfBirth)}
                        {profileField("Alternate Mobile", selected.alternateMobile)}
                        {profileField("Email", selected.email)}
                        {profileField(
                          "Location",
                          [
                            selected.village,
                            selected.blockName,
                            selected.districtName,
                            selected.stateName,
                          ]
                            .filter(Boolean)
                            .join(", ")
                        )}
                        {profileField("Full Address", selected.address)}
                        {profileField(
                          "Identity Proof",
                          selected.identityProofType
                            ? `${selected.identityProofType} (•••• ${selected.identityProofLastFour ?? ""})`
                            : null
                        )}
                        {profileField(
                          "Guardian / Father's Name",
                          selected.guardianName ?? selected.representativeName
                        )}
                        {profileField("Mother's Name", selected.motherName)}
                        {profileField("Guardian Occupation", selected.guardianOccupation)}
                        {profileField(
                          "Annual Income & Group",
                          [
                            selected.annualFamilyIncome ? `₹${selected.annualFamilyIncome}` : null,
                            selected.incomeGroup,
                          ]
                            .filter(Boolean)
                            .join(" · ")
                        )}
                        {profileField("Registered By", selected.registeredBy, "—")}
                        {profileField(
                          "Last Submitted By",
                          selected.lastSubmittedBy
                            ? `${selected.lastSubmittedBy}${
                                selected.lastSubmittedAt
                                  ? ` (${new Date(selected.lastSubmittedAt).toLocaleDateString("en-IN")})`
                                  : ""
                              }`
                            : null,
                          "Not submitted"
                        )}
                        {selected.remarks && (
                          <div className="cg-ben-kv-item cg-ben-remarks-callout">
                            <small>Remarks</small>
                            <strong>{selected.remarks}</strong>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                </section>

                {/* Planned Project & Benefit Details captured at intake */}
                {!selected.consentRevoked && (
                  <section className="cg-ben-detail-card">
                    <div className="cg-ben-card-head">
                      <div className="cg-ben-card-title-group">
                        <span className="cg-ben-card-icon" aria-hidden="true">
                          <Gift size={16} />
                        </span>
                        <div>
                          <h3>Planned Benefit &amp; Scheme Details</h3>
                          <p className="cg-ben-card-subtitle">
                            Support scheme, assistance classification and planned line-item estimates.
                          </p>
                        </div>
                      </div>
                      <span className="cg-ben-badge cg-ben-badge-info">
                        {selected.plannedBenefitAmountMinor
                          ? formatInrMinor(selected.plannedBenefitAmountMinor)
                          : "₹0"}
                      </span>
                    </div>

                    <div className="cg-ben-kv-grid">
                      {profileField("Benefit / Scheme", selected.benefitScheme)}
                      {profileField("Assistance Type", selected.assistanceType)}
                      <div className="cg-ben-kv-item">
                        <small>Total Planned Benefit</small>
                        <strong>
                          {selected.plannedBenefitAmountMinor
                            ? formatInrMinor(selected.plannedBenefitAmountMinor)
                            : "₹0"}
                        </strong>
                      </div>
                    </div>

                    {!!selected.benefitItems?.length && (
                      <div className="cg-ben-benefit-table-wrap">
                        <table className="cg-ben-benefit-table">
                          <thead>
                            <tr>
                              <th>#</th>
                              <th>Benefit Item / Support</th>
                              <th>Qty</th>
                              <th>Unit Amount (₹)</th>
                              <th>Total Amount (₹)</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selected.benefitItems.map((it, idx) => (
                              <tr key={it.ref ?? idx}>
                                <td>{it.lineOrder ?? idx + 1}</td>
                                <td>{it.itemLabel}</td>
                                <td>{it.quantity}</td>
                                <td>{formatInrMinor(it.unitAmountMinor)}</td>
                                <td>
                                  <strong>{formatInrMinor(it.totalAmountMinor)}</strong>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </section>
                )}

                {/* Evidence & Documents (single unified card surface — no nested border) */}
                <div className="cg-ben-evidence-wrap">
                  {canReadEvidence&&!selected.consentRevoked && selected.lifecycle === "ACTIVE" ? (
                    <ProjectCoverPanel
                      key={selected.ref + ":" + selected.revision}
                      projectRef={selected.ref}
                      version={selected.revision}
                      sourceKind="beneficiary"
                      canUpload={canUploadEvidence && (canManage || canDeliverAssistance)}
                    />
                  ) : (
                    <section className="cg-ben-detail-card">
                      <div className="cg-ben-card-head">
                        <div className="cg-ben-card-title-group">
                          <span className="cg-ben-card-icon" aria-hidden="true">
                            <ShieldCheck size={16} />
                          </span>
                          <div>
                            <h3>Evidence &amp; Documents</h3>
                          </div>
                        </div>
                      </div>
                      <div className="cg-ben-empty-subtle">
                        <span>Evidence is not available for the current record or permissions.</span>
                      </div>
                    </section>
                  )}
                </div>

                {/* Assistance & Delivery (single unified card surface — no nested border) */}
                {canViewAssistance&&!selected.consentRevoked && (
                  <div className="cg-ben-assistance-wrap">
                    <AssistancePanel
                      key={selected.ref + ":" + selected.revision}
                      beneficiary={selected}
                      canManage={canManageAssistance}
                      canReview={canReviewAssistance}
                      canDeliver={canDeliverAssistance}
                      canStock={canIssueStock}
                      canFinance={canPreparePayment}
                      canEvidence={canReadEvidence}
                    />
                  </div>
                )}
              </motion.div>

              {/* Right Governance, Verification & History Column */}
              <motion.div className="cg-ben-detail-col" {...enterAnim(0.08)}>
                {/* CG-03 Verification & Approval */}
                <section className="cg-ben-detail-card">
                  <div className="cg-ben-card-head">
                    <div className="cg-ben-card-title-group">
                      <span className="cg-ben-card-icon" aria-hidden="true">
                        <ShieldCheck size={16} />
                      </span>
                      <div>
                        <h3>Verification &amp; Approval</h3>
                        <p className="cg-ben-card-subtitle">
                          Independent governance review &amp; approval workflow.
                        </p>
                      </div>
                    </div>
                  </div>

                  {selected.verification !== "VERIFIED" && (
                    <div className="cg-ben-soft-note">
                      <Info size={15} style={{ flexShrink: 0, marginTop: 1, color: "#1d4ed8" }} aria-hidden="true" />
                      <span>
                        Independent verification requires the CG-03 reviewer workflow. This screen never self-approves.
                      </span>
                    </div>
                  )}

                  {!review ? (
                    <div role="status" className="cg-ben-case-strip">
                      <span style={{ color: "#475569" }}>Independent verification unavailable.</span>
                      <button
                        type="button"
                        className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
                        onClick={() => void choose(selected.ref)}
                      >
                        Refresh details
                      </button>
                    </div>
                  ) : (
                    <div style={{ display: "grid", gap: 12 }}>
                      <div className="cg-ben-case-strip">
                        <div>
                          <strong style={{ color: "#334155" }}>CG-03 Case:</strong>{" "}
                          <span style={{ fontWeight: 600 }}>{review.caseNumber ?? "Not submitted"}</span>
                        </div>
                        <span className={`cg-ben-badge cg-ben-badge-${statusTone(review.status)}`}>
                          {nice(review.status)}
                        </span>
                      </div>

                      {canSubmitVerification &&
                        !selected.consentRevoked &&
                        selected.lifecycle === "ACTIVE" &&
                        ["DRAFT", "RETURNED", "REJECTED"].includes(selected.verification) && (
                          <div>
                            <button
                              type="button"
                              className="cg-ben-btn cg-ben-btn-primary"
                              style={{ width: "100%" }}
                              disabled={verificationBusy}
                              onClick={() => void submitVerification()}
                            >
                              {verificationBusy ? (
                                <Loader2 size={15} className="cg-ben-spin" aria-hidden="true" />
                              ) : (
                                <Send size={14} aria-hidden="true" />
                              )}
                              <span>
                                {verificationBusy
                                  ? "Submitting for verification…"
                                  : "Submit for independent verification"}
                              </span>
                            </button>
                          </div>
                        )}

                      {canReviewVerification&&review.canReview && review.caseRef && (
                        <div className="cg-ben-review-box">
                          <label className="cg-ben-field">
                            <span className="cg-ben-field-label">Review decision</span>
                            <select
                              className="cg-ben-select"
                              value={reviewAction}
                              onChange={(e) => {
                                setReviewAction(e.target.value);
                                decisionKey.current = crypto.randomUUID();
                              }}
                            >
                              {["APPROVE", "RETURN", "REJECT"].map((x) => (
                                <option key={x} value={x}>
                                  {nice(x)}
                                </option>
                              ))}
                            </select>
                          </label>
                          <label className="cg-ben-field">
                            <span className="cg-ben-field-label">Review remarks</span>
                            <textarea
                              className="cg-ben-textarea"
                              rows={2}
                              maxLength={500}
                              placeholder="Enter reviewer observations or return reason"
                              value={reviewRemarks}
                              onChange={(e) => setReviewRemarks(e.target.value)}
                            />
                          </label>
                          <label className="cg-ben-field">
                            <span className="cg-ben-field-label">Current Foundation password</span>
                            <input
                              type="password"
                              autoComplete="off"
                              className="cg-ben-input"
                              placeholder="Re-enter Foundation password"
                              value={reviewPassword}
                              onChange={(e) => setReviewPassword(e.target.value)}
                            />
                          </label>
                          <button
                            type="button"
                            className="cg-ben-btn cg-ben-btn-primary"
                            style={{ width: "100%" }}
                            disabled={
                              verificationBusy ||
                              reviewPassword.length < 8 ||
                              (reviewAction !== "APPROVE" && reviewRemarks.trim().length < 3)
                            }
                            onClick={() => void decideVerification()}
                          >
                            {verificationBusy && (
                              <Loader2 size={14} className="cg-ben-spin" aria-hidden="true" />
                            )}
                            <span>Confirm independent decision</span>
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </section>

                {/* Linked Projects */}
                <section className="cg-ben-detail-card">
                  <div className="cg-ben-card-head">
                    <div className="cg-ben-card-title-group">
                      <span className="cg-ben-card-icon" aria-hidden="true">
                        <FolderKanban size={16} />
                      </span>
                      <div>
                        <h3>Linked Projects</h3>
                        <p className="cg-ben-card-subtitle">
                          Active branch programs associated with this beneficiary.
                        </p>
                      </div>
                    </div>
                    <span className="cg-ben-badge cg-ben-badge-neutral">
                      {selected.projectLinks?.length ?? 0} linked
                    </span>
                  </div>

                  <div style={{ display: "grid", gap: 10 }}>
                    {selected.projectLinks?.length ? (
                      selected.projectLinks.map((x) => (
                        <div key={x.ref} className="cg-ben-link-row">
                          {canLinkProjects ? (
                            <a
                              className="cg-ben-text-link"
                              href={"/admin/projects/" + x.projectRef}
                              style={{ minWidth: 0, overflowWrap: "anywhere" }}
                            >
                              <span>{x.projectName}</span>
                              <ExternalLink size={12} aria-hidden="true" />
                            </a>
                          ) : (
                            <span style={{ fontWeight: 600, fontSize: 13 }}>{x.projectName}</span>
                          )}
                          {canLinkProjects && !selected.consentRevoked && (
                            <button
                              type="button"
                              className="cg-ben-btn cg-ben-btn-danger-outline cg-ben-btn-sm"
                              disabled={acting}
                              onClick={() => void unlink(x.ref)}
                            >
                              Unlink
                            </button>
                          )}
                        </div>
                      ))
                    ) : (
                      <div className="cg-ben-empty-subtle">
                        <span>No eligible project linked. A project is optional.</span>
                      </div>
                    )}

                    {canLinkProjects && !selected.consentRevoked && selected.lifecycle === "ACTIVE" && (
                      <div className="cg-ben-project-link-bar">
                        <select
                          aria-label="Eligible active project"
                          className="cg-ben-select"
                          value={projectRef}
                          onChange={(e) => {
                            setProjectRef(e.target.value);
                            setLinkKey(crypto.randomUUID());
                          }}
                        >
                          <option value="">Choose an eligible project</option>
                          {projects
                            .filter(
                              (x) => !selected.projectLinks?.some((y) => y.projectRef === x.value)
                            )
                            .map((x) => (
                              <option key={x.value} value={x.value}>
                                {x.label}
                              </option>
                            ))}
                        </select>
                        <button
                          type="button"
                          className="cg-ben-btn cg-ben-btn-primary"
                          disabled={!projectRef || linking}
                          onClick={() => void link()}
                        >
                          {linking && <Loader2 size={14} className="cg-ben-spin" aria-hidden="true" />}
                          <span>{linking ? "Linking…" : "Link"}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </section>

                {/* Source History */}
                <section className="cg-ben-detail-card">
                  <div className="cg-ben-card-head">
                    <div className="cg-ben-card-title-group">
                      <span className="cg-ben-card-icon" aria-hidden="true">
                        <History size={16} />
                      </span>
                      <div>
                        <h3>Source History</h3>
                        <p className="cg-ben-card-subtitle">
                          Profile edits, linking &amp; lifecycle command audit trail.
                        </p>
                      </div>
                    </div>
                  </div>

                  {actionHistory.length ? (
                    <div className="cg-ben-timeline-list">
                      {actionHistory.map((entry, i) => (
                        <div key={i} className="cg-ben-timeline-item">
                          <div className="cg-ben-timeline-top">
                            <div className="cg-ben-timeline-meta">
                              <strong style={{ color: "#0f172a" }}>{nice(entry.action)}</strong>
                              <span className="cg-ben-badge cg-ben-badge-neutral">
                                Rev {entry.revision}
                              </span>
                            </div>
                            <span className="cg-ben-timeline-time">
                              {new Date(entry.at).toLocaleString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </div>
                          {entry.reason && (
                            <p style={{ margin: "2px 0 0", color: "#475569", lineHeight: 1.4 }}>
                              {entry.reason}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="cg-ben-empty-subtle">
                      <span>No action history is available.</span>
                    </div>
                  )}
                </section>

                {/* Verification History */}
                <section className="cg-ben-detail-card">
                  <div className="cg-ben-card-head">
                    <div className="cg-ben-card-title-group">
                      <span className="cg-ben-card-icon" aria-hidden="true">
                        <ClipboardCheck size={16} />
                      </span>
                      <div>
                        <h3>Verification History</h3>
                        <p className="cg-ben-card-subtitle">
                          Submissions and independent review decisions.
                        </p>
                      </div>
                    </div>
                  </div>

                  {verificationHistory.length ? (
                    <div className="cg-ben-timeline-list">
                      {verificationHistory.map((entry, i) => (
                        <div key={i} className="cg-ben-timeline-item">
                          <div className="cg-ben-timeline-top">
                            <div className="cg-ben-timeline-meta">
                              <span className={`cg-ben-badge cg-ben-badge-${statusTone(entry.decision)}`}>
                                {nice(entry.decision)}
                              </span>
                              <span className="cg-ben-badge cg-ben-badge-neutral">
                                Rev {entry.sourceRevision}
                              </span>
                            </div>
                            <span className="cg-ben-timeline-time">
                              {new Date(entry.at).toLocaleString("en-IN", {
                                day: "2-digit",
                                month: "short",
                                year: "numeric",
                                hour: "2-digit",
                                minute: "2-digit",
                              })}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="cg-ben-empty-subtle">
                      <span>Not submitted for independent verification yet.</span>
                    </div>
                  )}
                </section>

                {/* Status & Consent Governance */}
                {(canManageLifecycle || canRevoke) && (
                  <section className="cg-ben-detail-card">
                    <div className="cg-ben-card-head">
                      <div className="cg-ben-card-title-group">
                        <span className="cg-ben-card-icon is-danger" aria-hidden="true">
                          <ShieldAlert size={16} />
                        </span>
                        <div>
                          <h3>Status &amp; Consent Governance</h3>
                          <p className="cg-ben-card-subtitle">
                            Manage active lifecycle or permanently record beneficiary consent withdrawal.
                          </p>
                        </div>
                      </div>
                    </div>

                    <div style={{ display: "grid", gap: 12 }}>
                      <label className="cg-ben-field">
                        <span className="cg-ben-field-label">Reason for status or consent change</span>
                        <input
                          className="cg-ben-input"
                          value={reason}
                          maxLength={300}
                          placeholder="Enter minimum 3 characters for audit trail"
                          onChange={(e) => setReason(e.target.value)}
                        />
                        <span className="cg-ben-field-hint">
                          {reasonValid
                            ? "Reason ready for audit logging."
                            : "Enter at least 3 characters to enable lifecycle or consent actions."}
                        </span>
                      </label>

                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        {canManageLifecycle && (
                          <button
                            type="button"
                            className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
                            style={{ flex: "1 1 130px" }}
                            disabled={acting || !reasonValid}
                            onClick={() => void changeLifecycle()}
                          >
                            {acting && <Loader2 size={13} className="cg-ben-spin" aria-hidden="true" />}
                            <span>{selected.lifecycle === "ACTIVE" ? "Mark inactive" : "Reactivate"}</span>
                          </button>
                        )}
                        {canRevoke && !selected.consentRevoked && (
                          <button
                            type="button"
                            className="cg-ben-btn cg-ben-btn-danger-outline cg-ben-btn-sm"
                            style={{ flex: "1 1 180px" }}
                            disabled={acting || !reasonValid}
                            onClick={() => void revoke()}
                          >
                            {acting && <Loader2 size={13} className="cg-ben-spin" aria-hidden="true" />}
                            <span>Record consent withdrawal</span>
                          </button>
                        )}
                      </div>
                    </div>
                  </section>
                )}
              </motion.div>
            </div>
          </div>
        )}
      </section>
    );
  }

  // Render Reference 1 Beneficiaries Dashboard (/admin/beneficiaries)
  return (
    <section className="cg-ben-root" aria-label="Private beneficiaries">
      <BeneficiariesKpis summary={page?.summary} loading={busyList} />

      <div className="cg-ben-dash-grid">
        <div className="cg-ben-dash-main">
          <BeneficiariesFilters
            showFilters={showFilters}
            onToggleShow={() => setShowFilters((v) => !v)}
            opts={opts}
            canViewAssistance={canViewAssistance}
            busyList={busyList}
            q={q}
            onQChange={setQ}
            branch={branch}
            onBranchChange={(nextBranch) => {
              detailSeq.current++;
              setDetailLoading(false);
              setSelected(null);
              setReview(null);
              setBranch(nextBranch);
              setProjectFilter("");
              setFilterProjects([]);
              setCampaignFilter("");
              setFilterCampaigns([]);
              setAppliedFilters((f) => ({ ...f, projectRef: "", campaignRef: "" }));
              setCursor("");
              setSeen([]);
            }}
            projectFilter={projectFilter}
            onProjectFilterChange={(val) => {
              setProjectFilter(val);
              setCampaignFilter("");
              setFilterCampaigns([]);
            }}
            filterProjects={filterProjects}
            projectSearch={projectSearch}
            onProjectSearchChange={setProjectSearch}
            onLoadProjectFilters={() => void loadProjectFilters()}
            categoryFilter={categoryFilter}
            onCategoryFilterChange={setCategoryFilter}
            typeFilter={typeFilter}
            onTypeFilterChange={setTypeFilter}
            statusFilter={statusFilter}
            onStatusFilterChange={setStatusFilter}
            stateFilter={stateFilter}
            onStateFilterChange={(val) => {
              setStateFilter(val);
              setDistrictFilter("");
              setBlockFilter("");
            }}
            districtFilter={districtFilter}
            onDistrictFilterChange={(val) => {
              setDistrictFilter(val);
              setBlockFilter("");
            }}
            blockFilter={blockFilter}
            onBlockFilterChange={setBlockFilter}
            filterDistricts={filterDistricts}
            filterBlocks={filterBlocks}
            genderFilter={genderFilter}
            onGenderFilterChange={setGenderFilter}
            ageFilter={ageFilter}
            onAgeFilterChange={setAgeFilter}
            fromFilter={fromFilter}
            onFromFilterChange={setFromFilter}
            toFilter={toFilter}
            onToFilterChange={setToFilter}
            campaignFilter={campaignFilter}
            onCampaignFilterChange={setCampaignFilter}
            filterCampaigns={filterCampaigns}
            onLoadCampaignFilters={() => void loadCampaignFilters()}
            activeFilterCount={activeFilterCount}
            onApply={applyCurrentFilters}
            onReset={resetAllFilters}
          />

          {notice && (
            <div role="status" className="cg-ben-alert cg-ben-alert-success">
              <span>{notice}</span>
            </div>
          )}
          {error && (
            <div role="alert" className="cg-ben-alert cg-ben-alert-error">
              <span>{error}</span>
            </div>
          )}

          <BeneficiariesTableSection
            tab={tab}
            onTabChange={(nextTab) => {
              setTab(nextTab);
              setStatusFilter(nextTab);
              setCursor("");
              setSeen([]);
            }}
            page={page}
            busyList={busyList}
            onRetry={refresh}
            selectedRef={selected?.ref ?? null}
            onSelectRow={(refId) => void choose(refId)}
            canManage={canManage}
            canExportReports={canExportReports}
            canViewAssistance={canViewAssistance}
            onAddBeneficiary={() => router.push("/admin/beneficiaries/new")}
            exportBusy={exportBusy}
            onExportCsv={(aidHistory) => void handleExportCsv(aidHistory)}
            seen={seen}
            cursor={cursor}
            onPreviousPage={() => {
              setCursor(seen[seen.length - 1]);
              setSeen((x) => x.slice(0, -1));
            }}
            onNextPage={() => {
              if (!page?.nextCursor) return;
              setSeen((x) => [...x, cursor]);
              setCursor(page.nextCursor);
            }}
            activities={activities}
            activitiesLoading={activitiesLoading}
            showAllActivities={showAllActivities}
            onToggleShowAllActivities={() => setShowAllActivities((v) => !v)}
          />
        </div>

        <BeneficiariesSidePanels
          page={page}
          selected={selected}
          detailLoading={detailLoading}
          review={review}
          canManage={canManage}
          canSubmitVerification={canSubmitVerification}
          canReviewVerification={canReviewVerification}
          verificationBusy={verificationBusy}
          onSubmitVerification={() => void submitVerification()}
          reviewAction={reviewAction}
          onReviewActionChange={(val) => {
            setReviewAction(val);
            decisionKey.current = crypto.randomUUID();
          }}
          reviewRemarks={reviewRemarks}
          onReviewRemarksChange={setReviewRemarks}
          reviewPassword={reviewPassword}
          onReviewPasswordChange={setReviewPassword}
          onDecideVerification={() => void decideVerification()}
          onEditSelected={() => openForm("edit")}
          onRefreshSelected={() => {
            if (selected) void choose(selected.ref);
          }}
          canViewAssistance={canViewAssistance}
          canExportReports={canExportReports}
          reportFilterParams={reportFilterParams}
          onFilterByProject={(pRef, pLabel) => {
            setProjectFilter(pRef);
            setFilterProjects((xs) =>
              xs.some((x) => x.value === pRef) ? xs : [...xs, { value: pRef, label: pLabel }]
            );
            setCampaignFilter("");
            setFilterCampaigns([]);
            setAppliedFilters((f) => ({ ...f, projectRef: pRef, campaignRef: "" }));
            setCursor("");
            setSeen([]);
          }}
        />
      </div>
    </section>
  );
}
