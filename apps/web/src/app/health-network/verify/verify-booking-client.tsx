"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  AlertCircle,
  CalendarClock,
  CheckCircle2,
  MapPin,
  ShieldCheck,
  User,
} from "lucide-react";

type VerifyBookingItem = {
  bookingRef: string;
  bookingId: string;
  doctorName: string;
  centerName: string;
  startAt: string;
  endAt: string;
  timeZone: string;
  consultationFeeMinor: string;
  bookingStatus: string;
  paymentMode: string;
  collectionStatus: string;
};

type VerifyPatientProfile = {
  virtualPatientId: string;
  firstName: string;
  lastName: string;
};

const formatINR = (minor: string | number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: Number(minor) % 100 === 0 ? 0 : 2,
  }).format(Number(minor) / 100);

export function VerifyBookingClient({ bookingId }: { bookingId: string }) {
  const [loading, setLoading] = useState(true);
  const [authRequired, setAuthRequired] = useState(false);
  const [error, setError] = useState("");
  const [booking, setBooking] = useState<VerifyBookingItem | null>(null);
  const [profile, setProfile] = useState<VerifyPatientProfile | null>(null);

  useEffect(() => {
    let active = true;
    const target = bookingId.trim().toUpperCase();
    if (!target) {
      setLoading(false);
      setError("No Booking ID was provided in the verification link.");
      return;
    }

    async function verifyLive() {
      setLoading(true);
      setError("");
      setAuthRequired(false);
      try {
        const [consultRes, patientRes] = await Promise.all([
          fetch("/api/consultations/me", {
            cache: "no-store",
            credentials: "same-origin",
          }),
          fetch("/api/patients/me", {
            cache: "no-store",
            credentials: "same-origin",
          }),
        ]);

        if (consultRes.status === 401 || patientRes.status === 401) {
          if (active) setAuthRequired(true);
          return;
        }

        const consultJson = (await consultRes.json().catch(() => null)) as {
          items?: VerifyBookingItem[];
          message?: string;
        } | null;
        if (!consultRes.ok || !Array.isArray(consultJson?.items)) {
          throw new Error(
            consultJson?.message || "Unable to verify booking right now.",
          );
        }

        const patientJson = (await patientRes.json().catch(() => null)) as {
          profile?: VerifyPatientProfile | null;
        } | null;

        const match = consultJson.items.find(
          (item) => item.bookingId.trim().toUpperCase() === target,
        );
        if (!match) {
          throw new Error(
            `Booking ID ${target} was not found under this signed-in patient account.`,
          );
        }

        if (active) {
          setBooking(match);
          setProfile(patientJson?.profile ?? null);
        }
      } catch (e) {
        if (active) {
          setError(
            e instanceof Error ? e.message : "Booking verification failed.",
          );
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void verifyLive();
    return () => {
      active = false;
    };
  }, [bookingId]);

  const returnTo = `/health-network/verify?bookingId=${encodeURIComponent(bookingId)}`;

  return (
    <main
      style={{
        maxWidth: 680,
        margin: "28px auto",
        padding: "0 16px 40px",
      }}
    >
      <div
        style={{
          background: "#ffffff",
          border: "1px solid #e5e7eb",
          borderRadius: 16,
          overflow: "hidden",
          boxShadow: "0 4px 16px rgba(15, 23, 42, 0.06)",
        }}
      >
        <div
          style={{
            background: "linear-gradient(90deg, #0b6e31 0%, #074721 100%)",
            color: "#ffffff",
            padding: "14px 18px",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 10,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldCheck size={19} aria-hidden="true" />
            <h1 style={{ margin: 0, fontSize: "1rem", fontWeight: 700 }}>
              CareGanga Booking Verification
            </h1>
          </div>
          {bookingId && (
            <span
              style={{
                fontFamily: "monospace",
                fontSize: "0.75rem",
                background: "rgba(255,255,255,0.16)",
                padding: "3px 9px",
                borderRadius: 999,
              }}
            >
              {bookingId}
            </span>
          )}
        </div>

        <div style={{ padding: 20 }}>
          {loading && (
            <p style={{ margin: 0, fontSize: "0.9rem", color: "#475569" }}>
              Verifying booking against live CareGanga records…
            </p>
          )}

          {!loading && authRequired && (
            <div style={{ display: "grid", gap: 12 }}>
              <div
                style={{
                  background: "#fdfbf2",
                  border: "1px solid #efe6c8",
                  borderRadius: 12,
                  padding: "12px 14px",
                  fontSize: "0.86rem",
                  color: "#374151",
                }}
              >
                For patient privacy, live appointment details are protected.
                Sign in with the CareGanga patient account linked to{" "}
                <strong>{bookingId}</strong> to view the verified status.
              </div>
              <Link
                href={`/patients/me?returnTo=${encodeURIComponent(returnTo)}`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "#0b6e31",
                  color: "#ffffff",
                  fontWeight: 700,
                  fontSize: "0.88rem",
                  padding: "10px 16px",
                  borderRadius: 10,
                  textDecoration: "none",
                }}
              >
                Sign In to Verify Booking
              </Link>
            </div>
          )}

          {!loading && error && (
            <div
              role="alert"
              style={{
                background: "#fef2f2",
                border: "1px solid #fecaca",
                color: "#991b1b",
                borderRadius: 12,
                padding: "12px 14px",
                display: "flex",
                alignItems: "flex-start",
                gap: 8,
                fontSize: "0.86rem",
              }}
            >
              <AlertCircle size={18} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>Verification Not Confirmed</strong>
                <p style={{ margin: "4px 0 0" }}>{error}</p>
              </div>
            </div>
          )}

          {!loading && booking && (
            <div style={{ display: "grid", gap: 14 }}>
              <div
                style={{
                  background: "#ecfdf5",
                  border: "1px solid #a7f3d0",
                  borderRadius: 12,
                  padding: "12px 14px",
                  display: "flex",
                  alignItems: "center",
                  gap: 10,
                  color: "#0b6e31",
                }}
              >
                <CheckCircle2 size={20} style={{ flexShrink: 0 }} />
                <div>
                  <strong style={{ fontSize: "0.95rem" }}>
                    Booking Verified — {booking.bookingStatus.replaceAll("_", " ")}
                  </strong>
                  <div style={{ fontSize: "0.78rem", color: "#065f46" }}>
                    Live status confirmed from CareGanga Healthcare Network
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gap: 10,
                  background: "#f8fafc",
                  border: "1px solid #e2e8f0",
                  borderRadius: 12,
                  padding: 14,
                  fontSize: "0.85rem",
                }}
              >
                {profile && (
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <User size={15} color="#0b6e31" />
                    <span>
                      <strong>Patient:</strong> {profile.firstName}{" "}
                      {profile.lastName} ({profile.virtualPatientId})
                    </span>
                  </div>
                )}
                <div>
                  <strong>Doctor:</strong> {booking.doctorName}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <MapPin size={15} color="#0b6e31" />
                  <span>
                    <strong>Center:</strong> {booking.centerName}
                  </span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <CalendarClock size={15} color="#0b6e31" />
                  <span>
                    <strong>Appointment:</strong>{" "}
                    {new Date(booking.startAt).toLocaleString("en-IN", {
                      timeZone: booking.timeZone,
                      dateStyle: "medium",
                      timeStyle: "short",
                    })}
                  </span>
                </div>
                <div>
                  <strong>Payment:</strong>{" "}
                  {formatINR(booking.consultationFeeMinor)} ·{" "}
                  {booking.collectionStatus.replaceAll("_", " ")} (
                  {booking.paymentMode.replaceAll("_", " ")})
                </div>
              </div>

              <Link
                href="/patients/me"
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  justifyContent: "center",
                  background: "#0b6e31",
                  color: "#ffffff",
                  fontWeight: 700,
                  fontSize: "0.85rem",
                  padding: "9px 16px",
                  borderRadius: 10,
                  textDecoration: "none",
                }}
              >
                Open Patient Dashboard
              </Link>
            </div>
          )}
        </div>
      </div>
    </main>
  );
}
