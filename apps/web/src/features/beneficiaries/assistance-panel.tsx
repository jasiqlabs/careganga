"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertCircle,
  CheckCircle2,
  HandHeart,
  HeartHandshake,
  Loader2,
  Plus,
  RefreshCw,
} from "lucide-react";

type Choice = { value: string; label: string; projectRef?: string | null; unit?: string; scale?: number };
type Case = {
  ref: string;
  reference: string;
  category: string;
  kind: "MATERIAL" | "FINANCIAL";
  quantity: string | null;
  unit: string | null;
  amountMinor: string | null;
  requestedOn: string;
  state: string;
  revision: number;
};
type Review = { status: string; caseNumber?: string; canReview: boolean; caseRef: string | null; revision?: number };
type Allocation = {
  ref: string;
  action: "ISSUE" | "RETURN" | "PAYMENT";
  quantity: string | null;
  amountMinor: string | null;
  stockOperationRef: string | null;
  voucherRef: string | null;
  ownerReference: string | null;
  status: string;
  createdAt: string;
  own: boolean;
  proofRequired?: boolean;
  recoveryVoucherNumber?: string | null;
  recoveryCreatedAt?: string | null;
  recoveryVerified?: boolean;
};
type Delivery = {
  items: Allocation[];
  totals: {
    status: string;
    grossQuantity: string;
    returnedQuantity: string;
    netQuantity: string;
    paidMinor: string;
    reversedMinor: string;
    netMinor: string;
  };
  hasMore: boolean;
};
type Proof = { fileRef: string; fileVersion: number; sourceVersion?: number; mime: string; createdAt: string };
type Choices = {
  stores: Choice[];
  items: Choice[];
  projects: Choice[];
  activities: Choice[];
  visits: Choice[];
  campaigns: Choice[];
  responsible: Choice[];
  selfRef: string;
};
type PaymentChoices = { years: Choice[]; accounts: Choice[]; paymentAccounts: Choice[] };
type Props = {
  beneficiary: { ref: string; revision: number; verification: string; lifecycle: string; consentRevoked: boolean };
  canManage: boolean;
  canReview: boolean;
  canDeliver: boolean;
  canStock: boolean;
  canFinance: boolean;
  canEvidence: boolean;
};

const pretty = (s: string) => s.toLowerCase().replaceAll("_", " ").replace(/^./, (c) => c.toUpperCase());
const day = () => new Date(Date.now() + 330 * 60000).toISOString().slice(0, 10);
const money = (minor: string | null | undefined) => {
  const n = BigInt(minor ?? "0");
  return "₹" + (n / 100n).toString() + "." + (n % 100n).toString().padStart(2, "0");
};
function toMinor(v: string) {
  if (!/^[0-9]{1,12}(?:\.[0-9]{1,2})?$/.test(v)) {
    throw Error("Enter a positive rupee amount with at most two decimal places.");
  }
  const [a, b = ""] = v.split(".");
  const n = BigInt(a) * 100n + BigInt((b + "00").slice(0, 2));
  if (n < 1n || n > 99999999999999n) throw Error("Enter a valid positive rupee amount.");
  return n.toString();
}
const initial = () => ({
  category: "",
  kind: "MATERIAL" as "MATERIAL" | "FINANCIAL",
  location: "",
  item: "",
  quantity: "",
  amount: "",
  date: day(),
  responsible: "",
  project: "",
  activity: "",
  visit: "",
  campaign: "",
});
type Command = { path: string; body: Record<string, unknown>; requiresPassword?: boolean; kind: string };

async function api<T>(path: string, body?: Record<string, unknown>): Promise<T> {
  const r = await fetch("/api" + path, {
    method: body ? "POST" : "GET",
    cache: "no-store",
    ...(body ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) } : {}),
  });
  const x = await r.json().catch(() => null);
  if (!r.ok || x === null) {
    throw Object.assign(Error(x?.message ?? "Original assistance source unavailable."), {
      status: r.status || 503,
    });
  }
  return x as T;
}
const uuid = () => crypto.randomUUID();

function Field({
  label,
  value,
  change,
  type = "text",
  disabled = false,
}: {
  label: string;
  value: string;
  change: (v: string) => void;
  type?: string;
  disabled?: boolean;
}) {
  return (
    <label className="cg-ben-field">
      <span className="cg-ben-field-label">{label}</span>
      <input
        type={type}
        className="cg-ben-input"
        value={value}
        disabled={disabled}
        onChange={(e) => change(e.target.value)}
        autoComplete={type === "password" ? "off" : undefined}
      />
    </label>
  );
}

function Select({
  label,
  value,
  change,
  items,
  disabled = false,
  optional = false,
}: {
  label: string;
  value: string;
  change: (v: string) => void;
  items: Choice[];
  disabled?: boolean;
  optional?: boolean;
}) {
  return (
    <label className="cg-ben-field">
      <span className="cg-ben-field-label">{label}</span>
      <select
        className="cg-ben-select"
        value={value}
        disabled={disabled}
        onChange={(e) => change(e.target.value)}
      >
        <option value="">{optional ? "Not selected" : "Choose an option"}</option>
        {items.map((x) => (
          <option key={x.value} value={x.value}>
            {x.label}
          </option>
        ))}
      </select>
    </label>
  );
}

export function AssistancePanel({
  beneficiary,
  canManage,
  canReview,
  canDeliver,
  canStock,
  canFinance,
  canEvidence,
}: Props) {
  const reduceMotion = useReducedMotion();
  const [cases, setCases] = useState<Case[] | null>(null);
  const [selected, setSelected] = useState<Case | null>(null);
  const [review, setReview] = useState<Review | null>(null);
  const [delivery, setDelivery] = useState<Delivery | null>(null);
  const [caseEvents, setCaseEvents] = useState<{ action: string; revision: number; at: string }[] | null>(null);
  const [choices, setChoices] = useState<Choices | null>(null);
  const [payments, setPayments] = useState<PaymentChoices | null>(null);
  const [form, setForm] = useState(initial);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [password, setPassword] = useState("");
  const [decision, setDecision] = useState("APPROVE");
  const [qty, setQty] = useState("");
  const [amount, setAmount] = useState("");
  const [year, setYear] = useState("");
  const [posting, setPosting] = useState(day);
  const [debit, setDebit] = useState("");
  const [payment, setPayment] = useState("");
  const [returnOf, setReturnOf] = useState("");
  const [allocation, setAllocation] = useState<Allocation | null>(null);
  const [proofs, setProofs] = useState<Proof[]>([]);
  const [proofRef, setProofRef] = useState("");
  const [movementProofs, setMovementProofs] = useState<Proof[]>([]);
  const [movementProofRef, setMovementProofRef] = useState("");
  const [attested, setAttested] = useState(false);
  const command = useRef<Command | null>(null);
  const running = useRef(false);
  const sequence = useRef(0);

  const eligible =
    beneficiary.verification === "VERIFIED" &&
    beneficiary.lifecycle === "ACTIVE" &&
    !beneficiary.consentRevoked;

  const change = (k: keyof ReturnType<typeof initial>, v: string) =>
    setForm((f) => ({
      ...f,
      [k]: v,
      ...(k === "project" ? { activity: "", visit: "", campaign: "" } : {}),
    }));

  const refresh = async (focus?: string) => {
    const n = ++sequence.current;
    setRefreshing(true);
    try {
      const v = await api<{ items: Case[] }>(
        "/assistance?beneficiaryRef=" + encodeURIComponent(beneficiary.ref)
      );
      if (n !== sequence.current) return;
      setCases(v.items);
      const c = v.items.find((x) => x.ref === (focus ?? selected?.ref));
      setSelected(c ?? null);
      if (!c) {
        setReview(null);
        setDelivery(null);
        setCaseEvents(null);
        return;
      }
      const [r, d, h] = await Promise.all([
        api<Review>("/assistance/" + c.ref + "/review").catch(() => null),
        api<Delivery>("/assistance/" + c.ref + "/fulfillment").catch(() => null),
        api<{ events: { action: string; revision: number; at: string }[] }>(
          "/assistance/" + c.ref + "/history"
        ).catch(() => null),
      ]);
      if (n !== sequence.current) return;
      setReview(r);
      setDelivery(d);
      setCaseEvents(h?.events ?? null);
      if (!r || !d || !h) {
        setError("Some original source information is unavailable. Refresh before acting.");
      }
    } catch (e) {
      if (n === sequence.current) {
        setCases(null);
        setSelected(null);
        setDelivery(null);
        setReview(null);
        setError(e instanceof Error ? e.message : "Assistance information unavailable.");
      }
    } finally {
      if (n === sequence.current) setRefreshing(false);
    }
  };

  useEffect(() => {
    void refresh();
    return () => {
      sequence.current++;
    };
  }, [beneficiary.ref, beneficiary.revision]);

  const choose = async (c: Case) => {
    setSelected(c);
    setReview(null);
    setDelivery(null);
    setCaseEvents(null);
    setAllocation(null);
    setPayments(null);
    setProofs([]);
    setProofRef("");
    setReturnOf("");
    setAttested(false);
    setPassword("");
    setRemarks("");
    setQty("");
    setAmount("");
    await refresh(c.ref);
  };

  const open = async () => {
    setError("");
    setShowForm(true);
    setChoices(null);
    setForm(initial());
    try {
      const v = await api<Choices>("/assistance/options?beneficiaryRef=" + beneficiary.ref);
      setChoices(v);
      setForm((f) => ({
        ...f,
        responsible: v.selfRef,
        kind: v.stores.length && v.items.length ? "MATERIAL" : "FINANCIAL",
      }));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request choices unavailable.");
    }
  };

  const submitCommand = async (next?: Command) => {
    if (running.current) return;
    const c = command.current ?? next;
    if (!c) return;
    command.current = c;
    running.current = true;
    setBusy(true);
    setError("");
    try {
      const result = await api<{ ref?: string; status?: string; state?: string }>(c.path, {
        ...c.body,
        ...(c.requiresPassword ? { currentPassword: password } : {}),
      });
      command.current = null;
      setUncertain(false);
      setPassword("");
      setNotice(
        "Original source confirmed: " +
          pretty(result.status ?? result.state ?? (c.kind === "CREATE" ? "REQUESTED" : "ACCEPTED"))
      );
      if (c.kind === "CREATE") {
        setShowForm(false);
        setForm(initial());
        await refresh(result.ref);
      } else {
        setAllocation(null);
        setProofRef("");
        setAttested(false);
        await refresh(selected?.ref);
      }
    } catch (e) {
      const status = (e as { status?: number }).status;
      setPassword("");
      if (!uncertain && [400, 401, 403, 404, 409, 422].includes(status ?? 0)) {
        command.current = null;
        setUncertain(false);
      } else {
        setUncertain(true);
      }
      setError(e instanceof Error ? e.message : "Outcome unknown. Retry the original request.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const send = (path: string, body: Record<string, unknown>, kind: string, requiresPassword = false) => {
    if (uncertain || busy) return;
    void submitCommand({ path, body, kind, requiresPassword });
  };
  const locked = busy || uncertain;

  const create = () => {
    try {
      if (!choices || !form.category.trim() || !form.date) {
        throw Error("Enter the assistance category and date.");
      }
      if (form.kind === "MATERIAL" && (!form.item || !form.location || !form.quantity)) {
        throw Error("Choose an item, warehouse and quantity.");
      }
      send(
        "/assistance",
        {
          requestKey: uuid(),
          beneficiaryRef: beneficiary.ref,
          expectedRevision: beneficiary.revision,
          category: form.category,
          kind: form.kind,
          requestedOn: form.date,
          responsibleRef: form.responsible || null,
          projectRef: form.project || null,
          activityRef: form.activity || null,
          visitRef: form.visit || null,
          campaignRef: form.campaign || null,
          ...(form.kind === "MATERIAL"
            ? { itemRef: form.item, locationRef: form.location, quantity: form.quantity }
            : { amountMinor: toMinor(form.amount) }),
        },
        "CREATE"
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Check assistance details.");
    }
  };

  const submit = () => {
    if (selected) {
      send(
        "/assistance/" + selected.ref + "/submit",
        { requestKey: uuid(), expectedRevision: selected.revision },
        "SUBMIT"
      );
    }
  };
  const decide = () => {
    if (review?.caseRef && review.revision) {
      send(
        "/assistance/review-cases/" + review.caseRef + "/decide",
        {
          requestKey: uuid(),
          expectedRevision: review.revision,
          action: decision,
          remarks,
        },
        "REVIEW",
        true
      );
    }
  };
  const prepareStock = () => {
    if (selected && qty) {
      send(
        "/assistance/" + selected.ref + (returnOf ? "/return" : "/deliver-material"),
        {
          requestKey: uuid(),
          expectedRevision: selected.revision,
          quantity: qty,
          ...(returnOf ? { returnOfRef: returnOf } : {}),
        },
        "STOCK"
      );
    }
  };
  const paymentOptions = async () => {
    if (!selected) return;
    setError("");
    try {
      setPayments(await api<PaymentChoices>("/assistance/" + selected.ref + "/payment-options"));
    } catch (e) {
      setError(e instanceof Error ? e.message : "Finance choices unavailable.");
    }
  };
  const preparePayment = () => {
    if (!selected) return;
    try {
      send(
        "/assistance/" + selected.ref + "/deliver-financial",
        {
          requestKey: uuid(),
          expectedRevision: selected.revision,
          amountMinor: toMinor(amount),
          financialYearRef: year,
          postingDate: posting,
          debitAccountRef: debit,
          paymentAccountRef: payment,
        },
        "PAYMENT"
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : "Check the amount.");
    }
  };
  const chooseAllocation = async (x: Allocation) => {
    setAllocation(x);
    setProofRef("");
    setProofs([]);
    setMovementProofRef("");
    setMovementProofs([]);
    setAttested(false);
    setError("");
    try {
      if (x.status === "PENDING_STOCK" && x.stockOperationRef && canEvidence && canStock && x.own) {
        const v = await api<{ files: Proof[] }>(
          "/inventory/movement-evidence/operations/" + x.stockOperationRef
        );
        setMovementProofs(v.files);
      }
      if (
        (["ISSUED_AWAITING_HANDOVER", "RETURN_AWAITING_CONFIRMATION", "PAID_AWAITING_HANDOVER"].includes(
          x.status
        ) ||
          (x.status === "PAID" && x.recoveryVerified)) &&
        canEvidence
      ) {
        const v = await api<{ files: Proof[] }>(
          "/beneficiary-evidence/beneficiaries/" + beneficiary.ref
        );
        setProofs(
          v.files.filter(
            (p) =>
              p.sourceVersion === beneficiary.revision &&
              Date.parse(p.createdAt) >= Date.parse(x.recoveryCreatedAt ?? x.createdAt)
          )
        );
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Verified evidence unavailable.");
    }
  };
  const confirmStock = () => {
    if (!allocation?.stockOperationRef) return;
    const p = movementProofs.find((x) => x.fileRef === movementProofRef);
    send(
      "/inventory/operations/" + allocation.stockOperationRef + "/confirm",
      { proofRef: p?.fileRef ?? null, proofVersion: p?.fileVersion ?? null },
      "CONFIRM_STOCK"
    );
  };
  const handover = () => {
    if (!selected || !allocation || !attested) return;
    const p = proofs.find((x) => x.fileRef === proofRef);
    if (!p) return;
    send(
      "/assistance/" + selected.ref + "/confirm-handover",
      {
        requestKey: uuid(),
        expectedRevision: selected.revision,
        fulfillmentRef: allocation.ref,
        proofRef: p.fileRef,
        proofVersion: p.fileVersion,
        handoverConfirmed: true,
      },
      "HANDOVER"
    );
  };
  const prepareRecovery = () => {
    if (selected && allocation && year) {
      send(
        "/assistance/" + selected.ref + "/prepare-recovery",
        {
          requestKey: uuid(),
          expectedRevision: selected.revision,
          fulfillmentRef: allocation.ref,
          financialYearRef: year,
          postingDate: posting,
        },
        "RECOVERY"
      );
    }
  };
  const confirmRecovery = () => {
    if (!selected || !allocation || !attested) return;
    const p = proofs.find((x) => x.fileRef === proofRef);
    if (p) {
      send(
        "/assistance/" + selected.ref + "/confirm-recovery",
        {
          requestKey: uuid(),
          expectedRevision: selected.revision,
          fulfillmentRef: allocation.ref,
          proofRef: p.fileRef,
          proofVersion: p.fileVersion,
          handoverConfirmed: true,
        },
        "RECOVERY_CONFIRM"
      );
    }
  };

  const allocationLabel = (x: Allocation) =>
    pretty(x.action) +
    " · " +
    (x.amountMinor ? money(x.amountMinor) : (x.quantity ?? "") + " " + (selected?.unit ?? "")) +
    (x.ownerReference ? " · " + x.ownerReference : "");
  const proofChoices = (xs: Proof[]) =>
    xs.map((x, i) => ({
      value: x.fileRef,
      label: (x.mime === "application/pdf" ? "PDF" : "Image") + " " + (i + 1) + " · " + new Date(x.createdAt).toLocaleString(),
    }));
  const canRequest = canManage && eligible;

  return (
    <section className="cg-ben-detail-card" aria-label="Beneficiary assistance">
      <div className="cg-ben-card-head">
        <div className="cg-ben-card-title-group">
          <span className="cg-ben-card-icon is-emerald" aria-hidden="true">
            <HeartHandshake size={17} />
          </span>
          <div>
            <h3>Assistance &amp; delivery history</h3>
            <p className="cg-ben-card-subtitle">
              Approval, warehouse issue, verified payment and actual recipient handover are distinct steps.
            </p>
          </div>
        </div>
        <div className="cg-ben-card-actions">
          <button
            type="button"
            className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
            disabled={busy || refreshing}
            onClick={() => void refresh()}
          >
            <RefreshCw size={13} className={refreshing ? "cg-ben-spin" : undefined} aria-hidden="true" />
            <span>{refreshing ? "Refreshing…" : "Refresh status"}</span>
          </button>
          {canRequest && (
            <button
              type="button"
              className="cg-ben-btn cg-ben-btn-primary cg-ben-btn-sm"
              disabled={locked}
              onClick={() => void open()}
            >
              <Plus size={14} aria-hidden="true" />
              <span>Request assistance</span>
            </button>
          )}
        </div>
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

      {uncertain && (
        <div role="alert" className="cg-ben-assist-subpanel">
          <strong style={{ fontSize: 13, color: "#b91c1c" }}>
            Outcome not confirmed. Do not create another request.
          </strong>
          {command.current?.requiresPassword && (
            <Field
              label="Current Foundation password"
              value={password}
              change={setPassword}
              type="password"
              disabled={busy}
            />
          )}
          <div>
            <button
              type="button"
              className="cg-ben-btn cg-ben-btn-primary cg-ben-btn-sm"
              disabled={busy || (!!command.current?.requiresPassword && password.length < 8)}
              onClick={() => void submitCommand()}
            >
              {busy && <Loader2 size={13} className="cg-ben-spin" aria-hidden="true" />}
              <span>Retry original command</span>
            </button>
          </div>
        </div>
      )}

      <AnimatePresence initial={false}>
        {showForm && (
          <motion.div
            className="cg-ben-assist-subpanel"
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4 }}
            transition={{ duration: 0.18 }}
          >
            <strong style={{ fontSize: 13.5, color: "#0f172a" }}>New assistance request</strong>
            {!choices ? (
              <p className="cg-ben-card-subtitle" style={{ margin: 0 }}>
                Loading genuine source choices or unavailable. Refresh to retry.
              </p>
            ) : (
              <div className="cg-ben-assist-grid">
                <Field
                  label="Assistance category"
                  value={form.category}
                  change={(v) => change("category", v)}
                  disabled={locked}
                />
                <Select
                  label="Assistance type"
                  value={form.kind}
                  change={(v) => change("kind", v)}
                  items={[
                    ...(choices.items.length && choices.stores.length
                      ? [{ value: "MATERIAL", label: "Material assistance" }]
                      : []),
                    { value: "FINANCIAL", label: "Financial assistance" },
                  ]}
                  disabled={locked}
                />
                {form.kind === "MATERIAL" ? (
                  <>
                    <Select
                      label="Warehouse"
                      value={form.location}
                      change={(v) => change("location", v)}
                      items={choices.stores}
                      disabled={locked}
                    />
                    <Select
                      label="Item"
                      value={form.item}
                      change={(v) => change("item", v)}
                      items={choices.items}
                      disabled={locked}
                    />
                    <Field
                      label={
                        "Requested quantity " +
                        (choices.items.find((x) => x.value === form.item)?.unit ?? "")
                      }
                      value={form.quantity}
                      change={(v) => change("quantity", v)}
                      disabled={locked}
                    />
                  </>
                ) : (
                  <Field
                    label="Requested amount (INR)"
                    value={form.amount}
                    change={(v) => change("amount", v)}
                    disabled={locked}
                  />
                )}
                <Field
                  label="Requested date"
                  value={form.date}
                  change={(v) => change("date", v)}
                  type="date"
                  disabled={locked}
                />
                <Select
                  label="Responsible officer"
                  value={form.responsible}
                  change={(v) => change("responsible", v)}
                  items={choices.responsible}
                  disabled={locked}
                />
                {!!choices.projects.length && (
                  <Select
                    label="Project (optional)"
                    value={form.project}
                    change={(v) => change("project", v)}
                    items={choices.projects}
                    optional
                    disabled={locked}
                  />
                )}
                {!!form.project && !!choices.activities.filter((x) => x.projectRef === form.project).length && (
                  <Select
                    label="Activity (optional)"
                    value={form.activity}
                    change={(v) => change("activity", v)}
                    items={choices.activities.filter((x) => x.projectRef === form.project)}
                    optional
                    disabled={locked}
                  />
                )}
                {!!form.project && !!choices.visits.filter((x) => x.projectRef === form.project).length && (
                  <Select
                    label="Completed field visit (optional)"
                    value={form.visit}
                    change={(v) => change("visit", v)}
                    items={choices.visits.filter((x) => x.projectRef === form.project)}
                    optional
                    disabled={locked}
                  />
                )}
                {!!choices.campaigns.filter((x) => !x.projectRef || x.projectRef === form.project).length && (
                  <Select
                    label="Campaign (optional)"
                    value={form.campaign}
                    change={(v) => change("campaign", v)}
                    items={choices.campaigns.filter((x) => !x.projectRef || x.projectRef === form.project)}
                    optional
                    disabled={locked}
                  />
                )}
              </div>
            )}
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              {choices && (
                <button
                  type="button"
                  className="cg-ben-btn cg-ben-btn-primary cg-ben-btn-sm"
                  disabled={locked}
                  onClick={create}
                >
                  {busy && <Loader2 size={13} className="cg-ben-spin" aria-hidden="true" />}
                  <span>Save request</span>
                </button>
              )}
              <button
                type="button"
                className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
                disabled={locked}
                onClick={() => setShowForm(false)}
              >
                Cancel
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {cases === null ? (
        <div className="cg-ben-empty-subtle">
          <span>Assistance records unavailable or loading.</span>
        </div>
      ) : cases.length === 0 ? (
        <div className="cg-ben-empty-subtle">
          <HandHeart size={22} style={{ color: "#94a3b8" }} aria-hidden="true" />
          <strong style={{ color: "#334155" }}>No assistance requests yet.</strong>
          <span>
            {canRequest
              ? "Use Request assistance above once the beneficiary is verified and active."
              : "Assistance requests appear here after verification and approval."}
          </span>
        </div>
      ) : (
        <div className="cg-ben-assist-case-list">
          {cases.map((c) => (
            <button
              type="button"
              key={c.ref}
              disabled={locked}
              onClick={() => void choose(c)}
              className={`cg-ben-assist-case-btn${selected?.ref === c.ref ? " is-selected" : ""}`}
            >
              <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap" }}>
                <strong style={{ fontSize: 13 }}>
                  {c.reference} · {c.category}
                </strong>
                <span className="cg-ben-badge cg-ben-badge-info">{pretty(c.state)}</span>
              </div>
              <div style={{ fontSize: 12, color: "#475569" }}>
                {c.kind === "MATERIAL" ? `${c.quantity} ${c.unit}` : money(c.amountMinor)} · {c.requestedOn}
              </div>
            </button>
          ))}
        </div>
      )}

      {selected && (
        <div className="cg-ben-assist-subpanel">
          <div style={{ display: "flex", justifyContent: "space-between", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
            <strong style={{ fontSize: 13.5 }}>{selected.reference}</strong>
            <span className="cg-ben-badge cg-ben-badge-neutral">
              {pretty(selected.state)}
              {review?.caseNumber ? " · " + review.caseNumber : ""}
            </span>
          </div>

          <div style={{ display: "grid", gap: 4 }}>
            <strong style={{ fontSize: 12.5, color: "#334155" }}>Request history</strong>
            {caseEvents === null ? (
              <p className="cg-ben-card-subtitle" style={{ margin: 0 }}>History unavailable.</p>
            ) : (
              caseEvents.map((e) => (
                <p key={e.revision} style={{ margin: 0, fontSize: 12.5, color: "#475569" }}>
                  {pretty(e.action)} · {new Date(e.at).toLocaleString()}
                </p>
              ))
            )}
          </div>

          {selected.state === "DRAFT" && canRequest && (
            <div>
              <button
                type="button"
                className="cg-ben-btn cg-ben-btn-primary cg-ben-btn-sm"
                disabled={locked}
                onClick={submit}
              >
                {busy && <Loader2 size={13} className="cg-ben-spin" aria-hidden="true" />}
                <span>Submit for independent approval</span>
              </button>
            </div>
          )}

          {review?.canReview && canReview && eligible && (
            <div className="cg-ben-assist-subpanel" style={{ background: "#ffffff" }}>
              <Select
                label="Review decision"
                value={decision}
                change={setDecision}
                items={["APPROVE", "RETURN", "REJECT"].map((value) => ({ value, label: pretty(value) }))}
                disabled={locked}
              />
              <Field label="Remarks" value={remarks} change={setRemarks} disabled={locked} />
              <Field
                label="Current Foundation password"
                type="password"
                value={password}
                change={setPassword}
                disabled={locked}
              />
              <div>
                <button
                  type="button"
                  className="cg-ben-btn cg-ben-btn-primary cg-ben-btn-sm"
                  disabled={locked || password.length < 8 || (decision !== "APPROVE" && remarks.trim().length < 3)}
                  onClick={decide}
                >
                  Confirm independent decision
                </button>
              </div>
            </div>
          )}

          {delivery ? (
            <div style={{ display: "grid", gap: 8 }}>
              <div style={{ fontSize: 12.5 }}>
                <strong>{pretty(delivery.totals.status)}</strong> ·{" "}
                {selected.kind === "MATERIAL"
                  ? `Handed over: ${delivery.totals.grossQuantity} ${selected.unit} · Returned: ${delivery.totals.returnedQuantity} · Net: ${delivery.totals.netQuantity}`
                  : `Paid: ${money(delivery.totals.paidMinor)} · Recovered: ${money(delivery.totals.reversedMinor)} · Net: ${money(delivery.totals.netMinor)}`}
              </div>

              {selected.state === "APPROVED" && eligible && canDeliver && selected.kind === "MATERIAL" && canStock && (
                <div className="cg-ben-assist-subpanel" style={{ background: "#ffffff" }}>
                  <Select
                    label="Stock action"
                    value={returnOf}
                    change={setReturnOf}
                    items={delivery.items
                      .filter((x) => x.status === "DELIVERED")
                      .map((x) => ({ value: x.ref, label: "Return " + allocationLabel(x) }))}
                    optional
                    disabled={locked}
                  />
                  <Field
                    label={(returnOf ? "Return" : "Issue") + " quantity (" + selected.unit + ")"}
                    value={qty}
                    change={setQty}
                    disabled={locked}
                  />
                  <div>
                    <button
                      type="button"
                      className="cg-ben-btn cg-ben-btn-primary cg-ben-btn-sm"
                      disabled={locked || !qty}
                      onClick={prepareStock}
                    >
                      {returnOf ? "Prepare original warehouse return" : "Prepare original warehouse issue"}
                    </button>
                  </div>
                </div>
              )}

              {selected.state === "APPROVED" && eligible && canDeliver && selected.kind === "FINANCIAL" && canFinance && (
                <div className="cg-ben-assist-subpanel" style={{ background: "#ffffff" }}>
                  <div>
                    <button
                      type="button"
                      className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
                      disabled={locked}
                      onClick={() => void paymentOptions()}
                    >
                      Choose original finance accounts
                    </button>
                  </div>
                  {payments && (
                    <div className="cg-ben-assist-grid">
                      <Field label="Amount (INR)" value={amount} change={setAmount} disabled={locked} />
                      <Select label="Open financial year" value={year} change={setYear} items={payments.years} disabled={locked} />
                      <Field label="Posting date" type="date" value={posting} change={setPosting} disabled={locked} />
                      <Select label="Expense account" value={debit} change={setDebit} items={payments.accounts} disabled={locked} />
                      <Select label="Cash / bank payment account" value={payment} change={setPayment} items={payments.paymentAccounts} disabled={locked} />
                      <div style={{ gridColumn: "1 / -1" }}>
                        <button
                          type="button"
                          className="cg-ben-btn cg-ben-btn-primary cg-ben-btn-sm"
                          disabled={locked || !year || !debit || !payment || !amount}
                          onClick={preparePayment}
                        >
                          Prepare original payment voucher
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              )}

              {delivery.items.map((x) => (
                <button
                  type="button"
                  key={x.ref}
                  className={`cg-ben-assist-case-btn${allocation?.ref === x.ref ? " is-selected" : ""}`}
                  disabled={locked}
                  onClick={() => void chooseAllocation(x)}
                >
                  <strong style={{ fontSize: 12.5 }}>{allocationLabel(x)}</strong>
                  <span style={{ fontSize: 11.5, color: "#475569" }}>{pretty(x.status)}</span>
                </button>
              ))}

              {delivery.hasMore && (
                <p className="cg-ben-card-subtitle" style={{ margin: 0 }}>
                  Showing most recent 100 allocations. Totals include all confirmed source events.
                </p>
              )}
            </div>
          ) : (
            <p className="cg-ben-card-subtitle" style={{ margin: 0 }}>
              Fulfillment status unavailable. Do not infer delivery from approval.
            </p>
          )}

          {allocation && (
            <div className="cg-ben-assist-subpanel" style={{ background: "#ffffff" }}>
              <strong style={{ fontSize: 13 }}>{allocationLabel(allocation)}</strong>
              <span className="cg-ben-badge cg-ben-badge-info" style={{ justifySelf: "start" }}>
                {pretty(allocation.status)}
              </span>

              {allocation.status === "PAID" && canDeliver && canFinance && eligible && (
                <div className="cg-ben-assist-subpanel">
                  <strong style={{ fontSize: 12.5 }}>Financial recovery (full original payment)</strong>
                  {!allocation.recoveryVoucherNumber ? (
                    <>
                      <div>
                        <button
                          type="button"
                          className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
                          disabled={locked}
                          onClick={() => void paymentOptions()}
                        >
                          Load permitted finance years
                        </button>
                      </div>
                      {payments && (
                        <>
                          <Select label="Financial year" value={year} change={setYear} items={payments.years} disabled={locked} />
                          <Field label="Recovery date" value={posting} change={setPosting} type="date" disabled={locked} />
                          <div>
                            <button
                              type="button"
                              className="cg-ben-btn cg-ben-btn-primary cg-ben-btn-sm"
                              disabled={locked || !year}
                              onClick={prepareRecovery}
                            >
                              Prepare original recovery voucher
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  ) : (
                    <>
                      <p style={{ margin: 0, fontSize: 12.5 }}>
                        Recovery voucher {allocation.recoveryVoucherNumber}. Complete independent{" "}
                        <a href="/admin/finance">Finance</a> approval and posting; bank recovery also needs verified reconciliation. Refresh the assistance record.
                      </p>
                      {allocation.recoveryVerified && canEvidence && (
                        <>
                          <div>
                            <button
                              type="button"
                              className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
                              disabled={locked}
                              onClick={() => void chooseAllocation(allocation)}
                            >
                              Refresh recovery proofs
                            </button>
                          </div>
                          <Select
                            label="Verified separate beneficiary return proof"
                            value={proofRef}
                            change={setProofRef}
                            items={proofChoices(proofs)}
                            disabled={locked}
                          />
                          <label className="cg-ben-assist-check">
                            <input
                              type="checkbox"
                              checked={attested}
                              disabled={locked}
                              onChange={(e) => setAttested(e.target.checked)}
                            />
                            <span>Confirm actual funds returned</span>
                          </label>
                          <div>
                            <button
                              type="button"
                              className="cg-ben-btn cg-ben-btn-primary cg-ben-btn-sm"
                              disabled={locked || !attested || !proofRef}
                              onClick={confirmRecovery}
                            >
                              Confirm verified financial recovery
                            </button>
                          </div>
                        </>
                      )}
                    </>
                  )}
                </div>
              )}

              {allocation.status === "PENDING_STOCK" && allocation.own && canStock && canDeliver && eligible && (
                <>
                  {allocation.proofRequired && (
                    <>
                      <p style={{ margin: 0, fontSize: 12.5 }}>
                        Upload the original movement proof in{" "}
                        <a href="/admin/inventory">Inventory → Stock operations</a>, then refresh the proof choices.
                      </p>
                      <Select
                        label="Verified warehouse proof"
                        value={movementProofRef}
                        change={setMovementProofRef}
                        items={proofChoices(movementProofs)}
                        disabled={locked}
                      />
                      <div>
                        <button
                          type="button"
                          className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
                          disabled={locked}
                          onClick={() => void chooseAllocation(allocation)}
                        >
                          Refresh movement proofs
                        </button>
                      </div>
                    </>
                  )}
                  <div>
                    <button
                      type="button"
                      className="cg-ben-btn cg-ben-btn-primary cg-ben-btn-sm"
                      disabled={locked || (!!allocation.proofRequired && !movementProofRef)}
                      onClick={confirmStock}
                    >
                      Confirm warehouse operation
                    </button>
                  </div>
                </>
              )}

              {allocation.status === "PENDING_PAYMENT" && (
                <p style={{ margin: 0, fontSize: 12.5 }}>
                  Complete approval, verified disbursement and posting of the original voucher in{" "}
                  <a href="/admin/finance">Finance</a>. Refresh to check the actual outcome.
                </p>
              )}

              {["ISSUED_AWAITING_HANDOVER", "RETURN_AWAITING_CONFIRMATION", "PAID_AWAITING_HANDOVER"].includes(
                allocation.status
              ) &&
                canDeliver &&
                canEvidence &&
                eligible && (
                  <>
                    <p style={{ margin: 0, fontSize: 12.5 }}>
                      Upload a separate, current private handover or return document in the beneficiary evidence section above.
                    </p>
                    <div>
                      <button
                        type="button"
                        className="cg-ben-btn cg-ben-btn-secondary cg-ben-btn-sm"
                        disabled={locked}
                        onClick={() => void chooseAllocation(allocation)}
                      >
                        Refresh verified handover proofs
                      </button>
                    </div>
                    <Select
                      label="Verified handover evidence"
                      value={proofRef}
                      change={setProofRef}
                      items={proofChoices(proofs)}
                      disabled={locked}
                    />
                    <label className="cg-ben-assist-check">
                      <input
                        type="checkbox"
                        checked={attested}
                        disabled={locked}
                        onChange={(e) => setAttested(e.target.checked)}
                      />
                      <span>
                        Confirm actual recipient handover or return, not just an issued item or payment request.
                      </span>
                    </label>
                    <div>
                      <button
                        type="button"
                        className="cg-ben-btn cg-ben-btn-primary cg-ben-btn-sm"
                        disabled={locked || !proofRef || !attested}
                        onClick={handover}
                      >
                        Confirm actual outcome
                      </button>
                    </div>
                  </>
                )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
