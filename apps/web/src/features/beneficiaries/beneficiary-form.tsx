"use client";

import { useId, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Check,
  ClipboardCheck,
  FileText,
  Info,
  MapPin,
  Phone,
  Plus,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Trash2,
  UploadCloud,
  User,
  UserCheck,
  X,
} from "lucide-react";
import { ClassificationSelect } from "../projects/classification-select";
import {
  agePreview,
  calcBenefitItemsTotalMinor,
  calcBenefitLineMinor,
  effectiveAgeGroup,
  formatFileSize,
  formatInrMinor,
  nice,
  parseRupeesToMinor,
  statusTone,
  validateStep1,
  validateStep2,
  type BeneficiaryForm as FormState,
  type BeneficiaryItem,
  type DuplicateResponse,
  type ExistingEvidenceFile,
  type Option,
  type Options,
  type StagedDocument,
} from "./beneficiaries-types";

type Props = {
  mode: "create" | "edit";
  step: 1 | 2 | 3 | 4;
  onStepChange: (s: 1 | 2 | 3 | 4) => void;
  form: FormState;
  onUpdateField: <K extends keyof FormState>(key: K, value: FormState[K]) => void;
  onSetForm: Dispatch<SetStateAction<FormState>>;
  opts: Options | null;
  districts: Option[];
  blocks: Option[];
  selected: BeneficiaryItem | null;
  canLinkProjects: boolean;
  canReadEvidence: boolean;
  canUploadEvidence: boolean;
  canSubmitVerification: boolean;
  intakeProjects: Option[];
  intakeSelected: Option[];
  onToggleIntakeProject: (opt: Option, checked: boolean) => void;
  intakeQuery: string;
  onIntakeQueryChange: (q: string) => void;
  intakeProjectLoading: boolean;
  intakeProjectIssue: string;
  stagedDocs: StagedDocument[];
  onAddStagedDocs: (files: FileList | File[]) => void;
  onRemoveStagedDoc: (id: string) => void;
  existingDocs: ExistingEvidenceFile[];
  existingDocsLoading: boolean;
  duplicates: DuplicateResponse | null;
  checkingDuplicates: boolean;
  onCheckDuplicates: () => void;
  saving: boolean;
  formError: string;
  fieldErrors: Record<string, string>;
  onClearErrors: () => void;
  onSetValidationError: (summary: string, fields: Record<string, string>) => void;
  onBackToList: () => void;
  onReset: () => void;
  onSave: (submitAfterSave: boolean) => void;
  actorDisplayName: string;
  actorRoleName: string;
};

const STEPS: ReadonlyArray<{ num: 1 | 2 | 3 | 4; label: string }> = [
  { num: 1, label: "Basic Details" },
  { num: 2, label: "Project & Benefits" },
  { num: 3, label: "Documents" },
  { num: 4, label: "Review & Submit" },
];

export function BeneficiaryForm(props: Props) {
  const {
    mode,
    step,
    onStepChange,
    form,
    onUpdateField,
    onSetForm,
    opts,
    districts,
    blocks,
    selected,
    canLinkProjects,
    canReadEvidence,
    canUploadEvidence,
    canSubmitVerification,
    intakeProjects,
    intakeSelected,
    onToggleIntakeProject,
    intakeQuery,
    onIntakeQueryChange,
    intakeProjectLoading,
    intakeProjectIssue,
    stagedDocs,
    onAddStagedDocs,
    onRemoveStagedDoc,
    existingDocs,
    existingDocsLoading,
    duplicates,
    checkingDuplicates,
    onCheckDuplicates,
    saving,
    formError,
    fieldErrors,
    onClearErrors,
    onSetValidationError,
    onBackToList,
    onReset,
    onSave,
    actorDisplayName,
    actorRoleName,
  } = props;

  const fileInputId = useId();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [dragOver, setDragOver] = useState(false);

  const computedAge = agePreview(form.dateOfBirth);
  const displayAgeGroup = effectiveAgeGroup(form.dateOfBirth, form.ageGroup);

  const itemsTotal = calcBenefitItemsTotalMinor(form.benefitItems);
  const manualAmountParsed = parseRupeesToMinor(form.plannedAmountRupees);
  const summaryMinor: bigint =
    form.benefitItems.length > 0
      ? itemsTotal.total
      : manualAmountParsed.valid && manualAmountParsed.minor
        ? BigInt(manualAmountParsed.minor)
        : 0n;

  const step1Status = validateStep1(form);
  const step2Status = validateStep2(form);
  const stepComplete = (n: 1 | 2 | 3 | 4) => {
    if (n === 1) return !step1Status.summaryError;
    if (n === 2) return !step1Status.summaryError && !step2Status.summaryError;
    if (n === 3) return !step1Status.summaryError && !step2Status.summaryError;
    return false;
  };

  const navigateToStep = (target: 1 | 2 | 3 | 4) => {
    if (saving || target === step) return;
    if (target > 1) {
      const s1 = validateStep1(form);
      if (s1.summaryError) {
        onSetValidationError(s1.summaryError, s1.fieldErrors);
        onStepChange(1);
        return;
      }
    }
    if (target > 2) {
      const s2 = validateStep2(form);
      if (s2.summaryError) {
        onSetValidationError(s2.summaryError, s2.fieldErrors);
        onStepChange(2);
        return;
      }
    }
    onClearErrors();
    onStepChange(target);
  };

  const addBenefitItem = () => {
    onClearErrors();
    onUpdateField("benefitItems", [
      ...form.benefitItems,
      {
        id: crypto.randomUUID(),
        itemLabel: "",
        quantity: "1",
        unitAmountRupees: "0",
      },
    ]);
  };

  const updateBenefitItem = (
    id: string,
    patch: Partial<{ itemLabel: string; quantity: string; unitAmountRupees: string }>
  ) => {
    onClearErrors();
    onSetForm((prev) => ({
      ...prev,
      benefitItems: prev.benefitItems.map((item) =>
        item.id === id ? { ...item, ...patch } : item
      ),
    }));
  };

  const removeBenefitItem = (id: string) => {
    onClearErrors();
    onSetForm((prev) => ({
      ...prev,
      benefitItems: prev.benefitItems.filter((item) => item.id !== id),
    }));
  };

  const selectedStateName =
    opts?.states.find((x) => x.value === form.stateRef)?.label ?? "—";
  const selectedDistrictName =
    districts.find((x) => x.value === form.districtRef)?.label ?? "—";
  const selectedBlockName =
    blocks.find((x) => x.value === form.blockRef)?.label ?? "—";
  const selectedBranchName =
    opts?.branches.find((x) => x.value === form.branchRef)?.label ??
    (opts?.canManageFoundation ? "Foundation-wide" : "—");
  const projectSummaryLabel =
    mode === "create"
      ? intakeSelected.map((x) => x.label).join(", ") || "—"
      : selected?.projectLinks?.map((x) => x.projectName).join(", ") || "—";

  const handleSubmitDraft = (e: FormEvent) => {
    e.preventDefault();
    onSave(false);
  };

  const renderSectionBasic = () => (
    <section className="cg-ben-sec-card">
      <div className="cg-ben-sec-head">
        <h3 className="cg-ben-sec-head-title">
          <User size={15} aria-hidden="true" />
          <span>1. Basic Information</span>
        </h3>
      </div>
      <div className="cg-ben-sec-body">
        <div className="cg-ben-form-grid-2">
          <label className="cg-ben-field">
            <span className="cg-ben-field-label">
              Full Name <span className="cg-ben-req-star" aria-hidden="true">*</span>
            </span>
            <input
              required
              className={`cg-ben-input${fieldErrors.name ? " cg-ben-input-invalid" : ""}`}
              value={form.name}
              maxLength={160}
              disabled={saving}
              placeholder="Enter full name"
              onChange={(e) => {
                onClearErrors();
                onUpdateField("name", e.target.value);
              }}
            />
            {fieldErrors.name && <span className="cg-ben-field-error">{fieldErrors.name}</span>}
          </label>

          <label className="cg-ben-field">
            <span className="cg-ben-field-label">Gender</span>
            <select
              className="cg-ben-select"
              value={form.gender}
              disabled={saving}
              onChange={(e) => onUpdateField("gender", e.target.value)}
            >
              {["NOT_SPECIFIED", "FEMALE", "MALE", "OTHER"].map((x) => (
                <option key={x} value={x}>
                  {x === "NOT_SPECIFIED" ? "Select..." : nice(x)}
                </option>
              ))}
            </select>
          </label>

          <label className="cg-ben-field">
            <span className="cg-ben-field-label">Date of Birth</span>
            <input
              type="date"
              className={`cg-ben-input${fieldErrors.dateOfBirth ? " cg-ben-input-invalid" : ""}`}
              value={form.dateOfBirth}
              disabled={saving}
              onChange={(e) => {
                onClearErrors();
                const dob = e.target.value;
                onSetForm((prev) => {
                  const age = agePreview(dob);
                  const nextConsent =
                    age !== null && age < 18 && prev.consentKind === "SELF"
                      ? "GUARDIAN"
                      : prev.consentKind;
                  return {
                    ...prev,
                    dateOfBirth: dob,
                    consentKind: nextConsent,
                    representativeName:
                      nextConsent === "GUARDIAN" && !prev.representativeName && prev.guardianName
                        ? prev.guardianName
                        : prev.representativeName,
                  };
                });
              }}
            />
            {fieldErrors.dateOfBirth && (
              <span className="cg-ben-field-error">{fieldErrors.dateOfBirth}</span>
            )}
          </label>

          <div className="cg-ben-form-grid-2">
            <label className="cg-ben-field">
              <span className="cg-ben-field-label">Age (Auto)</span>
              <output className="cg-ben-input cg-ben-input-readonly" style={{ display: "flex", alignItems: "center" }}>
                {computedAge !== null ? `${computedAge} yrs` : "Not recorded"}
              </output>
            </label>

            <label className="cg-ben-field">
              <span className="cg-ben-field-label">Age Group</span>
              <select
                className="cg-ben-select"
                disabled={saving || !!form.dateOfBirth}
                value={displayAgeGroup}
                onChange={(e) => {
                  const nextGroup = e.target.value;
                  onSetForm((prev) => ({
                    ...prev,
                    ageGroup: nextGroup,
                    consentKind:
                      nextGroup === "CHILD" && prev.consentKind === "SELF"
                        ? "GUARDIAN"
                        : prev.consentKind,
                  }));
                }}
              >
                {["NOT_SPECIFIED", "CHILD", "ADULT", "SENIOR"].map((x) => (
                  <option key={x} value={x}>
                    {x === "NOT_SPECIFIED" ? "Auto / Not set" : nice(x)}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className={fieldErrors.beneficiaryType ? "cg-ben-field" : undefined}>
            <ClassificationSelect
              kind="beneficiaryType"
              label="Beneficiary Type"
              value={form.beneficiaryType}
              onChange={(v) => {
                onClearErrors();
                onUpdateField("beneficiaryType", v);
              }}
              required
              disabled={saving}
              modalEditor
              placeholder="Select..."
            />
            {fieldErrors.beneficiaryType && (
              <span className="cg-ben-field-error">{fieldErrors.beneficiaryType}</span>
            )}
          </div>

          <ClassificationSelect
            kind="beneficiaryCategory"
            label="Category (Optional)"
            value={form.beneficiaryCategory}
            onChange={(v) => onUpdateField("beneficiaryCategory", v)}
            disabled={saving}
            modalEditor
            placeholder="Select..."
          />
        </div>
      </div>
    </section>
  );

  const renderSectionContact = () => (
    <section className="cg-ben-sec-card">
      <div className="cg-ben-sec-head">
        <h3 className="cg-ben-sec-head-title">
          <Phone size={15} aria-hidden="true" />
          <span>2. Contact Information</span>
        </h3>
      </div>
      <div className="cg-ben-sec-body">
        <div className="cg-ben-form-grid-3">
          <label className="cg-ben-field">
            <span className="cg-ben-field-label">Mobile Number</span>
            <input
              className={`cg-ben-input${fieldErrors.contactMobile ? " cg-ben-input-invalid" : ""}`}
              inputMode="tel"
              value={form.contactMobile}
              maxLength={16}
              disabled={saving}
              placeholder="+919876543210"
              onChange={(e) => {
                onClearErrors();
                onUpdateField("contactMobile", e.target.value);
              }}
            />
            {fieldErrors.contactMobile && (
              <span className="cg-ben-field-error">{fieldErrors.contactMobile}</span>
            )}
          </label>

          <label className="cg-ben-field">
            <span className="cg-ben-field-label">Alternate Number</span>
            <input
              className={`cg-ben-input${fieldErrors.alternateMobile ? " cg-ben-input-invalid" : ""}`}
              inputMode="tel"
              value={form.alternateMobile}
              maxLength={16}
              disabled={saving}
              placeholder="+919876543210"
              onChange={(e) => {
                onClearErrors();
                onUpdateField("alternateMobile", e.target.value);
              }}
            />
            {fieldErrors.alternateMobile && (
              <span className="cg-ben-field-error">{fieldErrors.alternateMobile}</span>
            )}
          </label>

          <label className="cg-ben-field">
            <span className="cg-ben-field-label">Email (Optional)</span>
            <input
              type="email"
              className={`cg-ben-input${fieldErrors.email ? " cg-ben-input-invalid" : ""}`}
              value={form.email}
              maxLength={254}
              disabled={saving}
              placeholder="name@example.com"
              onChange={(e) => {
                onClearErrors();
                onUpdateField("email", e.target.value);
              }}
            />
            {fieldErrors.email && <span className="cg-ben-field-error">{fieldErrors.email}</span>}
          </label>
        </div>
      </div>
    </section>
  );

  const renderSectionAddress = () => (
    <section className="cg-ben-sec-card">
      <div className="cg-ben-sec-head">
        <h3 className="cg-ben-sec-head-title">
          <MapPin size={15} aria-hidden="true" />
          <span>3. Address Details</span>
        </h3>
      </div>
      <div className="cg-ben-sec-body">
        <div className="cg-ben-form-grid-3">
          <label className="cg-ben-field">
            <span className="cg-ben-field-label">
              State <span className="cg-ben-req-star" aria-hidden="true">*</span>
            </span>
            <select
              required
              className={`cg-ben-select${fieldErrors.stateRef ? " cg-ben-input-invalid" : ""}`}
              value={form.stateRef}
              disabled={saving}
              onChange={(e) => {
                onClearErrors();
                onSetForm((x) => ({
                  ...x,
                  stateRef: e.target.value,
                  districtRef: "",
                  blockRef: "",
                }));
              }}
            >
              <option value="">Select...</option>
              {opts?.states.map((x) => (
                <option key={x.value} value={x.value}>
                  {x.label}
                </option>
              ))}
            </select>
            {fieldErrors.stateRef && (
              <span className="cg-ben-field-error">{fieldErrors.stateRef}</span>
            )}
          </label>

          <label className="cg-ben-field">
            <span className="cg-ben-field-label">District</span>
            <select
              className="cg-ben-select"
              value={form.districtRef}
              disabled={saving || !form.stateRef}
              onChange={(e) =>
                onSetForm((x) => ({
                  ...x,
                  districtRef: e.target.value,
                  blockRef: "",
                }))
              }
            >
              <option value="">{form.stateRef ? "Select..." : "Select state first"}</option>
              {districts.map((x) => (
                <option key={x.value} value={x.value}>
                  {x.label}
                </option>
              ))}
            </select>
          </label>

          <label className="cg-ben-field">
            <span className="cg-ben-field-label">Block / Location</span>
            <select
              className={`cg-ben-select${fieldErrors.blockRef ? " cg-ben-input-invalid" : ""}`}
              value={form.blockRef}
              disabled={saving || !form.districtRef}
              onChange={(e) => onUpdateField("blockRef", e.target.value)}
            >
              <option value="">{form.districtRef ? "Select..." : "Select district first"}</option>
              {blocks.map((x) => (
                <option key={x.value} value={x.value}>
                  {x.label}
                </option>
              ))}
            </select>
            {fieldErrors.blockRef && (
              <span className="cg-ben-field-error">{fieldErrors.blockRef}</span>
            )}
          </label>
        </div>

        <div className="cg-ben-form-grid-2">
          <label className={`cg-ben-field${mode === "edit" ? " cg-ben-span-full" : ""}`}>
            <span className="cg-ben-field-label">Village / Area</span>
            <input
              className={`cg-ben-input${fieldErrors.village ? " cg-ben-input-invalid" : ""}`}
              value={form.village}
              maxLength={160}
              disabled={saving}
              placeholder="Enter village, ward or area"
              onChange={(e) => {
                onClearErrors();
                onUpdateField("village", e.target.value);
              }}
            />
            {fieldErrors.village && (
              <span className="cg-ben-field-error">{fieldErrors.village}</span>
            )}
          </label>

          {mode === "create" && (
            <label className="cg-ben-field">
              <span className="cg-ben-field-label">Operating Branch</span>
              <select
                className="cg-ben-select"
                value={form.branchRef}
                disabled={saving}
                onChange={(e) => onUpdateField("branchRef", e.target.value)}
              >
                {opts?.canManageFoundation ? (
                  <option value="">Foundation-wide</option>
                ) : (
                  <option value="" disabled>
                    Choose an operating branch
                  </option>
                )}
                {opts?.branches.map((x) => (
                  <option key={x.value} value={x.value}>
                    {x.label}
                  </option>
                ))}
              </select>
            </label>
          )}
        </div>

        <label className="cg-ben-field">
          <span className="cg-ben-field-label">Full Address</span>
          <input
            className={`cg-ben-input${fieldErrors.address ? " cg-ben-input-invalid" : ""}`}
            value={form.address}
            maxLength={500}
            disabled={saving}
            placeholder="House no., street, landmark, PIN code"
            onChange={(e) => {
              onClearErrors();
              onUpdateField("address", e.target.value);
            }}
          />
          <div className="cg-ben-char-row">
            {fieldErrors.address && (
              <span className="cg-ben-field-error">{fieldErrors.address}</span>
            )}
            <span className="cg-ben-char-counter">{form.address.length} / 500</span>
          </div>
        </label>
      </div>
    </section>
  );

  const renderSectionAdditional = () => (
    <section className="cg-ben-sec-card">
      <div className="cg-ben-sec-head">
        <h3 className="cg-ben-sec-head-title">
          <FileText size={15} aria-hidden="true" />
          <span>4. Additional Details &amp; Consent</span>
        </h3>
      </div>
      <div className="cg-ben-sec-body">
        <div className="cg-ben-form-grid-2">
          <div className="cg-ben-form-grid-2">
            <label className="cg-ben-field">
              <span className="cg-ben-field-label">ID Proof Type (Optional)</span>
              <input
                className="cg-ben-input"
                maxLength={40}
                value={form.identityProofType}
                disabled={saving}
                placeholder="e.g. Aadhaar, Voter ID"
                onChange={(e) => {
                  onClearErrors();
                  onUpdateField("identityProofType", e.target.value);
                }}
              />
            </label>
            <label className="cg-ben-field">
              <span className="cg-ben-field-label">Last 4 Characters Only</span>
              <input
                className={`cg-ben-input${fieldErrors.identityProofLastFour ? " cg-ben-input-invalid" : ""}`}
                maxLength={4}
                value={form.identityProofLastFour}
                disabled={saving}
                placeholder="Last 4 digits"
                onChange={(e) => {
                  onClearErrors();
                  onUpdateField("identityProofLastFour", e.target.value.toUpperCase());
                }}
              />
            </label>
            <span className="cg-ben-field-hint cg-ben-span-full">
              Never enter a full Aadhaar or identity number. Store proof type + last 4 characters only.
            </span>
            {fieldErrors.identityProofLastFour && (
              <span className="cg-ben-field-error cg-ben-span-full">
                {fieldErrors.identityProofLastFour}
              </span>
            )}
          </div>

          <label className="cg-ben-field">
            <span className="cg-ben-field-label">Guardian / Father&apos;s Name</span>
            <input
              className={`cg-ben-input${fieldErrors.guardianName ? " cg-ben-input-invalid" : ""}`}
              value={form.guardianName}
              maxLength={160}
              disabled={saving}
              placeholder="Father or primary guardian name"
              onChange={(e) => {
                onClearErrors();
                onUpdateField("guardianName", e.target.value);
              }}
            />
            {fieldErrors.guardianName && (
              <span className="cg-ben-field-error">{fieldErrors.guardianName}</span>
            )}
          </label>

          <label className="cg-ben-field">
            <span className="cg-ben-field-label">Mother&apos;s Name</span>
            <input
              className={`cg-ben-input${fieldErrors.motherName ? " cg-ben-input-invalid" : ""}`}
              value={form.motherName}
              maxLength={160}
              disabled={saving}
              placeholder="Enter mother's name (optional)"
              onChange={(e) => {
                onClearErrors();
                onUpdateField("motherName", e.target.value);
              }}
            />
            {fieldErrors.motherName && (
              <span className="cg-ben-field-error">{fieldErrors.motherName}</span>
            )}
          </label>

          <ClassificationSelect
            kind="guardianOccupation"
            label="Occupation (Guardian)"
            value={form.guardianOccupation}
            onChange={(v) => onUpdateField("guardianOccupation", v)}
            disabled={saving}
            modalEditor
            placeholder="Select..."
          />

          <label className="cg-ben-field">
            <span className="cg-ben-field-label">Annual Family Income (₹)</span>
            <input
              className={`cg-ben-input${fieldErrors.annualFamilyIncome ? " cg-ben-input-invalid" : ""}`}
              value={form.annualFamilyIncome}
              maxLength={15}
              disabled={saving}
              placeholder="e.g. 120000"
              onChange={(e) => {
                onClearErrors();
                onUpdateField("annualFamilyIncome", e.target.value);
              }}
            />
            {fieldErrors.annualFamilyIncome && (
              <span className="cg-ben-field-error">{fieldErrors.annualFamilyIncome}</span>
            )}
          </label>

          <ClassificationSelect
            kind="incomeGroup"
            label="Income Group"
            value={form.incomeGroup}
            onChange={(v) => onUpdateField("incomeGroup", v)}
            disabled={saving}
            modalEditor
            placeholder="Select..."
          />
        </div>

        <label className="cg-ben-field">
          <span className="cg-ben-field-label">Remarks (Optional)</span>
          <textarea
            className={`cg-ben-textarea${fieldErrors.remarks ? " cg-ben-input-invalid" : ""}`}
            rows={2}
            value={form.remarks}
            maxLength={300}
            disabled={saving}
            placeholder="Additional intake observations or household notes"
            onChange={(e) => {
              onClearErrors();
              onUpdateField("remarks", e.target.value);
            }}
          />
          <div className="cg-ben-char-row">
            {fieldErrors.remarks && (
              <span className="cg-ben-field-error">{fieldErrors.remarks}</span>
            )}
            <span className="cg-ben-char-counter">{form.remarks.length} / 300</span>
          </div>
        </label>

        {/* Consent & Purpose subsection */}
        <div
          style={{
            paddingTop: 10,
            borderTop: "1px dashed #e2e8f0",
            display: "grid",
            gap: 10,
          }}
        >
          <div className="cg-ben-form-grid-2">
            <label className="cg-ben-field">
              <span className="cg-ben-field-label">Consent Given By</span>
              <select
                className={`cg-ben-select${fieldErrors.consentKind ? " cg-ben-input-invalid" : ""}`}
                value={form.consentKind}
                disabled={saving}
                onChange={(e) => {
                  onClearErrors();
                  const nextKind = e.target.value;
                  onSetForm((prev) => ({
                    ...prev,
                    consentKind: nextKind,
                    representativeName:
                      nextKind !== "SELF" && !prev.representativeName && prev.guardianName
                        ? prev.guardianName
                        : prev.representativeName,
                  }));
                }}
              >
                {["SELF", "GUARDIAN", "REPRESENTATIVE"].map((x) => (
                  <option key={x} value={x}>
                    {nice(x)}
                  </option>
                ))}
              </select>
              {fieldErrors.consentKind && (
                <span className="cg-ben-field-error">{fieldErrors.consentKind}</span>
              )}
            </label>

            <label className="cg-ben-field">
              <span className="cg-ben-field-label">
                Purpose of Registration <span className="cg-ben-req-star" aria-hidden="true">*</span>
              </span>
              <input
                required
                className={`cg-ben-input${fieldErrors.consentPurpose ? " cg-ben-input-invalid" : ""}`}
                value={form.consentPurpose}
                maxLength={240}
                disabled={saving}
                onChange={(e) => {
                  onClearErrors();
                  onUpdateField("consentPurpose", e.target.value);
                }}
              />
              {fieldErrors.consentPurpose && (
                <span className="cg-ben-field-error">{fieldErrors.consentPurpose}</span>
              )}
            </label>
          </div>

          {form.consentKind !== "SELF" && (
            <div className="cg-ben-form-grid-2">
              <label className="cg-ben-field">
                <span className="cg-ben-field-label">
                  Consent Representative Name <span className="cg-ben-req-star" aria-hidden="true">*</span>
                </span>
                <input
                  required
                  className={`cg-ben-input${fieldErrors.representativeName ? " cg-ben-input-invalid" : ""}`}
                  value={form.representativeName}
                  maxLength={160}
                  disabled={saving}
                  placeholder="Authorized guardian / representative"
                  onChange={(e) => {
                    onClearErrors();
                    onUpdateField("representativeName", e.target.value);
                  }}
                />
                {fieldErrors.representativeName && (
                  <span className="cg-ben-field-error">{fieldErrors.representativeName}</span>
                )}
              </label>

              <label className="cg-ben-field">
                <span className="cg-ben-field-label">Representative Contact (Optional)</span>
                <input
                  className={`cg-ben-input${fieldErrors.representativeContact ? " cg-ben-input-invalid" : ""}`}
                  inputMode="tel"
                  value={form.representativeContact}
                  maxLength={16}
                  disabled={saving}
                  placeholder="+919876543210"
                  onChange={(e) => {
                    onClearErrors();
                    onUpdateField("representativeContact", e.target.value);
                  }}
                />
                {fieldErrors.representativeContact && (
                  <span className="cg-ben-field-error">{fieldErrors.representativeContact}</span>
                )}
              </label>
            </div>
          )}

          <label
            style={{
              display: "flex",
              gap: 9,
              alignItems: "flex-start",
              fontSize: 12.5,
              color: "#334155",
              padding: "9px 11px",
              borderRadius: 8,
              background: "#f8fafc",
              border: fieldErrors.consentAcknowledged ? "1px solid #dc2626" : "1px solid #e2e8f0",
              cursor: "pointer",
            }}
          >
            <input
              type="checkbox"
              required
              checked={form.consentAcknowledged}
              disabled={saving}
              style={{ marginTop: 2 }}
              onChange={(e) => {
                onClearErrors();
                onUpdateField("consentAcknowledged", e.target.checked);
              }}
            />
            <span>
              I confirm that the beneficiary or authorized representative acknowledged this stated purpose.
            </span>
          </label>
          {fieldErrors.consentAcknowledged && (
            <span className="cg-ben-field-error">{fieldErrors.consentAcknowledged}</span>
          )}
        </div>
      </div>
    </section>
  );

  const renderSectionProjectAndBenefits = () => (
    <section className="cg-ben-sec-card">
      <div className="cg-ben-sec-head">
        <h3 className="cg-ben-sec-head-title">
          <Briefcase size={15} aria-hidden="true" />
          <span>5. Project &amp; Benefits Details</span>
        </h3>
      </div>
      <div className="cg-ben-sec-body">
        <div className="cg-ben-form-grid-2">
          <div className="cg-ben-field">
            <span className="cg-ben-field-label">Project / Program (Optional)</span>
            {mode === "create" && canLinkProjects ? (
              <div style={{ display: "grid", gap: 6 }}>
                <input
                  className="cg-ben-input"
                  value={intakeQuery}
                  maxLength={80}
                  disabled={saving}
                  placeholder="Search eligible branch projects..."
                  onChange={(e) => onIntakeQueryChange(e.target.value)}
                />
                {intakeProjectLoading ? (
                  <div className="cg-ben-skeleton" style={{ height: 36 }} />
                ) : intakeProjectIssue ? (
                  <span className="cg-ben-field-error">{intakeProjectIssue}</span>
                ) : intakeProjects.length === 0 ? (
                  <span className="cg-ben-field-hint">No eligible projects in selected branch.</span>
                ) : (
                  <div className="cg-ben-project-checklist">
                    {intakeProjects.map((x) => {
                      const checked = intakeSelected.some((y) => y.value === x.value);
                      return (
                        <label key={x.value} className="cg-ben-project-check-row">
                          <input
                            type="checkbox"
                            checked={checked}
                            disabled={saving || (intakeSelected.length >= 20 && !checked)}
                            onChange={(e) => onToggleIntakeProject(x, e.target.checked)}
                          />
                          <span>{x.label}</span>
                        </label>
                      );
                    })}
                  </div>
                )}
                {intakeSelected.length > 0 && (
                  <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                    {intakeSelected.map((x) => (
                      <button
                        key={x.value}
                        type="button"
                        className="cg-ben-btn cg-ben-btn-outline-blue cg-ben-btn-sm"
                        style={{ height: 26, fontSize: 11.5 }}
                        disabled={saving}
                        onClick={() => onToggleIntakeProject(x, false)}
                      >
                        <span>{x.label}</span>
                        <X size={12} aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <output className="cg-ben-input cg-ben-input-readonly" style={{ display: "flex", alignItems: "center", height: "auto", minHeight: 38, padding: "6px 11px" }}>
                {mode === "edit"
                  ? projectSummaryLabel
                  : "Optional — requires project assignment permission"}
              </output>
            )}
          </div>

          <ClassificationSelect
            kind="beneficiaryCategory"
            label="Category"
            value={form.beneficiaryCategory}
            onChange={(v) => onUpdateField("beneficiaryCategory", v)}
            disabled={saving}
            modalEditor
            placeholder="Select..."
          />

          <label className="cg-ben-field">
            <span className="cg-ben-field-label">Benefit / Scheme</span>
            <input
              className={`cg-ben-input${fieldErrors.benefitScheme ? " cg-ben-input-invalid" : ""}`}
              value={form.benefitScheme}
              maxLength={160}
              disabled={saving}
              placeholder="e.g. Maternal Nutrition Support"
              onChange={(e) => {
                onClearErrors();
                onUpdateField("benefitScheme", e.target.value);
              }}
            />
            {fieldErrors.benefitScheme && (
              <span className="cg-ben-field-error">{fieldErrors.benefitScheme}</span>
            )}
          </label>

          <ClassificationSelect
            kind="assistanceType"
            label="Assistance Type"
            value={form.assistanceType}
            onChange={(v) => {
              onClearErrors();
              onUpdateField("assistanceType", v);
            }}
            disabled={saving}
            modalEditor
            placeholder="Select..."
          />
        </div>

        <div className="cg-ben-benefit-bar">
          <label className="cg-ben-field" style={{ flex: "1 1 200px" }}>
            <span className="cg-ben-field-label">Total Amount (₹)</span>
            {form.benefitItems.length > 0 ? (
              <output className="cg-ben-input cg-ben-input-readonly" style={{ display: "flex", alignItems: "center" }}>
                {formatInrMinor(itemsTotal.total)} (Calculated from line items)
              </output>
            ) : (
              <input
                className={`cg-ben-input${fieldErrors.plannedAmountRupees ? " cg-ben-input-invalid" : ""}`}
                value={form.plannedAmountRupees}
                maxLength={15}
                disabled={saving}
                placeholder="0"
                onChange={(e) => {
                  onClearErrors();
                  onUpdateField("plannedAmountRupees", e.target.value);
                }}
              />
            )}
            {fieldErrors.plannedAmountRupees && (
              <span className="cg-ben-field-error">{fieldErrors.plannedAmountRupees}</span>
            )}
          </label>

          <button
            type="button"
            className="cg-ben-btn cg-ben-btn-outline-blue"
            disabled={saving || form.benefitItems.length >= 50}
            onClick={addBenefitItem}
          >
            <Plus size={15} aria-hidden="true" />
            <span>Add Benefit Item</span>
          </button>
        </div>

        <div className="cg-ben-benefit-table-wrap">
          <table className="cg-ben-benefit-table">
            <thead>
              <tr>
                <th style={{ width: 34 }}>#</th>
                <th>Benefit Item / Support</th>
                <th style={{ width: 84 }}>Qty</th>
                <th style={{ width: 120 }}>Unit Amount (₹)</th>
                <th style={{ width: 110 }}>Total Amount (₹)</th>
                <th style={{ width: 64 }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {form.benefitItems.length === 0 ? (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: "18px 12px", color: "#64748b" }}>
                    No benefit items added yet. Click &quot;+ Add Benefit Item&quot; above.
                  </td>
                </tr>
              ) : (
                form.benefitItems.map((item, idx) => {
                  const lineTotal = calcBenefitLineMinor(item.quantity, item.unitAmountRupees);
                  return (
                    <tr key={item.id}>
                      <td>{idx + 1}</td>
                      <td>
                        <input
                          className={`cg-ben-input${fieldErrors[`item_${item.id}_label`] ? " cg-ben-input-invalid" : ""}`}
                          style={{ height: 32, fontSize: 12.5 }}
                          value={item.itemLabel}
                          maxLength={160}
                          disabled={saving}
                          placeholder="e.g. Ration Kit"
                          onChange={(e) => updateBenefitItem(item.id, { itemLabel: e.target.value })}
                        />
                      </td>
                      <td>
                        <input
                          className={`cg-ben-input${fieldErrors[`item_${item.id}_qty`] ? " cg-ben-input-invalid" : ""}`}
                          style={{ height: 32, fontSize: 12.5 }}
                          value={item.quantity}
                          disabled={saving}
                          onChange={(e) => updateBenefitItem(item.id, { quantity: e.target.value })}
                        />
                      </td>
                      <td>
                        <input
                          className={`cg-ben-input${fieldErrors[`item_${item.id}_unit`] ? " cg-ben-input-invalid" : ""}`}
                          style={{ height: 32, fontSize: 12.5 }}
                          value={item.unitAmountRupees}
                          disabled={saving}
                          onChange={(e) =>
                            updateBenefitItem(item.id, { unitAmountRupees: e.target.value })
                          }
                        />
                      </td>
                      <td style={{ fontWeight: 600, whiteSpace: "nowrap" }}>
                        {lineTotal !== null ? formatInrMinor(lineTotal) : "—"}
                      </td>
                      <td>
                        <button
                          type="button"
                          className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
                          style={{ height: 28, padding: "0 8px", color: "#b91c1c" }}
                          aria-label={`Remove item ${idx + 1}`}
                          disabled={saving}
                          onClick={() => removeBenefitItem(item.id)}
                        >
                          <Trash2 size={13} aria-hidden="true" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
          <div className="cg-ben-benefit-total-bar">
            <span>Total Benefit Amount</span>
            <strong>{formatInrMinor(summaryMinor)}</strong>
          </div>
        </div>
      </div>
    </section>
  );

  const renderSectionDocuments = () => (
    <section className="cg-ben-sec-card">
      <div className="cg-ben-sec-head">
        <h3 className="cg-ben-sec-head-title">
          <UploadCloud size={15} aria-hidden="true" />
          <span>6. Documents (Optional)</span>
        </h3>
        <span className="cg-ben-sec-head-meta">Supported: PDF, JPG, PNG, WEBP (10 MB max each)</span>
      </div>
      <div className="cg-ben-sec-body">
        {!canUploadEvidence ? (
          <p className="cg-ben-field-hint" style={{ margin: 0 }}>
            Protected document upload is restricted for your current permissions. You may save the profile without documents.
          </p>
        ) : (
          <div className="cg-ben-docs-grid">
            <div
              className={`cg-ben-dropzone${dragOver ? " is-dragover" : ""}`}
              role="button"
              tabIndex={0}
              aria-label="Drag and drop files here or click to upload documents"
              onClick={() => !saving && fileInputRef.current?.click()}
              onKeyDown={(e) => {
                if ((e.key === "Enter" || e.key === " ") && !saving) {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                if (!saving && e.dataTransfer.files?.length) {
                  onAddStagedDocs(e.dataTransfer.files);
                }
              }}
            >
              <input
                ref={fileInputRef}
                id={fileInputId}
                type="file"
                multiple
                accept="application/pdf,image/jpeg,image/png,image/webp"
                style={{ display: "none" }}
                onChange={(e) => {
                  if (e.target.files?.length) onAddStagedDocs(e.target.files);
                  e.target.value = "";
                }}
              />
              <UploadCloud size={26} style={{ color: "#2563eb" }} aria-hidden="true" />
              <div style={{ fontSize: 12.5, fontWeight: 500, color: "#334155" }}>
                Drag &amp; drop files here or{" "}
                <span style={{ color: "#1d4ed8", textDecoration: "underline", fontWeight: 600 }}>
                  Click to Upload
                </span>
              </div>
              <small style={{ fontSize: 11, color: "#64748b" }}>
                Uploaded via CG-19 private evidence storage upon saving
              </small>
            </div>

            <div className="cg-ben-doc-list">
              {mode === "edit" && canReadEvidence && existingDocsLoading && (
                <div className="cg-ben-skeleton" style={{ height: 32 }} />
              )}
              {mode === "edit" && canReadEvidence && existingDocs.length > 0 && (
                <>
                  <small style={{ fontWeight: 600, color: "#475569" }}>
                    Already verified on profile ({existingDocs.length})
                  </small>
                  {existingDocs.map((doc) => (
                    <div key={doc.fileRef} className="cg-ben-doc-item">
                      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                        {doc.mime} · {formatFileSize(doc.size)}
                      </span>
                      <a
                        className="cg-ben-text-link"
                        href={"/api/beneficiary-evidence/files/" + doc.fileRef}
                        target="_blank"
                        rel="noreferrer"
                      >
                        Open
                      </a>
                    </div>
                  ))}
                </>
              )}

              {stagedDocs.length === 0 ? (
                <p
                  style={{
                    margin: "auto",
                    fontSize: 12.5,
                    color: "#64748b",
                    fontStyle: "italic",
                    textAlign: "center",
                    padding: "16px 8px",
                  }}
                >
                  {mode === "edit" && existingDocs.length > 0
                    ? "Stage additional documents to upload on save."
                    : "No documents uploaded yet."}
                </p>
              ) : (
                stagedDocs.map((doc) => (
                  <div key={doc.id} className="cg-ben-doc-item">
                    <div style={{ minWidth: 0 }}>
                      <div
                        style={{
                          fontWeight: 600,
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {doc.name}
                      </div>
                      <small style={{ color: doc.error ? "#dc2626" : "#64748b" }}>
                        {formatFileSize(doc.size)} · {doc.error ? doc.error : nice(doc.status)}
                      </small>
                    </div>
                    <button
                      type="button"
                      className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
                      style={{ height: 26, padding: "0 7px" }}
                      disabled={saving}
                      aria-label={`Remove ${doc.name}`}
                      onClick={() => onRemoveStagedDoc(doc.id)}
                    >
                      <X size={13} aria-hidden="true" />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );

  const renderDuplicateCheck = () => (
    <section className="cg-ben-sec-card">
      <div className="cg-ben-sec-head">
        <h3 className="cg-ben-sec-head-title">
          <ShieldCheck size={15} aria-hidden="true" />
          <span>Possible Existing Records (Optional Check)</span>
        </h3>
      </div>
      <div className="cg-ben-sec-body">
        <p style={{ margin: 0, fontSize: 12.5, color: "#64748b" }}>
          A family may share a phone or name. Matches are suggestions only; two people may have separate profiles.
        </p>
        <div>
          <button
            type="button"
            className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
            disabled={checkingDuplicates || (form.name.trim().length < 3 && !form.contactMobile.trim())}
            onClick={onCheckDuplicates}
          >
            {checkingDuplicates ? "Checking permitted records…" : "Check possible matches"}
          </button>
        </div>
        {duplicates && (
          <div aria-live="polite" style={{ fontSize: 12.5, display: "grid", gap: 6 }}>
            {!duplicates.items.length ? (
              <span style={{ color: "#15803d", fontWeight: 500 }}>
                No possible matches found in this branch.
              </span>
            ) : (
              <div style={{ display: "grid", gap: 5 }}>
                {duplicates.items.map((x) => (
                  <div
                    key={x.reference}
                    style={{
                      padding: "6px 10px",
                      borderRadius: 7,
                      background: "#fffbeb",
                      border: "1px solid #fde68a",
                    }}
                  >
                    <strong>{x.maskedName}</strong> · {x.beneficiaryType} · {x.reference}
                    {x.contactMatches ? " · Same contact" : ""}
                  </div>
                ))}
                {duplicates.hasMore && (
                  <span className="cg-ben-field-hint">
                    Other possible matches exist. Narrow the name or mobile.
                  </span>
                )}
              </div>
            )}
            <small className="cg-ben-field-hint">Do not merge or overwrite records automatically.</small>
          </div>
        )}
      </div>
    </section>
  );

  const renderSubmittedBy = () => (
    <section className="cg-ben-sec-card">
      <div className="cg-ben-sec-head">
        <h3 className="cg-ben-sec-head-title">
          <UserCheck size={15} aria-hidden="true" />
          <span>Submitted By (Auto Filled)</span>
        </h3>
      </div>
      <div className="cg-ben-sec-body">
        <div className="cg-ben-actor-strip">
          <div className="cg-ben-actor-id">
            <span className="cg-ben-actor-avatar" aria-hidden="true">
              <User size={17} />
            </span>
            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5, color: "#0f172a" }}>
                {actorDisplayName}
              </div>
              <div style={{ fontSize: 12, color: "#64748b" }}>{actorRoleName}</div>
            </div>
          </div>
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 12, fontWeight: 600, color: "#334155" }}>
              Submission Date &amp; Time
            </div>
            <div style={{ fontSize: 12, color: "#64748b" }}>
              {mode === "edit" && selected?.lastSubmittedAt
                ? new Date(selected.lastSubmittedAt).toLocaleString("en-IN")
                : "Recorded on submission"}
            </div>
          </div>
        </div>
      </div>
    </section>
  );

  const renderRightSummaryAside = () => (
    <aside className="cg-ben-intake-aside cg-ben-intake-col" aria-label="Summary and approval steps">
      <section className="cg-ben-sec-card">
        <div className="cg-ben-sec-head">
          <h3 className="cg-ben-sec-head-title">
            <ClipboardCheck size={15} aria-hidden="true" />
            <span>Beneficiary Summary</span>
          </h3>
        </div>
        <div className="cg-ben-sec-body" style={{ gap: 8 }}>
          <div className="cg-ben-overview-row">
            <span>Full Name</span>
            <strong>{form.name || "—"}</strong>
          </div>
          <div className="cg-ben-overview-row">
            <span>Type</span>
            <strong>{form.beneficiaryType || "—"}</strong>
          </div>
          <div className="cg-ben-overview-row">
            <span>Project</span>
            <strong style={{ maxWidth: 165, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={projectSummaryLabel}>
              {projectSummaryLabel}
            </strong>
          </div>
          <div className="cg-ben-overview-row">
            <span>Benefit</span>
            <strong>{form.benefitScheme || form.assistanceType || "—"}</strong>
          </div>
          <div className="cg-ben-overview-row">
            <span>Total Amount</span>
            <strong>{formatInrMinor(summaryMinor)}</strong>
          </div>
          <div className="cg-ben-overview-row">
            <span>Submitted By</span>
            <strong>{actorDisplayName}</strong>
          </div>
          <div className="cg-ben-overview-row">
            <span>Role</span>
            <strong>{actorRoleName}</strong>
          </div>
          <div className="cg-ben-overview-row">
            <span>Consent</span>
            <strong>{form.consentAcknowledged ? "Acknowledged" : "Not acknowledged"}</strong>
          </div>
          <div className="cg-ben-overview-row">
            <span>Status</span>
            <span
              className={`cg-ben-badge cg-ben-badge-${statusTone(
                mode === "create" ? "DRAFT" : selected?.verification ?? "DRAFT"
              )}`}
            >
              {mode === "create" ? "Draft (Not Submitted)" : nice(selected?.verification ?? "DRAFT")}
            </span>
          </div>
        </div>
      </section>

      <section className="cg-ben-sec-card">
        <div className="cg-ben-sec-head">
          <h3 className="cg-ben-sec-head-title">
            <ShieldCheck size={15} aria-hidden="true" />
            <span>Approval Process (After Submission)</span>
          </h3>
        </div>
        <div className="cg-ben-sec-body">
          <ol className="cg-ben-approval-steps">
            <li className="cg-ben-approval-step">
              <span className="cg-ben-approval-dot is-current">1</span>
              <div>
                <div style={{ fontWeight: 700, color: "#0f172a" }}>Submission (By Employee)</div>
                <div style={{ fontSize: 12, color: "#64748b" }}>
                  Create and submit beneficiary form
                </div>
              </div>
            </li>
            <li className="cg-ben-approval-step">
              <span className="cg-ben-approval-dot">2</span>
              <div>
                <div style={{ fontWeight: 700, color: "#0f172a" }}>Verification (By Project Head)</div>
                <div style={{ fontSize: 12, color: "#64748b" }}>
                  Verify details and documents
                </div>
              </div>
            </li>
            <li className="cg-ben-approval-step">
              <span className="cg-ben-approval-dot">3</span>
              <div>
                <div style={{ fontWeight: 700, color: "#0f172a" }}>Approval (By Program / Admin)</div>
                <div style={{ fontSize: 12, color: "#64748b" }}>
                  Final approval and activation
                </div>
              </div>
            </li>
          </ol>
        </div>
      </section>
    </aside>
  );

  const renderStep4Review = () => (
    <div style={{ display: "grid", gap: 14 }}>
      <div className="cg-ben-review-grid">
        <section className="cg-ben-sec-card">
          <div className="cg-ben-sec-head">
            <h3 className="cg-ben-sec-head-title">Basic &amp; Contact Information</h3>
            <button type="button" className="cg-ben-text-link" onClick={() => onStepChange(1)}>
              Edit
            </button>
          </div>
          <div className="cg-ben-sec-body">
            <dl className="cg-ben-review-dl">
              <div><dt>Full Name</dt><dd>{form.name || "—"}</dd></div>
              <div><dt>Gender</dt><dd>{nice(form.gender)}</dd></div>
              <div><dt>Date of Birth / Age</dt><dd>{form.dateOfBirth ? `${form.dateOfBirth} (${computedAge ?? "—"} yrs)` : `Not set (${nice(displayAgeGroup)})`}</dd></div>
              <div><dt>Beneficiary Type</dt><dd>{form.beneficiaryType || "—"}</dd></div>
              <div><dt>Category</dt><dd>{form.beneficiaryCategory || "—"}</dd></div>
              <div><dt>Mobile</dt><dd>{form.contactMobile || "—"}</dd></div>
              <div><dt>Alternate Mobile</dt><dd>{form.alternateMobile || "—"}</dd></div>
              <div><dt>Email</dt><dd>{form.email || "—"}</dd></div>
            </dl>
          </div>
        </section>

        <section className="cg-ben-sec-card">
          <div className="cg-ben-sec-head">
            <h3 className="cg-ben-sec-head-title">Address, Family &amp; Consent</h3>
            <button type="button" className="cg-ben-text-link" onClick={() => onStepChange(1)}>
              Edit
            </button>
          </div>
          <div className="cg-ben-sec-body">
            <dl className="cg-ben-review-dl">
              <div><dt>Branch</dt><dd>{selectedBranchName}</dd></div>
              <div><dt>Location</dt><dd>{[selectedBlockName, selectedDistrictName, selectedStateName].filter(v => v && v !== "—").join(", ") || "—"}</dd></div>
              <div><dt>Village / Address</dt><dd>{[form.village, form.address].filter(Boolean).join(" — ") || "—"}</dd></div>
              <div><dt>ID Proof</dt><dd>{form.identityProofType ? `${form.identityProofType} (•••• ${form.identityProofLastFour})` : "—"}</dd></div>
              <div><dt>Guardian / Father</dt><dd>{form.guardianName || "—"}</dd></div>
              <div><dt>Mother&apos;s Name</dt><dd>{form.motherName || "—"}</dd></div>
              <div><dt>Income / Group</dt><dd>{[form.annualFamilyIncome ? `₹${form.annualFamilyIncome}` : "", form.incomeGroup].filter(Boolean).join(" · ") || "—"}</dd></div>
              <div><dt>Consent</dt><dd>{nice(form.consentKind)} — {form.consentAcknowledged ? "Acknowledged" : "Pending"}</dd></div>
            </dl>
          </div>
        </section>

        <section className="cg-ben-sec-card">
          <div className="cg-ben-sec-head">
            <h3 className="cg-ben-sec-head-title">Project &amp; Benefits</h3>
            <button type="button" className="cg-ben-text-link" onClick={() => onStepChange(2)}>
              Edit
            </button>
          </div>
          <div className="cg-ben-sec-body">
            <dl className="cg-ben-review-dl">
              <div><dt>Projects</dt><dd>{projectSummaryLabel}</dd></div>
              <div><dt>Benefit / Scheme</dt><dd>{form.benefitScheme || "—"}</dd></div>
              <div><dt>Assistance Type</dt><dd>{form.assistanceType || "—"}</dd></div>
              <div><dt>Benefit Line Items</dt><dd>{form.benefitItems.length} items</dd></div>
              <div><dt>Total Planned Benefit</dt><dd>{formatInrMinor(summaryMinor)}</dd></div>
            </dl>
          </div>
        </section>

        <section className="cg-ben-sec-card">
          <div className="cg-ben-sec-head">
            <h3 className="cg-ben-sec-head-title">Documents &amp; Actor</h3>
            <button type="button" className="cg-ben-text-link" onClick={() => onStepChange(3)}>
              Edit
            </button>
          </div>
          <div className="cg-ben-sec-body">
            <dl className="cg-ben-review-dl">
              <div><dt>Staged Uploads</dt><dd>{stagedDocs.length} file(s)</dd></div>
              <div><dt>Existing Verified</dt><dd>{existingDocs.length} file(s)</dd></div>
              <div><dt>Submitted By</dt><dd>{actorDisplayName} ({actorRoleName})</dd></div>
              <div><dt>Remarks</dt><dd>{form.remarks || "—"}</dd></div>
            </dl>
          </div>
        </section>
      </div>
    </div>
  );

  return (
    <section className="cg-ben-intake-root" aria-labelledby="beneficiary-form-title">
      {/* Banner matching Reference 2 */}
      <div className="cg-ben-intake-banner">
        <div className="cg-ben-intake-banner-left">
          <Info size={16} aria-hidden="true" />
          <span id="beneficiary-form-title">
            {mode === "edit"
              ? `Editing beneficiary ${selected?.reference ?? ""} — update verified details or save draft changes.`
              : "Submit the completed form for verification, or save a draft to continue later."}
          </span>
        </div>
        {mode === "edit" && (
          <button
            type="button"
            className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
            disabled={saving}
            onClick={onBackToList}
          >
            Cancel Edit
          </button>
        )}
      </div>

      {/* 4-Step Stepper */}
      <nav className="cg-ben-stepper" aria-label="Beneficiary registration steps">
        {STEPS.map((s) => {
          const isActive = step === s.num;
          const isComplete = step > s.num && stepComplete(s.num);
          return (
            <button
              key={s.num}
              type="button"
              className={`cg-ben-step-btn${isActive ? " is-active" : ""}${isComplete ? " is-complete" : ""}`}
              aria-current={isActive ? "step" : undefined}
              disabled={saving}
              onClick={() => navigateToStep(s.num)}
            >
              <span className="cg-ben-step-num">
                {isComplete ? <Check size={12} strokeWidth={3} aria-hidden="true" /> : s.num}
              </span>
              <span className="cg-ben-step-label">{s.label}</span>
            </button>
          );
        })}
      </nav>

      {formError && (
        <div role="alert" className="cg-ben-alert cg-ben-alert-error">
          <span>{formError}</span>
        </div>
      )}

      <form onSubmit={handleSubmitDraft} noValidate style={{ display: "grid", gap: 14 }}>
        {step === 1 && (
          <div className="cg-ben-intake-grid">
            <div className="cg-ben-intake-col">
              {renderSectionBasic()}
              {renderSectionContact()}
              {renderSectionAddress()}
              {renderSectionAdditional()}
            </div>
            <div className="cg-ben-intake-col">
              {renderSectionProjectAndBenefits()}
              {renderSectionDocuments()}
              {renderDuplicateCheck()}
              {renderSubmittedBy()}
            </div>
            {renderRightSummaryAside()}
          </div>
        )}

        {step === 2 && (
          <div className="cg-ben-intake-grid" style={{ gridTemplateColumns: "minmax(0, 1fr) 300px" }}>
            <div className="cg-ben-intake-col">{renderSectionProjectAndBenefits()}</div>
            {renderRightSummaryAside()}
          </div>
        )}

        {step === 3 && (
          <div className="cg-ben-intake-grid" style={{ gridTemplateColumns: "minmax(0, 1fr) 300px" }}>
            <div className="cg-ben-intake-col">
              {renderSectionDocuments()}
              {renderDuplicateCheck()}
              {renderSubmittedBy()}
            </div>
            {renderRightSummaryAside()}
          </div>
        )}

        {step === 4 && (
          <div className="cg-ben-intake-grid" style={{ gridTemplateColumns: "minmax(0, 1fr) 300px" }}>
            {renderStep4Review()}
            {renderRightSummaryAside()}
          </div>
        )}

        {/* Sticky Bottom Action Bar matching Reference 2 */}
        <div className="cg-ben-sticky-footer">
          <div className="cg-ben-footer-group">
            {step === 1 ? (
              <button
                type="button"
                className="cg-ben-btn cg-ben-btn-secondary"
                disabled={saving}
                onClick={onBackToList}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Back to Beneficiaries</span>
              </button>
            ) : (
              <button
                type="button"
                className="cg-ben-btn cg-ben-btn-secondary"
                disabled={saving}
                onClick={() => navigateToStep((step - 1) as 1 | 2 | 3)}
              >
                <ArrowLeft size={14} aria-hidden="true" />
                <span>Previous Step</span>
              </button>
            )}
          </div>

          <div className="cg-ben-footer-group">
            <button
              type="button"
              className="cg-ben-btn cg-ben-btn-secondary"
              disabled={saving}
              onClick={onReset}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Reset Form</span>
            </button>

            <button
              type="submit"
              className="cg-ben-btn cg-ben-btn-outline-blue"
              disabled={saving}
            >
              <Save size={14} aria-hidden="true" />
              <span>{saving ? "Saving…" : mode === "create" ? "Save as Draft" : "Save Changes as Draft"}</span>
            </button>

            {step < 4 && (
              <button
                type="button"
                className="cg-ben-btn cg-ben-btn-secondary"
                disabled={saving}
                onClick={() => navigateToStep((step + 1) as 2 | 3 | 4)}
              >
                <span>Next Step</span>
                <ArrowRight size={14} aria-hidden="true" />
              </button>
            )}

            {canSubmitVerification && (
              <button
                type="button"
                className="cg-ben-btn cg-ben-btn-primary"
                disabled={saving}
                onClick={() => onSave(true)}
              >
                <Send size={14} aria-hidden="true" />
                <span>{saving ? "Submitting…" : "Submit"}</span>
              </button>
            )}
          </div>
        </div>
      </form>
    </section>
  );
}
