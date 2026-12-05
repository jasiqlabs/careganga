"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowRight,
  BadgeCheck,
  Building2,
  Calendar,
  CalendarCheck,
  Check,
  Clock,
  Coins,
  CreditCard,
  FileText,
  Headphones,
  Home,
  Info,
  Landmark,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Wallet,
  Zap,
} from "lucide-react";
import styles from "./online-payment-processing-step.module.css";

type MerchantSource = {
  onlineAvailable?: boolean;
  reason?: string;
  status?: string;
  state?: string;
  checkoutAvailable?: boolean;
  publicKeyId?: string | null;
  orderRef?: string | null;
  amountMinor?: string;
  patientPayableMinor?: string;
  paidMinor?: string;
  refundedOrPartial?: boolean;
  message?: string;
  provider?: string;
};

type PaymentMethodId = "UPI" | "CREDIT_CARD" | "DEBIT_CARD" | "NET_BANKING" | "WALLET";

export interface OnlinePaymentProcessingProps {
  bookingRef: string;
  bookingId: string;
  doctorName: string;
  primarySpecialty: string;
  qualifications: string;
  centerName: string;
  centerAddress: string;
  selectedDate: string;
  selectedSlotLabel: string;
  approvedFeeMinor: number | null;
  contributionMinor: number;
  contributionText: string;
  payableMinor: number | null;
}

const ID_RE = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const RZP_RE = /^order_[A-Za-z0-9]{8,60}$/;

function initials(name: string): string {
  const parts = name
    .replace(/^dr\.?\s+/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "DR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

const formatINR = (minor: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100);

function formatDisplayDate(yyyyMmDd: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(yyyyMmDd)) return yyyyMmDd;
  const [y, m, d] = yyyyMmDd.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return new Intl.DateTimeFormat("en-IN", {
    weekday: "short",
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(dt);
}

async function merchantApi<T>(path: string, payload?: object): Promise<T> {
  const r = await fetch("/api/healthcare-assistance/merchant/" + path, {
    credentials: "same-origin",
    cache: "no-store",
    method: payload ? "POST" : "GET",
    ...(payload
      ? {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(payload),
        }
      : {}),
  });
  if (!r.ok) {
    throw Object.assign(
      new Error(
        r.status === 401
          ? "Sign in again to view your center payment."
          : r.status === 403
            ? "This center or consultation is not available to you."
            : r.status === 404
              ? "Original center payment source is unavailable."
              : r.status === 409
                ? "Payment already pending or source changed. Check the original order."
                : "Payment provider outcome is uncertain. Check the original order first."
      ),
      { status: r.status }
    );
  }
  return r.json() as Promise<T>;
}

function loadRazorpaySDK(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.Razorpay) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-cg17-provider-checkout="razorpay"]'
    );
    if (existing) {
      existing.addEventListener("load", () => resolve(), { once: true });
      existing.addEventListener(
        "error",
        () => reject(Error("Checkout unavailable.")),
        { once: true }
      );
      return;
    }
    const script = document.createElement("script");
    script.dataset.cg17ProviderCheckout = "razorpay";
    script.src = "https://checkout.razorpay.com/v1/checkout.js";
    script.async = true;
    script.referrerPolicy = "no-referrer";
    script.onload = () =>
      window.Razorpay ? resolve() : reject(Error("Checkout unavailable."));
    script.onerror = () =>
      reject(Error("Verified checkout cannot be loaded."));
    document.head.appendChild(script);
  });
}

const METHODS: Array<{
  id: PaymentMethodId;
  title: string;
  subtitle: string;
  badges: string[];
}> = [
  {
    id: "UPI",
    title: "UPI (Recommended)",
    subtitle: "Pay instantly using any UPI app",
    badges: ["UPI", "PhonePe", "GPay", "Paytm"],
  },
  {
    id: "CREDIT_CARD",
    title: "Credit Card",
    subtitle: "Visa, Mastercard, RuPay, Amex",
    badges: ["VISA", "Mastercard", "AMEX"],
  },
  {
    id: "DEBIT_CARD",
    title: "Debit Card",
    subtitle: "Pay using your debit card",
    badges: ["VISA", "RuPay"],
  },
  {
    id: "NET_BANKING",
    title: "Net Banking",
    subtitle: "Pay through your bank account",
    badges: ["SBI", "HDFC", "ICICI", "+ More Banks"],
  },
  {
    id: "WALLET",
    title: "Wallet",
    subtitle: "Use your preferred wallet",
    badges: ["Paytm", "Amazon Pay", "MobiKwik"],
  },
];

export function OnlinePaymentProcessingStep(p: OnlinePaymentProcessingProps) {
  const [selectedMethod, setSelectedMethod] = useState<PaymentMethodId>("UPI");
  const [source, setSource] = useState<MerchantSource | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [waiting, setWaiting] = useState(false);
  const [uncertain, setUncertain] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [statusMsg, setStatusMsg] = useState("");

  const requestKey = useRef<string | null>(null);
  const endpoint = `me/appointments/${p.bookingRef}`;
  const validRef = ID_RE.test(p.bookingRef);

  const refreshStatus = useCallback(async () => {
    if (!validRef) throw Error("Original consultation unavailable.");
    const result = await merchantApi<MerchantSource>(endpoint);
    if (
      result.checkoutAvailable &&
      (!result.orderRef ||
        !RZP_RE.test(result.orderRef) ||
        !result.publicKeyId?.startsWith("rzp_") ||
        !result.amountMinor ||
        !/^\d{1,11}$/.test(result.amountMinor))
    ) {
      throw Error("Unverified center checkout response.");
    }
    setSource(result);
    if (result.state === "CONFIRMED") {
      setWaiting(false);
      setUncertain(false);
      setStatusMsg(
        "Payment verified by provider! Your appointment is confirmed."
      );
    }
    return result;
  }, [endpoint, validRef]);

  useEffect(() => {
    let active = true;
    setLoading(true);
    setErrorMsg("");
    void refreshStatus()
      .catch((e) => {
        if (active) {
          setErrorMsg(
            e instanceof Error
              ? e.message
              : "Actual center payment is unavailable."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [refreshStatus]);

  async function launchRazorpay(v: MerchantSource) {
    if (
      !v.checkoutAvailable ||
      !v.orderRef ||
      !v.publicKeyId ||
      !v.amountMinor ||
      !RZP_RE.test(v.orderRef)
    ) {
      return;
    }
    await loadRazorpaySDK();
    if (!window.Razorpay) throw Error("Provider checkout is unavailable.");
    setWaiting(true);
    const instance = new window.Razorpay({
      key: v.publicKeyId,
      order_id: v.orderRef,
      amount: Number(v.amountMinor),
      currency: "INR",
      name: p.centerName || "Verified Healthcare Center",
      description: `Consultation (${p.bookingId}) — center-owned merchant`,
      handler: () => {
        setStatusMsg(
          "Checkout returned. Waiting for verified provider webhook confirmation..."
        );
        void refreshStatus().catch(() => {});
      },
      modal: {
        ondismiss: () => {
          setWaiting(false);
          setStatusMsg(
            "Checkout closed. No payment is confirmed until verified by provider."
          );
        },
      },
      theme: { color: "#0B6E31" },
    });
    instance.open();
  }

  async function beginCheckout() {
    if (!validRef || busy || uncertain) return;
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      if (source?.checkoutAvailable) {
        await launchRazorpay(source);
        return;
      }
      if (!source?.onlineAvailable) {
        throw Error(
          "This center has no independently verified online merchant. Pay at center remains active for your confirmed booking."
        );
      }
      if (!requestKey.current) requestKey.current = crypto.randomUUID();
      const order = await merchantApi<MerchantSource>(endpoint + "/checkout", {
        requestKey: requestKey.current,
      });
      setSource(order);
      if (order.checkoutAvailable) {
        requestKey.current = null;
        await launchRazorpay(order);
      } else {
        setUncertain(
          order.state === "UNKNOWN" || order.state === "INITIALIZING"
        );
        setStatusMsg(
          order.message ??
            "Order still pending provider verification. Do not create another order."
        );
      }
    } catch (e) {
      const status =
        e && typeof e === "object" && "status" in e && typeof e.status === "number"
          ? e.status
          : 503;
      setUncertain(status >= 500);
      setErrorMsg(
        e instanceof Error
          ? e.message
          : "The center checkout cannot be confirmed."
      );
    } finally {
      setBusy(false);
    }
  }

  async function reconcileOrder() {
    if (busy) return;
    setBusy(true);
    setErrorMsg("");
    setStatusMsg("");
    try {
      const res = await merchantApi<MerchantSource>(endpoint + "/reconcile", {});
      setSource(res);
      if (res.checkoutAvailable || res.state === "CONFIRMED") {
        setUncertain(false);
      }
      setStatusMsg(res.message ?? "Original provider order checked.");
    } catch (e) {
      setErrorMsg(
        e instanceof Error
          ? e.message
          : "Original provider order cannot be reconciled."
      );
    } finally {
      setBusy(false);
    }
  }

  const state = source?.state ?? source?.status ?? "UNAVAILABLE";
  const isPaid = state === "CONFIRMED";
  const payableLabel =
    p.payableMinor !== null ? formatINR(p.payableMinor) : "—";
  const activeMethodObj =
    METHODS.find((m) => m.id === selectedMethod) ?? METHODS[0];

  return (
    <div className={styles.workspace}>
      {/* 1. Top Breadcrumb Bar */}
      <div className={styles.breadcrumbBar}>
        <nav aria-label="Breadcrumb" className={styles.breadcrumbNav}>
          <Link href="/" className={styles.breadcrumbHome}>
            <Home size={14} aria-hidden="true" />
            <span>Home</span>
          </Link>
          <span>&gt;</span>
          <Link href="/healthcare" className={styles.breadcrumbLink}>
            Healthcare Assistance
          </Link>
          <span>&gt;</span>
          <Link href="/health-network?tab=doctors" className={styles.breadcrumbLink}>
            Doctor Consultation
          </Link>
          <span>&gt;</span>
          <span className={styles.breadcrumbLink}>Book Appointment</span>
          <span>&gt;</span>
          <span className={styles.breadcrumbCurrent}>Payment</span>
        </nav>

        <span className={styles.breadcrumbPill}>
          <ShieldCheck size={14} aria-hidden="true" />
          <span>Online Payment Gateway &amp; Payment Processing</span>
        </span>
      </div>

      {/* 4-Step Horizontal Progress Stepper */}
      <div className={styles.stepperCard} aria-label="Appointment booking steps">
        <div className={styles.stepItem}>
          <span className={styles.stepCircleDone} aria-hidden="true">
            <Check size={14} />
          </span>
          <span className={styles.stepLabelDone}>Select Doctor</span>
        </div>

        <div className={styles.stepLineDone} aria-hidden="true" />

        <div className={styles.stepItem}>
          <span className={styles.stepCircleDone} aria-hidden="true">
            <Check size={14} />
          </span>
          <span className={styles.stepLabelDone}>Choose Date &amp; Time</span>
        </div>

        <div className={styles.stepLineDone} aria-hidden="true" />

        <div className={styles.stepItem}>
          <span className={styles.stepCircleDone} aria-hidden="true">
            <Check size={14} />
          </span>
          <span className={styles.stepLabelDone}>
            Patient Details &amp; Registration
          </span>
        </div>

        <div className={styles.stepLineDone} aria-hidden="true" />

        <div className={styles.stepItem}>
          <span
            className={isPaid ? styles.stepCircleDone : styles.stepCircleActive}
            aria-current={isPaid ? undefined : "step"}
          >
            {isPaid ? <Check size={14} /> : "4"}
          </span>
          <span
            className={isPaid ? styles.stepLabelDone : styles.stepLabelActive}
          >
            Confirm &amp; Payment
          </span>
        </div>
      </div>

      {/* 2. Main 3-Column Payment Workspace */}
      <div className={styles.grid3}>
        {/* Left Column: Booking Summary & Payment Details */}
        <div className={styles.colStack}>
          <aside className={styles.card} aria-label="Booking Summary">
            <div className={styles.cardHead}>
              <h2 className={styles.cardHeadTitle}>
                <CalendarCheck size={16} aria-hidden="true" />
                <span>Booking Summary</span>
              </h2>
            </div>

            <div className={styles.cardBody}>
              <div className={styles.docHeader}>
                <div className={styles.docAvatar} aria-hidden="true">
                  {initials(p.doctorName)}
                </div>
                <div className={styles.docMeta}>
                  <div className={styles.docNameRow}>
                    <h3 className={styles.docName}>{p.doctorName}</h3>
                    <BadgeCheck
                      size={16}
                      className={styles.icoBlue}
                      aria-label="Verified doctor"
                    />
                  </div>
                  <span className={styles.docQual}>
                    {p.primarySpecialty}
                    {p.qualifications ? ` (${p.qualifications})` : ""}
                  </span>
                </div>
              </div>

              <div className={styles.metaRows}>
                <div className={styles.metaRow}>
                  <span className={styles.metaLabel}>
                    <FileText
                      size={13}
                      className={styles.icoGreen}
                      aria-hidden="true"
                    />
                    <span>Booking ID</span>
                  </span>
                  <span className={styles.metaVal}>{p.bookingId}</span>
                </div>

                <div className={styles.metaRow}>
                  <span className={styles.metaLabel}>
                    <Calendar
                      size={13}
                      className={styles.icoGreen}
                      aria-hidden="true"
                    />
                    <span>Appointment Date</span>
                  </span>
                  <span className={styles.metaVal}>
                    {formatDisplayDate(p.selectedDate)}
                  </span>
                </div>

                <div className={styles.metaRow}>
                  <span className={styles.metaLabel}>
                    <Clock
                      size={13}
                      className={styles.icoGreen}
                      aria-hidden="true"
                    />
                    <span>Appointment Time</span>
                  </span>
                  <span className={styles.metaVal}>{p.selectedSlotLabel}</span>
                </div>

                <div className={styles.centerCardMini}>
                  <div className={styles.centerIconBox} aria-hidden="true">
                    <Building2 size={16} />
                  </div>
                  <div className={styles.centerMetaMini}>
                    <strong>{p.centerName}</strong>
                    <span>{p.centerAddress}</span>
                  </div>
                </div>
              </div>
            </div>
          </aside>

          {/* Payment Details Card */}
          <div className={styles.creamBox}>
            <div className={styles.creamBoxHead}>
              <Coins size={15} className={styles.icoAmber} aria-hidden="true" />
              <span>Payment Details</span>
            </div>
            <div className={styles.feeRow}>
              <span>Consultation Fee (Actual)</span>
              <strong>
                {p.approvedFeeMinor !== null
                  ? formatINR(p.approvedFeeMinor)
                  : "—"}
              </strong>
            </div>
            <div className={styles.feeRow}>
              <span>CareGanga Contribution</span>
              <strong className={styles.feeGreen}>
                {p.contributionMinor > 0
                  ? `- ${formatINR(p.contributionMinor)}`
                  : p.contributionText}
              </strong>
            </div>
            <div className={styles.feeTotalRow}>
              <span>Patient Payable Amount</span>
              <strong>{payableLabel}</strong>
            </div>
          </div>
        </div>

        {/* Center Column: Select Payment Method */}
        <section className={styles.card} aria-label="Select Payment Method">
          <div className={styles.cardHead}>
            <h2 className={styles.cardHeadTitle}>
              <CreditCard size={16} aria-hidden="true" />
              <span>Select Payment Method</span>
            </h2>
          </div>

          <div className={styles.cardBody}>
            <div className={styles.methodList}>
              {METHODS.map((m) => {
                const active = selectedMethod === m.id;
                return (
                  <button
                    key={m.id}
                    type="button"
                    className={`${styles.methodRowBtn} ${
                      active ? styles.methodRowActive : ""
                    }`}
                    onClick={() => setSelectedMethod(m.id)}
                  >
                    <div className={styles.methodLeft}>
                      <span
                        className={`${styles.radioDot} ${
                          active ? styles.radioDotActive : ""
                        }`}
                        aria-hidden="true"
                      >
                        {active && <span className={styles.radioDotInner} />}
                      </span>
                      {m.id === "UPI" && (
                        <Smartphone
                          size={18}
                          className={styles.icoGreen}
                          aria-hidden="true"
                        />
                      )}
                      {m.id === "CREDIT_CARD" && (
                        <CreditCard
                          size={18}
                          className={styles.icoGreen}
                          aria-hidden="true"
                        />
                      )}
                      {m.id === "DEBIT_CARD" && (
                        <CreditCard
                          size={18}
                          className={styles.icoGreen}
                          aria-hidden="true"
                        />
                      )}
                      {m.id === "NET_BANKING" && (
                        <Landmark
                          size={18}
                          className={styles.icoGreen}
                          aria-hidden="true"
                        />
                      )}
                      {m.id === "WALLET" && (
                        <Wallet
                          size={18}
                          className={styles.icoGreen}
                          aria-hidden="true"
                        />
                      )}
                      <div>
                        <span className={styles.methodTitle}>{m.title}</span>
                        <span className={styles.methodSub}>{m.subtitle}</span>
                      </div>
                    </div>

                    <div className={styles.badgeCluster}>
                      {m.badges.map((b) => (
                        <span key={b} className={styles.netBadge}>
                          {b}
                        </span>
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>

            <div className={styles.gatewayStrip}>
              <div className={styles.gatewayLeft}>
                <Info
                  size={16}
                  className={styles.icoAmber}
                  aria-hidden="true"
                />
                <div>
                  <strong>Secure &amp; Trusted Payment</strong>
                  <span>
                    Payments are processed through a secure, encrypted gateway.
                  </span>
                </div>
              </div>
              <span className={styles.razorpayPill}>
                Powered by {source?.provider || "Razorpay"}
              </span>
            </div>
          </div>
        </section>

        {/* Right Column: Payment Processing */}
        <aside className={styles.card} aria-label="Payment Processing">
          <div className={styles.cardHead}>
            <h2 className={styles.cardHeadTitle}>
              <ShieldCheck size={16} aria-hidden="true" />
              <span>Payment Processing</span>
            </h2>
          </div>

          <div className={styles.cardBody}>
            <div className={styles.amountHeader}>
              <span className={styles.amountTitle}>
                <span>Pay via {activeMethodObj.title.replace(" (Recommended)", "")}</span>
              </span>
              <div className={styles.amountBox}>
                <span>Amount to Pay</span>
                <strong>{payableLabel}</strong>
              </div>
            </div>

            {loading && (
              <div className={styles.statusNotice} role="status">
                Checking verified center merchant availability...
              </div>
            )}

            {errorMsg && (
              <div className={styles.errorNotice} role="alert">
                {errorMsg}
              </div>
            )}

            {statusMsg && (
              <div className={styles.statusNotice} role="status">
                {statusMsg}
              </div>
            )}

            {isPaid ? (
              <div style={{ display: "grid", gap: 10 }}>
                <div className={styles.statusNotice}>
                  Payment Confirmed! Booking{" "}
                  <strong>{p.bookingId}</strong> is paid and verified.
                </div>
                <Link href="/patients/me" className={styles.primaryCta}>
                  <span>View Appointment &amp; Slip</span>
                  <ArrowRight size={16} aria-hidden="true" />
                </Link>
              </div>
            ) : !loading && source?.onlineAvailable ? (
              <>
                <p style={{ fontSize: "0.78rem", color: "#475569", margin: 0 }}>
                  Click below to open the verified Razorpay checkout for{" "}
                  <strong>{p.centerName}</strong> and pay via{" "}
                  <strong>{activeMethodObj.title.replace(" (Recommended)", "")}</strong>.
                </p>

                {waiting && (
                  <div className={styles.waitingBanner} role="status">
                    <div className={styles.waitingRow}>
                      <Loader2 size={18} className={styles.spinner} />
                      <span>Waiting for Payment...</span>
                    </div>
                    <span className={styles.waitingSub}>
                      Do not close this window. We are verifying your payment.
                    </span>
                  </div>
                )}

                {!uncertain && (
                  <button
                    type="button"
                    className={styles.primaryCta}
                    disabled={busy || loading}
                    onClick={() => void beginCheckout()}
                  >
                    <Lock size={15} aria-hidden="true" />
                    <span>
                      {busy
                        ? "Preparing Secure Checkout..."
                        : source.checkoutAvailable
                          ? `Open Verified Checkout (${payableLabel}) →`
                          : `Proceed to Pay ${payableLabel} →`}
                    </span>
                  </button>
                )}

                {(uncertain || ["UNKNOWN", "INITIALIZING"].includes(state)) && (
                  <button
                    type="button"
                    className={styles.secondaryBtn}
                    disabled={busy}
                    onClick={() => void reconcileOrder()}
                  >
                    Recover Original Provider Order (Do Not Pay Twice)
                  </button>
                )}

                <button
                  type="button"
                  className={styles.secondaryBtn}
                  disabled={busy}
                  onClick={() => {
                    setBusy(true);
                    void refreshStatus().finally(() => setBusy(false));
                  }}
                >
                  <RefreshCw size={14} aria-hidden="true" />
                  <span>Refresh Payment Status</span>
                </button>
              </>
            ) : (
              !loading && (
                <div style={{ display: "grid", gap: 10 }}>
                  <div className={styles.statusNotice}>
                    Your appointment <strong>{p.bookingId}</strong> is{" "}
                    <strong>confirmed for Pay at Center</strong>. This center
                    does not currently have an active online merchant configured.
                  </div>
                  <Link href="/patients/me" className={styles.primaryCta}>
                    <span>View Confirmed Booking &amp; Slip</span>
                    <ArrowRight size={16} aria-hidden="true" />
                  </Link>
                </div>
              )
            )}
          </div>
        </aside>
      </div>

      {/* 3. Bottom 4-Item Trust & Support Strip */}
      <div className={styles.bottomStrip}>
        <div className={styles.stripItem}>
          <Lock size={18} className={styles.icoGreen} aria-hidden="true" />
          <div>
            <strong>100% Secure Payment</strong>
            <span>Your payment is safe with bank-grade encryption.</span>
          </div>
        </div>

        <div className={styles.stripItem}>
          <Zap size={18} className={styles.icoGreen} aria-hidden="true" />
          <div>
            <strong>Instant Confirmation</strong>
            <span>
              Get booking confirmation immediately after payment.
            </span>
          </div>
        </div>

        <div className={styles.stripItem}>
          <FileText size={18} className={styles.icoGreen} aria-hidden="true" />
          <div>
            <strong>Digital Receipt</strong>
            <span>Download payment receipt &amp; appointment details.</span>
          </div>
        </div>

        <div className={styles.stripItem}>
          <Headphones
            size={18}
            className={styles.icoGreen}
            aria-hidden="true"
          />
          <div>
            <strong>Need Help?</strong>
            <span>
              Visit{" "}
              <Link
                href="/contact"
                style={{ color: "#0B6E31", fontWeight: 700 }}
              >
                CareGanga Support
              </Link>{" "}
              for assistance.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
