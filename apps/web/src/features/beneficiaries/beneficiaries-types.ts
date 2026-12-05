export type BenefitItemRow = {
  ref?: string;
  lineOrder?: number;
  itemLabel: string;
  quantity: string;
  unitAmountMinor: string;
  totalAmountMinor: string;
};

export type BenefitItemDraft = {
  id: string;
  itemLabel: string;
  quantity: string;
  unitAmountRupees: string;
};

export type BeneficiaryItem = {
  identityProofType?: string | null;
  identityProofLastFour?: string | null;
  registeredBy?: string | null;
  lastSubmittedBy?: string | null;
  lastSubmittedAt?: string | null;
  dateOfBirth?: string | null;
  age?: number | null;
  alternateMobile?: string | null;
  email?: string | null;
  village?: string | null;
  address?: string | null;
  guardianName?: string | null;
  motherName?: string | null;
  guardianOccupation?: string | null;
  annualFamilyIncome?: string | null;
  incomeGroup?: string | null;
  remarks?: string | null;
  benefitScheme?: string | null;
  assistanceType?: string | null;
  plannedBenefitAmountMinor?: string | null;
  benefitItems?: BenefitItemRow[];
  stateName?: string | null;
  districtName?: string | null;
  blockName?: string | null;
  branchName?: string | null;
  ref: string;
  reference: string;
  name: string;
  contactMobile: string | null;
  representativeName: string | null;
  representativeContact: string | null;
  branchRef: string | null;
  stateRef: string;
  districtRef: string | null;
  blockRef: string | null;
  beneficiaryCategory: string | null;
  beneficiaryType: string;
  gender: string;
  ageGroup: string;
  consentKind: string;
  consentPurpose: string | null;
  consentAcknowledgedAt?: string | null;
  consentRevoked: boolean;
  verification: string;
  lifecycle: string;
  revision: number;
  createdAt: string;
  updatedAt?: string;
  projectLinks?: { ref: string; projectRef: string; projectName: string }[];
};

export type Summary = {
  total: number;
  male: number;
  female: number;
  children: number;
  active: number;
  verified: number;
};

export type TabCounts = {
  all: number;
  active: number;
  inactive: number;
  verified: number;
  pending: number;
  draft: number;
  submitted: number;
  underReview: number;
  returned: number;
  rejected: number;
};

export type ProjectBreakdownItem = {
  projectRef: string;
  projectCode: string;
  projectName: string;
  beneficiaries: number;
};

export type Page = {
  summary: Summary;
  tabCounts?: TabCounts;
  projectBreakdown?: ProjectBreakdownItem[] | null;
  items: BeneficiaryItem[];
  hasMore: boolean;
  nextCursor: string | null;
};

export type RecentActivityItem = {
  beneficiaryRef: string;
  reference: string;
  beneficiaryName: string;
  action: string;
  revision: number;
  reason: string | null;
  actorName: string;
  at: string;
};

export type DuplicateSuggestion = {
  reference: string;
  maskedName: string;
  beneficiaryType: string;
  contactMatches: boolean;
};

export type DuplicateResponse = {
  advisory: boolean;
  items: DuplicateSuggestion[];
  hasMore: boolean;
};

export type ActionHistory = { action: string; revision: number; reason: string | null; at: string };
export type VerificationHistory = { decision: string; sourceRevision: number; at: string };

export type ReviewInfo = {
  status: string;
  caseNumber: string | null;
  revision?: number;
  canReview: boolean;
  caseRef: string | null;
  sourceRevision: number;
  sourceVerification: string;
  allowedDecisions?: string[];
  requiresCurrentPassword?: boolean;
  decisions?: { action: string; remarks: string; at: string }[];
};

export type Option = { value: string; label: string };
export type Options = {
  canManageFoundation: boolean;
  canFilterProjects: boolean;
  branches: Option[];
  states: Option[];
  districts: Option[];
  blocks: Option[];
};

export type StagedDocument = {
  id: string;
  file: File;
  name: string;
  size: number;
  mime: string;
  status: "STAGED" | "UPLOADING" | "UPLOADED" | "FAILED";
  error?: string;
};

export type ExistingEvidenceFile = {
  fileRef: string;
  fileVersion: number;
  sourceVersion: number;
  mime: string;
  size: number;
  createdAt: string;
};

export type BeneficiaryForm = {
  identityProofType: string;
  identityProofLastFour: string;
  dateOfBirth: string;
  alternateMobile: string;
  email: string;
  village: string;
  address: string;
  guardianName: string;
  motherName: string;
  guardianOccupation: string;
  annualFamilyIncome: string;
  incomeGroup: string;
  remarks: string;
  benefitScheme: string;
  assistanceType: string;
  plannedAmountRupees: string;
  benefitItems: BenefitItemDraft[];
  branchRef: string;
  name: string;
  contactMobile: string;
  representativeName: string;
  representativeContact: string;
  stateRef: string;
  districtRef: string;
  blockRef: string;
  beneficiaryCategory: string;
  beneficiaryType: string;
  gender: string;
  ageGroup: string;
  consentKind: string;
  consentPurpose: string;
  consentAcknowledged: boolean;
};

export type AppliedFilters = {
  gender: string;
  ageGroup: string;
  type: string;
  stateRef: string;
  districtRef: string;
  blockRef: string;
  category: string;
  registeredFrom: string;
  registeredTo: string;
  projectRef: string;
  campaignRef: string;
};

export type SortField = "createdAt" | "reference" | "name" | "beneficiaryCategory" | "beneficiaryType" | "gender" | "verification" | "lifecycle";
export type SortDirection = "asc" | "desc";

export const STATUS_TABS: ReadonlyArray<{ key: string; label: string; countKey: keyof TabCounts }> = [
  { key: "ALL", label: "All Beneficiaries", countKey: "all" },
  { key: "ACTIVE", label: "Active", countKey: "active" },
  { key: "INACTIVE", label: "Inactive", countKey: "inactive" },
  { key: "VERIFIED", label: "Verified", countKey: "verified" },
  { key: "PENDING", label: "Pending Verification", countKey: "pending" },
  { key: "DRAFT", label: "Drafts", countKey: "draft" },
  { key: "SUBMITTED", label: "Submitted", countKey: "submitted" },
  { key: "UNDER_REVIEW", label: "Under Review", countKey: "underReview" },
  { key: "RETURNED", label: "Returned", countKey: "returned" },
  { key: "REJECTED", label: "Rejected", countKey: "rejected" },
];

export const EMPTY_APPLIED_FILTERS: AppliedFilters = {
  gender: "",
  ageGroup: "",
  type: "",
  stateRef: "",
  districtRef: "",
  blockRef: "",
  category: "",
  registeredFrom: "",
  registeredTo: "",
  projectRef: "",
  campaignRef: "",
};

export const emptyForm = (): BeneficiaryForm => ({
  identityProofType: "",
  identityProofLastFour: "",
  dateOfBirth: "",
  alternateMobile: "",
  email: "",
  village: "",
  address: "",
  guardianName: "",
  motherName: "",
  guardianOccupation: "",
  annualFamilyIncome: "",
  incomeGroup: "",
  remarks: "",
  benefitScheme: "",
  assistanceType: "",
  plannedAmountRupees: "",
  benefitItems: [],
  branchRef: "",
  name: "",
  contactMobile: "",
  representativeName: "",
  representativeContact: "",
  stateRef: "",
  districtRef: "",
  blockRef: "",
  beneficiaryCategory: "",
  beneficiaryType: "",
  gender: "NOT_SPECIFIED",
  ageGroup: "NOT_SPECIFIED",
  consentKind: "SELF",
  consentPurpose: "Foundation beneficiary assistance",
  consentAcknowledged: false,
});

export function minorToRupees(minor: string | null | undefined): string {
  if (!minor || !/^\d+$/.test(minor)) return "";
  const val = BigInt(minor);
  const whole = val / 100n;
  const paise = val % 100n;
  if (paise === 0n) return whole.toString();
  return `${whole.toString()}.${paise.toString().padStart(2, "0")}`.replace(/0$/, "");
}

export function parseRupeesToMinor(raw: string): { empty?: boolean; minor?: string; valid: boolean } {
  const s = raw.trim();
  if (!s) return { empty: true, valid: true };
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(s)) return { valid: false };
  const [whole, frac = ""] = s.split(".");
  const minor = BigInt(whole) * 100n + BigInt((frac + "00").slice(0, 2));
  if (minor > 99999999999999n) return { valid: false };
  return { minor: minor.toString(), valid: true };
}

export function parseBenefitQty(raw: string): { milli: bigint; text: string; valid: boolean } {
  const s = raw.trim();
  if (!/^\d{1,7}(?:\.\d{1,3})?$/.test(s)) return { milli: 0n, text: "", valid: false };
  const [whole, frac = ""] = s.split(".");
  const milli = BigInt(whole) * 1000n + BigInt((frac + "000").slice(0, 3));
  if (milli < 1n || milli > 1000000000n) return { milli: 0n, text: "", valid: false };
  const trimmedFrac = frac.replace(/0+$/, "");
  return {
    milli,
    text: trimmedFrac ? `${BigInt(whole).toString()}.${trimmedFrac}` : BigInt(whole).toString(),
    valid: true,
  };
}

export function calcBenefitLineMinor(qtyRaw: string, unitRupeesRaw: string): bigint | null {
  const qty = parseBenefitQty(qtyRaw);
  const unit = parseRupeesToMinor(unitRupeesRaw);
  if (!qty.valid || !unit.valid || unit.empty || unit.minor === undefined) return null;
  return (qty.milli * BigInt(unit.minor) + 500n) / 1000n;
}

export function calcBenefitItemsTotalMinor(items: readonly BenefitItemDraft[]): { total: bigint; allValid: boolean } {
  let total = 0n;
  let allValid = true;
  for (const item of items) {
    const line = calcBenefitLineMinor(item.quantity, item.unitAmountRupees);
    if (line === null || item.itemLabel.trim().length < 2) {
      allValid = false;
    } else {
      total += line;
    }
  }
  return { total, allValid };
}

export function formatInrMinor(minor: string | bigint | number | null | undefined, showDecimalsWhenZero = false): string {
  if (minor === null || minor === undefined || minor === "") return "₹0";
  let val = 0n;
  try {
    val = typeof minor === "bigint" ? minor : BigInt(String(minor));
  } catch {
    return "₹0";
  }
  const neg = val < 0n;
  const abs = neg ? -val : val;
  const whole = Number(abs / 100n);
  const paise = Number(abs % 100n);
  const wholeFormatted = Number.isSafeInteger(whole)
    ? whole.toLocaleString("en-IN")
    : (abs / 100n).toString();
  if (paise === 0 && !showDecimalsWhenZero) {
    return `${neg ? "-" : ""}₹${wholeFormatted}`;
  }
  return `${neg ? "-" : ""}₹${wholeFormatted}.${paise.toString().padStart(2, "0")}`;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const agePreview = (dob: string): number | null => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || dob.startsWith("0000")) return null;
  const d = new Date(dob + "T00:00:00Z");
  const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  if (!Number.isFinite(d.getTime()) || d.toISOString().slice(0, 10) !== dob || dob > today) return null;
  const age = Number(today.slice(0, 4)) - Number(dob.slice(0, 4)) - (today.slice(5) < dob.slice(5) ? 1 : 0);
  return age >= 0 && age <= 130 ? age : null;
};

export const effectiveAgeGroup = (dob: string, fallbackGroup: string): string => {
  const age = agePreview(dob);
  if (age === null) return fallbackGroup;
  if (age < 18) return "CHILD";
  if (age >= 60) return "SENIOR";
  return "ADULT";
};

export const nice = (s: string) => s.toLowerCase().replaceAll("_", " ").replace(/^./, x => x.toUpperCase());

export type BadgeTone = "success" | "info" | "indigo" | "warning" | "danger" | "neutral";

export function statusTone(status: string): BadgeTone {
  switch (status) {
    case "VERIFIED":
    case "ACTIVE":
    case "APPROVED":
      return "success";
    case "SUBMITTED":
    case "PENDING":
      return "info";
    case "UNDER_REVIEW":
      return "indigo";
    case "RETURNED":
    case "DRAFT":
      return "warning";
    case "REJECTED":
    case "INACTIVE":
      return "danger";
    default:
      return "neutral";
  }
}

export function fromItem(x: BeneficiaryItem): BeneficiaryForm {
  return {
    branchRef: x.branchRef ?? "",
    name: x.name,
    contactMobile: x.contactMobile ?? "",
    dateOfBirth: x.dateOfBirth ?? "",
    identityProofType: x.identityProofType ?? "",
    identityProofLastFour: x.identityProofLastFour ?? "",
    alternateMobile: x.alternateMobile ?? "",
    email: x.email ?? "",
    village: x.village ?? "",
    address: x.address ?? "",
    guardianName: x.guardianName ?? "",
    motherName: x.motherName ?? "",
    guardianOccupation: x.guardianOccupation ?? "",
    annualFamilyIncome: x.annualFamilyIncome ?? "",
    incomeGroup: x.incomeGroup ?? "",
    remarks: x.remarks ?? "",
    benefitScheme: x.benefitScheme ?? "",
    assistanceType: x.assistanceType ?? "",
    plannedAmountRupees: minorToRupees(x.plannedBenefitAmountMinor),
    benefitItems: (x.benefitItems ?? []).map((item, idx) => ({
      id: item.ref ?? `row-${idx + 1}`,
      itemLabel: item.itemLabel,
      quantity: item.quantity,
      unitAmountRupees: minorToRupees(item.unitAmountMinor) || "0",
    })),
    representativeName: x.representativeName ?? "",
    representativeContact: x.representativeContact ?? "",
    stateRef: x.stateRef,
    districtRef: x.districtRef ?? "",
    blockRef: x.blockRef ?? "",
    beneficiaryCategory: x.beneficiaryCategory ?? "",
    beneficiaryType: x.beneficiaryType,
    gender: x.gender,
    ageGroup: x.ageGroup,
    consentKind: x.consentKind,
    consentPurpose: x.consentPurpose ?? "",
    consentAcknowledged: true,
  };
}

export function validateStep1(v: BeneficiaryForm): { summaryError: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  if (v.name.trim().length < 2) {
    fieldErrors.name = "Enter the full name (at least 2 characters).";
  }
  if (v.beneficiaryType.trim().length < 2) {
    fieldErrors.beneficiaryType = "Select a beneficiary type.";
  }
  if (v.dateOfBirth && agePreview(v.dateOfBirth) === null) {
    fieldErrors.dateOfBirth = "Enter a valid date of birth (cannot be in the future).";
  }
  const derivedGroup = effectiveAgeGroup(v.dateOfBirth, v.ageGroup);
  if (derivedGroup === "CHILD" && v.consentKind !== "GUARDIAN") {
    fieldErrors.consentKind = "Children under 18 require Guardian consent.";
  }
  if (v.contactMobile.trim() && !/^\+[1-9][0-9]{7,14}$/.test(v.contactMobile.trim())) {
    fieldErrors.contactMobile = "Use international format with country code (e.g. +919876543210).";
  }
  if (v.alternateMobile.trim() && !/^\+[1-9][0-9]{7,14}$/.test(v.alternateMobile.trim())) {
    fieldErrors.alternateMobile = "Use international format with country code (e.g. +919876543210).";
  }
  if (v.email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email.trim())) {
    fieldErrors.email = "Enter a valid email address.";
  }
  if (!v.stateRef) {
    fieldErrors.stateRef = "Select the beneficiary state.";
  }
  if (v.blockRef && !v.districtRef) {
    fieldErrors.blockRef = "Select a district before choosing a block.";
  }
  if (v.village.trim().length === 1) {
    fieldErrors.village = "Village / Area must be at least 2 characters, or leave blank.";
  }
  if (v.address.trim().length === 1) {
    fieldErrors.address = "Full address must be at least 2 characters, or leave blank.";
  }
  if (
    !!v.identityProofType.trim() !== !!v.identityProofLastFour.trim() ||
    (v.identityProofType.trim().length === 1) ||
    (v.identityProofLastFour.trim() && !/^[A-Za-z0-9]{4}$/.test(v.identityProofLastFour.trim())) ||
    (v.identityProofType.trim().toLowerCase() === "aadhaar" && !/^\d{4}$/.test(v.identityProofLastFour.trim()))
  ) {
    fieldErrors.identityProofLastFour = "Enter both proof type and last 4 characters (digits only for Aadhaar), or leave both blank.";
  }
  if (v.guardianName.trim().length === 1) {
    fieldErrors.guardianName = "Guardian / Father's Name must be at least 2 characters, or leave blank.";
  }
  if (v.motherName.trim().length === 1) {
    fieldErrors.motherName = "Mother's name must be at least 2 characters, or leave blank.";
  }
  if (v.annualFamilyIncome.trim() && !/^\d{1,12}(?:\.\d{1,2})?$/.test(v.annualFamilyIncome.trim())) {
    fieldErrors.annualFamilyIncome = "Enter a valid annual income amount (numbers only).";
  }
  if (v.remarks.trim().length === 1) {
    fieldErrors.remarks = "Remarks must be at least 2 characters, or leave blank.";
  }
  if (v.consentKind !== "SELF" && v.representativeName.trim().length < 2) {
    fieldErrors.representativeName = "Enter the guardian or representative name (at least 2 characters).";
  }
  if (v.representativeContact.trim() && !/^\+[1-9][0-9]{7,14}$/.test(v.representativeContact.trim())) {
    fieldErrors.representativeContact = "Use international format with country code (e.g. +919876543210).";
  }
  if (v.consentPurpose.trim().length < 5) {
    fieldErrors.consentPurpose = "Enter the purpose of registration (at least 5 characters).";
  }
  if (!v.consentAcknowledged) {
    fieldErrors.consentAcknowledged = "Confirm that consent acknowledgement was obtained.";
  }
  const summaryError = Object.values(fieldErrors)[0] ?? "";
  return { summaryError, fieldErrors };
}

export function validateStep2(v: BeneficiaryForm): { summaryError: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};
  if (v.benefitScheme.trim().length === 1) {
    fieldErrors.benefitScheme = "Benefit / Scheme must be at least 2 characters, or leave blank.";
  }
  if (v.assistanceType.trim().length === 1) {
    fieldErrors.assistanceType = "Assistance type must be at least 2 characters, or leave blank.";
  }
  if (v.benefitItems.length === 0) {
    const parsedAmt = parseRupeesToMinor(v.plannedAmountRupees);
    if (!parsedAmt.valid) {
      fieldErrors.plannedAmountRupees = "Enter a valid non-negative rupee amount (up to 2 decimals).";
    }
  } else {
    for (const item of v.benefitItems) {
      if (item.itemLabel.trim().length < 2) {
        fieldErrors[`item_${item.id}_label`] = "Enter at least 2 characters for the benefit item name.";
        break;
      }
      if (!parseBenefitQty(item.quantity).valid) {
        fieldErrors[`item_${item.id}_qty`] = "Enter a valid quantity greater than 0.";
        break;
      }
      const unitParsed = parseRupeesToMinor(item.unitAmountRupees);
      if (!unitParsed.valid || unitParsed.empty) {
        fieldErrors[`item_${item.id}_unit`] = "Enter a valid unit amount in ₹ (0 or more).";
        break;
      }
    }
  }
  const summaryError = Object.values(fieldErrors)[0] ?? "";
  return { summaryError, fieldErrors };
}

export function validateIntake(v: BeneficiaryForm): string {
  const s1 = validateStep1(v);
  if (s1.summaryError) return s1.summaryError;
  const s2 = validateStep2(v);
  if (s2.summaryError) return s2.summaryError;
  return "";
}

export async function api<T>(path: string, method = "GET", body?: Record<string, unknown>): Promise<T> {
  const r = await fetch("/api/beneficiaries" + path, {
    method,
    cache: "no-store",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const v = await r.json().catch(() => null);
  if (!r.ok || v === null) {
    throw Object.assign(Error(v?.message ?? "Beneficiary information unavailable"), { status: r.status || 503 });
  }
  return v as T;
}

export async function evidenceApi<T>(path: string, method = "GET", body?: Record<string, unknown>): Promise<T> {
  const r = await fetch("/api/beneficiary-evidence" + path, {
    method,
    cache: "no-store",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const v = await r.json().catch(() => null);
  if (!r.ok || v === null) {
    throw Object.assign(Error(v?.message ?? "Document upload service unavailable"), { status: r.status || 503 });
  }
  return v as T;
}

export async function computeSha256Hex(file: File): Promise<string> {
  const buf = await file.arrayBuffer();
  const hashBuf = await crypto.subtle.digest("SHA-256", buf);
  return Array.from(new Uint8Array(hashBuf))
    .map(b => b.toString(16).padStart(2, "0"))
    .join("");
}
