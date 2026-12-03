"use client";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  CalendarCheck,
  CalendarClock,
  Check,
  Copy,
  FileText,
  Info,
  MapPin,
  RefreshCw,
} from "lucide-react";
import { HealthSelect } from "../health-network/health-select";
import styles from "./my-consultation-history.module.css";

type Booking = {
  bookingRef: string;
  bookingId: string;
  doctorRef: string;
  centerRef: string;
  doctorName: string;
  centerName: string;
  startAt: string;
  endAt: string;
  timeZone: string;
  consultationFeeMinor: string;
  bookingStatus: string;
  canPatientChange: boolean;
  paymentMode: string;
  collectionStatus: string;
  version: number;
};
type Result = { items: Booking[]; next: string | null };

const money = (minor: string) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
  }).format(Number(minor) / 100);

function doctorInitials(name: string) {
  const parts = name
    .replace(/^dr\.?\s+/i, "")
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "DR";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function statusClass(status: string) {
  const upper = status.toUpperCase();
  if (upper === "CANCELLED" || upper === "NO_SHOW") {
    return styles.statusCancelled;
  }
  if (upper === "COMPLETED") {
    return styles.statusCompleted;
  }
  return styles.statusConfirmed;
}

function isPaidStatus(collectionStatus: string) {
  const upper = collectionStatus.toUpperCase();
  return upper.includes("PAID") || upper === "COLLECTED" || upper === "SETTLED";
}

export function MyConsultationHistory({
  onSelectBooking,
}: {
  onSelectBooking?: (bookingRef: string) => void;
}) {
  const [items, setItems] = useState<Booking[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [moreBusy, setMoreBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [uncertain, setUncertain] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const keys = useRef<Map<string, string>>(new Map());
  const listSeq = useRef(0);

  const refresh = useCallback(async () => {
    const turn = ++listSeq.current;
    setLoading(true);
    setItems([]);
    setNextCursor(null);
    setMoreBusy(false);
    try {
      const query = new URLSearchParams();
      if (statusFilter) query.set("status", statusFilter);
      const r = await fetch(
        "/api/consultations/me" + (query.size ? "?" + query.toString() : ""),
        {
          cache: "no-store",
          credentials: "same-origin",
        },
      );
      const data: unknown = await r.json().catch(() => null);
      if (!r.ok) {
        throw Error(
          data &&
            typeof data === "object" &&
            "message" in data &&
            typeof data.message === "string"
            ? data.message
            : "Your appointment history cannot be confirmed.",
        );
      }
      if (
        !data ||
        typeof data !== "object" ||
        !("items" in data) ||
        !Array.isArray(data.items)
      ) {
        throw Error("Your appointments could not be verified.");
      }
      if (turn !== listSeq.current) return;
      const result = data as Result;
      if (!(result.next === null || typeof result.next === "string")) {
        throw Error("Your appointments could not be verified.");
      }
      setItems(result.items);
      setNextCursor(result.next);
      setUncertain(false);
    } catch (e) {
      if (turn === listSeq.current) throw e;
    } finally {
      if (turn === listSeq.current) setLoading(false);
    }
  }, [statusFilter]);

  useEffect(() => {
    let active = true;
    setNotice("");
    void refresh().catch((e) => {
      if (active) {
        setNotice(
          e instanceof Error
            ? e.message
            : "Your appointments are temporarily unavailable.",
        );
      }
    });
    return () => {
      active = false;
      listSeq.current++;
    };
  }, [refresh]);

  async function more() {
    if (moreBusy || busy || loading || uncertain || !nextCursor) return;
    const turn = listSeq.current;
    setMoreBusy(true);
    setNotice("");
    try {
      const query = new URLSearchParams({ after: nextCursor });
      if (statusFilter) query.set("status", statusFilter);
      const r = await fetch("/api/consultations/me?" + query.toString(), {
        cache: "no-store",
        credentials: "same-origin",
      });
      const raw: unknown = await r.json().catch(() => null);
      if (
        !r.ok ||
        !raw ||
        typeof raw !== "object" ||
        !("items" in raw) ||
        !Array.isArray(raw.items)
      ) {
        throw Error("Older consultations cannot be confirmed. Try again.");
      }
      const page = raw as Result;
      if (turn !== listSeq.current) return;
      if (!(page.next === null || typeof page.next === "string")) {
        throw Error("Older consultations cannot be verified.");
      }
      setItems((current) => {
        const known = new Set(current.map((x) => x.bookingRef));
        return [
          ...current,
          ...page.items.filter((x) => !known.has(x.bookingRef)),
        ];
      });
      setNextCursor(page.next);
    } catch (e) {
      if (turn === listSeq.current) {
        setNotice(
          e instanceof Error
            ? e.message
            : "Older consultations are unavailable.",
        );
      }
    } finally {
      if (turn === listSeq.current) setMoreBusy(false);
    }
  }

  async function cancel(a: Booking) {
    if (busy || uncertain) return;
    const reason = window.confirm(
      "Cancel this appointment? Your time will be released. Check any collection or refund separately with the healthcare center.",
    );
    if (!reason) return;
    setBusy(true);
    setNotice("");
    const key = a.bookingRef + ":" + a.version + ":cancel";
    if (!keys.current.has(key)) keys.current.set(key, crypto.randomUUID());
    try {
      const r = await fetch(
        "/api/consultations/me/" +
          encodeURIComponent(a.bookingRef) +
          "/cancel",
        {
          method: "POST",
          cache: "no-store",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            requestKey: keys.current.get(key),
            expectedVersion: a.version,
            reason: "PATIENT_REQUEST",
          }),
        },
      );
      const data: unknown = await r.json().catch(() => null);
      if (!r.ok) {
        throw Error(
          data &&
            typeof data === "object" &&
            "message" in data &&
            typeof data.message === "string"
            ? data.message
            : "The cancellation result is uncertain.",
        );
      }
      keys.current.delete(key);
      await refresh();
      setNotice(
        "Your appointment is cancelled. Check the updated center payment status.",
      );
    } catch (e) {
      setUncertain(true);
      setNotice(
        (e instanceof Error
          ? e.message
          : "Cancellation status is uncertain.") +
          " Refresh your appointments to confirm the original result.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function copyBookingId(bookingId: string) {
    try {
      await navigator.clipboard.writeText(bookingId);
      setCopiedId(bookingId);
      window.setTimeout(() => {
        setCopiedId((current) => (current === bookingId ? null : current));
      }, 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  }

  return (
    <section aria-label="My consultations" className={styles.card}>
      <div className={styles.cardHeader}>
        <div className={styles.headerLeft}>
          <CalendarCheck size={17} aria-hidden="true" />
          <h2 className={styles.headerTitle}>My Consultations</h2>
          {!loading && (
            <span className={styles.countPill}>
              {items.length} {items.length === 1 ? "Appointment" : "Appointments"}
            </span>
          )}
        </div>

        <div className={styles.headerToolbar}>
          <div className={styles.filterWrap}>
            <HealthSelect
              size="sm"
              value={statusFilter}
              disabled={busy || uncertain || loading || moreBusy}
              ariaLabel="Filter my appointment status"
              onChange={(next) => {
                listSeq.current++;
                setLoading(true);
                setStatusFilter(next);
              }}
              options={[
                { value: "", label: "All appointments" },
                { value: "CONFIRMED", label: "Confirmed" },
                { value: "ARRIVED", label: "Checked in" },
                { value: "WAITING", label: "Waiting" },
                { value: "IN_CONSULTATION", label: "In consultation" },
                { value: "COMPLETED", label: "Completed" },
                { value: "NO_SHOW", label: "Not attended" },
                { value: "CANCELLED", label: "Cancelled" },
              ]}
            />
          </div>

          <button
            className={styles.refreshBtn}
            disabled={busy || loading || moreBusy}
            type="button"
            onClick={() => {
              setNotice("");
              void refresh().catch((e) =>
                setNotice(
                  e instanceof Error
                    ? e.message
                    : "Current appointments unavailable.",
                ),
              );
            }}
          >
            <RefreshCw size={13} aria-hidden="true" />
            <span>Refresh my appointments</span>
          </button>
        </div>
      </div>

      <div className={styles.advisoryStrip}>
        <Info size={14} className={styles.advisoryIcon} aria-hidden="true" />
        <span>
          Only consultations linked to this patient account are shown. A booking
          is not a receipt.
        </span>
      </div>

      <div className={styles.body}>
        {!!notice && (
          <p role="alert" aria-live="polite" className={styles.notice}>
            {notice}
          </p>
        )}

        {loading && (
          <p className={styles.stateMessage}>
            Checking your current appointment history…
          </p>
        )}

        {!loading && !notice && items.length === 0 && (
          <p className={styles.stateMessage}>
            No appointments match the selected status.
          </p>
        )}

        {!loading && items.length > 0 && (
          <div className={styles.grid}>
            {items.map((a) => {
              const paid = isPaidStatus(a.collectionStatus);
              const payAtCenter = a.paymentMode === "PAY_AT_CENTER";
              return (
                <article key={a.bookingRef} className={styles.itemCard}>
                  <div className={styles.topRow}>
                    <div className={styles.doctorBlock}>
                      <div className={styles.avatar} aria-hidden="true">
                        {doctorInitials(a.doctorName)}
                      </div>
                      <div className={styles.doctorMeta}>
                        <h3 className={styles.doctorName}>{a.doctorName}</h3>
                        <div className={styles.centerRow}>
                          <MapPin
                            size={13}
                            className={styles.centerIcon}
                            aria-hidden="true"
                          />
                          <span>{a.centerName}</span>
                        </div>
                      </div>
                    </div>

                    <span
                      className={`${styles.statusBadge} ${statusClass(
                        a.bookingStatus,
                      )}`}
                    >
                      {a.bookingStatus.replaceAll("_", " ")}
                    </span>
                  </div>

                  <div className={styles.infoStrip}>
                    <div className={styles.infoCell}>
                      <span className={styles.infoLabel}>Booking ID</span>
                      <div className={styles.bookingIdRow}>
                        <span
                          className={styles.bookingIdText}
                          title={a.bookingId}
                        >
                          {a.bookingId}
                        </span>
                        <button
                          type="button"
                          className={styles.copyBtn}
                          aria-label={`Copy booking ID ${a.bookingId}`}
                          title={
                            copiedId === a.bookingId
                              ? "Copied"
                              : "Copy Booking ID"
                          }
                          onClick={() => void copyBookingId(a.bookingId)}
                        >
                          {copiedId === a.bookingId ? (
                            <Check size={12} aria-hidden="true" />
                          ) : (
                            <Copy size={12} aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    </div>

                    <div className={styles.infoCell}>
                      <span className={styles.infoLabel}>Date &amp; Time</span>
                      <div className={styles.dateValue}>
                        <CalendarClock
                          size={13}
                          className={styles.dateIcon}
                          aria-hidden="true"
                        />
                        <span>
                          {new Date(a.startAt).toLocaleString("en-IN", {
                            timeZone: a.timeZone,
                            dateStyle: "medium",
                            timeStyle: "short",
                          })}
                        </span>
                      </div>
                    </div>

                    <div className={styles.infoCell}>
                      <span className={styles.infoLabel}>Fee &amp; Payment</span>
                      <div className={styles.feeRow}>
                        <span className={styles.feeAmount}>
                          {money(a.consultationFeeMinor)}
                        </span>
                        <span
                          className={
                            paid ? styles.payPaidPill : styles.payDuePill
                          }
                        >
                          {a.collectionStatus.replaceAll("_", " ")}
                        </span>
                      </div>
                      <span className={styles.payModeSub}>
                        {a.paymentMode.replaceAll("_", " ")}
                      </span>
                    </div>
                  </div>

                  <p className={styles.paymentNote}>
                    <Info size={12} aria-hidden="true" />
                    <span>
                      {payAtCenter
                        ? "Payment is collected at the healthcare center, not by CareGanga."
                        : `Payment mode: ${a.paymentMode.replaceAll("_", " ")} (${a.collectionStatus.replaceAll("_", " ")}).`}
                    </span>
                  </p>

                  <div className={styles.actionsRow}>
                    {onSelectBooking ? (
                      <button
                        type="button"
                        className={styles.btnPrimary}
                        onClick={() => onSelectBooking(a.bookingRef)}
                      >
                        <FileText size={13} aria-hidden="true" />
                        <span>View Slip / Details</span>
                      </button>
                    ) : (
                      <Link
                        className={styles.btnPrimary}
                        href={
                          "/patients/me/appointments/" +
                          encodeURIComponent(a.bookingRef)
                        }
                      >
                        <FileText size={13} aria-hidden="true" />
                        <span>View Slip / Details</span>
                      </Link>
                    )}

                    {a.canPatientChange === true && (
                      <>
                        <Link
                          className={styles.btnSoftGreen}
                          href={
                            "/health-network/doctors/" +
                            encodeURIComponent(a.doctorRef) +
                            "/schedule?reschedule=" +
                            encodeURIComponent(a.bookingRef) +
                            "&version=" +
                            a.version
                          }
                        >
                          Reschedule — keep doctor
                        </Link>
                        <Link
                          className={styles.btnOutline}
                          href={
                            "/health-network?tab=doctors&reschedule=" +
                            encodeURIComponent(a.bookingRef) +
                            "&version=" +
                            a.version
                          }
                        >
                          Change doctor or time
                        </Link>
                        <button
                          type="button"
                          className={styles.btnDanger}
                          disabled={busy || uncertain}
                          onClick={() => void cancel(a)}
                        >
                          Cancel appointment
                        </button>
                      </>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}

        {nextCursor && (
          <div className={styles.loadMoreWrap}>
            <button
              type="button"
              className={styles.loadMoreBtn}
              disabled={busy || moreBusy || loading || uncertain}
              onClick={() => void more()}
            >
              {moreBusy ? "Loading…" : "Load older consultations"}
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
