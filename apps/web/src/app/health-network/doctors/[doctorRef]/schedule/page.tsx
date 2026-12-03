import { HealthcarePublicChrome } from "../../../../../shared/healthcare-public-chrome";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  directory,
  publicDoctor,
  type PublicDoctor,
} from "../../../../../features/health-network/public-directory-source";
import { currentConsultationBenefits } from "../../../../../features/healthcare-assistance/public-consultation-benefits";
import { PatientBookingAction } from "../../../../../features/appointments/patient-booking-action";
import { PatientRescheduleAction } from "../../../../../features/appointments/patient-reschedule-action";
import { DoctorScheduleClient } from "./doctor-schedule-client";
import styles from "./doctor-schedule.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Book Appointment | CareGanga",
  description:
    "Preview verified doctor's published working schedule and book an in-person consultation.",
  robots: { index: false, follow: false },
};

type Props = {
  params: Promise<{ doctorRef: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

type Option = {
  centerRef: string;
  centerName: string;
  centerSlug: string;
  address: string;
  pinCode: string;
  timeZone: string;
  hasWorkingSchedule: boolean;
  consultationFeeMinor: string | null;
};
type Options = { day: string; doctorName: string; centers: Option[]; message: string };
type Slot = {
  startAt: string;
  endAt: string;
  startLocal: string;
  endLocal: string;
  bookable: boolean;
};
type Daily = {
  status: string;
  day: string;
  doctorName: string;
  centerName: string;
  centerRef: string;
  timeZone: string;
  centerSlug: string;
  slots: Slot[];
  message: string;
  consultationFeeMinor: string | null;
  consultationFeeVersion: number | null;
};
type Choices = {
  day: string;
  time: string;
  centerChoices: {
    centerRef: string;
    centerName: string;
    centerSlug: string;
    address: string;
    pinCode: string;
    consultationFeeMinor: string | null;
    consultationFeeVersion: number | null;
    timeZone: string;
    startAt: string;
    endAt: string;
    bookable: boolean;
  }[];
  message: string;
};

const ID = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;

async function source<T>(path: string): Promise<T | null> {
  const backend = process.env.BACKEND_URL;
  if (!backend) return null;
  try {
    const res = await fetch(new URL("/api/v1/appointments/public/" + path, backend), {
      cache: "no-store",
      signal: AbortSignal.timeout(9000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

const validMinor = (v: unknown) =>
  typeof v === "string" && /^[0-9]+$/.test(v) && Number.isSafeInteger(Number(v));
const validFee = (minor: unknown, version: unknown) =>
  validMinor(minor) && typeof version === "number" && Number.isSafeInteger(version) && version > 0;
const validZone = (zone: unknown) => {
  if (typeof zone !== "string" || !zone) return false;
  try {
    new Intl.DateTimeFormat("en-IN", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
};
const validWindow = (slot: unknown) => {
  if (!slot || typeof slot !== "object" || Array.isArray(slot)) return false;
  const v = slot as Record<string, unknown>;
  return (
    typeof v.startAt === "string" &&
    typeof v.endAt === "string" &&
    Number.isFinite(Date.parse(v.startAt)) &&
    Number.isFinite(Date.parse(v.endAt)) &&
    Date.parse(v.endAt) > Date.parse(v.startAt) &&
    typeof v.bookable === "boolean"
  );
};

function localStamp(value: string, zone: string) {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: zone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(value));
  const part = (type: string) => parts.find((p) => p.type === type)?.value ?? "";
  return {
    day: `${part("year")}-${part("month")}-${part("day")}`,
    time: `${part("hour")}:${part("minute")}`,
  };
}

function matchesLocalStart(
  slot: Slot | Choices["centerChoices"][number],
  zone: string,
  day: string,
  time: string
) {
  const local = localStamp(slot.startAt, zone);
  return (
    local.day === day &&
    local.time === time &&
    (!slot.bookable || Date.parse(slot.startAt) > Date.now())
  );
}

const validCenterFields = (value: unknown) => {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.centerRef === "string" &&
    ID.test(v.centerRef) &&
    typeof v.centerSlug === "string" &&
    /^[a-z0-9][a-z0-9-]{2,79}$/.test(v.centerSlug) &&
    ["centerName", "address", "pinCode"].every((k) => typeof v[k] === "string") &&
    validZone(v.timeZone) &&
    (v.consultationFeeMinor === null || validMinor(v.consultationFeeMinor))
  );
};

const formatINR = (minor: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100);

export default async function DoctorSchedulePreview({ params, searchParams }: Props) {
  const { doctorRef } = await params;
  const query = await searchParams;

  const todayStr = new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Kolkata",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());

  const date =
    typeof query.date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(query.date)
      ? query.date
      : todayStr;

  const [doctor, benefits, rawOptions, doctorsDir] = await Promise.all([
    publicDoctor(doctorRef),
    currentConsultationBenefits({ doctorRef }),
    source<Options>(
      "doctor/" + encodeURIComponent(doctorRef) + "/center-options?date=" + encodeURIComponent(date)
    ),
    directory<PublicDoctor>("doctors", new URLSearchParams()),
  ]);

  if (!doctor) notFound();

  const requestedCenterRef =
    typeof query.centerRef === "string" && ID.test(query.centerRef) ? query.centerRef : "";
  const preferredCenter =
    typeof query.center === "string"
      ? doctor.centers.find((c) => c.centerSlug === query.center)
      : undefined;
  const time =
    typeof query.time === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(query.time)
      ? query.time
      : "";
  const mode = query.mode === "time" ? "time" : "center";
  const rescheduleRef =
    typeof query.reschedule === "string" && ID.test(query.reschedule) ? query.reschedule : "";
  const version = typeof query.version === "string" ? Number(query.version) : 0;
  const validReschedule = !!rescheduleRef && Number.isSafeInteger(version) && version > 0;

  const options =
    rawOptions?.day === date &&
    rawOptions.doctorName === doctor.doctorName &&
    Array.isArray(rawOptions.centers) &&
    rawOptions.centers.length <= 40 &&
    rawOptions.centers.every(
      (c) =>
        validCenterFields(c) &&
        typeof c.hasWorkingSchedule === "boolean" &&
        doctor.centers.some((d) => d.centerSlug === c.centerSlug)
    )
      ? rawOptions
      : null;

  const centerRef =
    requestedCenterRef ||
    (preferredCenter
      ? options?.centers.find((c) => c.centerSlug === preferredCenter.centerSlug)?.centerRef ?? ""
      : options?.centers[0]?.centerRef ?? "");

  const selectedCenter = options?.centers.find((x) => x.centerRef === centerRef);
  const validCenter = !!selectedCenter;

  const rawSelected =
    mode === "center" && date && validCenter
      ? await source<Daily>(
          "center-first?doctorRef=" +
            encodeURIComponent(doctorRef) +
            "&centerRef=" +
            encodeURIComponent(centerRef) +
            "&date=" +
            encodeURIComponent(date)
        )
      : null;

  const selected =
    rawSelected?.day === date &&
    rawSelected.centerRef === centerRef &&
    !!selectedCenter &&
    rawSelected.centerName === selectedCenter.centerName &&
    rawSelected.doctorName === doctor.doctorName &&
    rawSelected.timeZone === selectedCenter.timeZone &&
    validZone(rawSelected.timeZone) &&
    Array.isArray(rawSelected.slots) &&
    rawSelected.slots.length <= 144 &&
    (rawSelected.centerSlug === selectedCenter.centerSlug ||
      (rawSelected.slots.length === 0 && rawSelected.centerSlug === undefined)) &&
    rawSelected.slots.every(
      (s) =>
        validWindow(s) &&
        /^([01]\d|2[0-3]):[0-5]\d$/.test(s.startLocal) &&
        /^(?:[01]\d|2[0-3]):[0-5]\d$|^24:00$/.test(s.endLocal) &&
        matchesLocalStart(s, rawSelected.timeZone, date, s.startLocal)
    )
      ? rawSelected
      : null;

  const allCenterDailyResults = options
    ? await Promise.all(
        options.centers.map(async (c) => {
          const d = await source<Daily>(
            "center-first?doctorRef=" +
              encodeURIComponent(doctorRef) +
              "&centerRef=" +
              encodeURIComponent(c.centerRef) +
              "&date=" +
              encodeURIComponent(date)
          );
          if (!d || d.day !== date || !Array.isArray(d.slots)) return [];
          return d.slots.map((s) => ({
            centerRef: c.centerRef,
            centerSlug: c.centerSlug,
            centerName: c.centerName,
            centerAddress: `${c.address}, ${c.pinCode}`,
            timeZone: d.timeZone || c.timeZone || "Asia/Kolkata",
            startAt: s.startAt,
            endAt: s.endAt,
            startLocal: s.startLocal,
            endLocal: s.endLocal,
            bookable: s.bookable,
            consultationFeeMinor: d.consultationFeeMinor ?? c.consultationFeeMinor,
            consultationFeeVersion: d.consultationFeeVersion ?? null,
          }));
        })
      )
    : [];

  const autoAssignedSlots = allCenterDailyResults
    .flat()
    .sort((a, b) => a.startAt.localeCompare(b.startAt));

  const seenDocs = new Set<string>();
  const doctorsList: Array<{
    doctorRef: string;
    doctorName: string;
    specialties: string[];
    qualifications: string[];
    experienceYears: number;
    centerName: string;
  }> = [];
  if (doctorsDir.state === "READY") {
    for (const item of doctorsDir.items as PublicDoctor[]) {
      if (seenDocs.has(item.doctorRef)) continue;
      seenDocs.add(item.doctorRef);
      doctorsList.push({
        doctorRef: item.doctorRef,
        doctorName: item.doctorName,
        specialties: item.specialties,
        qualifications: item.qualifications,
        experienceYears: item.experienceYears,
        centerName: item.centerName,
      });
    }
  }
  if (!seenDocs.has(doctorRef)) {
    doctorsList.unshift({
      doctorRef,
      doctorName: doctor.doctorName,
      specialties: doctor.specialties,
      qualifications: doctor.qualifications,
      experienceYears: doctor.experienceYears,
      centerName: options?.centers[0]?.centerName ?? "",
    });
  }

  const rawAlternatives =
    mode === "time" && date && time
      ? await source<Choices>(
          "slot-first?doctorRef=" +
            encodeURIComponent(doctorRef) +
            "&date=" +
            encodeURIComponent(date) +
            "&time=" +
            encodeURIComponent(time)
        )
      : null;

  const alternatives =
    rawAlternatives?.day === date &&
    rawAlternatives.time === time &&
    Array.isArray(rawAlternatives.centerChoices) &&
    rawAlternatives.centerChoices.length <= 40 &&
    !!options &&
    rawAlternatives.centerChoices.every(
      (c) =>
        validCenterFields(c) &&
        validWindow(c) &&
        options.centers.some(
          (o) =>
            o.centerRef === c.centerRef &&
            o.centerSlug === c.centerSlug &&
            o.centerName === c.centerName &&
            o.timeZone === c.timeZone
        ) &&
        matchesLocalStart(c, c.timeZone, date, time)
    )
      ? rawAlternatives
      : null;

  const chosenStart = typeof query.slot === "string" ? query.slot : "";
  const chosenCenter = typeof query.choice === "string" ? query.choice : "";

  const choose = (slot: string, choice: string) => {
    const p = new URLSearchParams({ date, mode });
    if (centerRef) p.set("centerRef", centerRef);
    if (time) p.set("time", time);
    if (preferredCenter) p.set("center", preferredCenter.centerSlug);
    if (slot) p.set("slot", slot);
    if (choice) p.set("choice", choice);
    if (validReschedule) {
      p.set("reschedule", rescheduleRef);
      p.set("version", String(version));
    }
    return "?" + p.toString() + "#booking-summary";
  };

  const activeSlot = selected?.slots.find(
    (s) => s.bookable === true && s.startAt === chosenStart
  );
  const activeChoice = alternatives?.centerChoices.find(
    (c) => c.bookable === true && c.centerRef === chosenCenter && c.startAt === chosenStart
  );

  const active =
    activeSlot &&
    selected &&
    typeof selected.consultationFeeMinor === "string" &&
    typeof selected.consultationFeeVersion === "number" &&
    validFee(selected.consultationFeeMinor, selected.consultationFeeVersion)
      ? {
          doctorRef,
          centerRef,
          doctorName: selected.doctorName,
          centerName: selected.centerName,
          startAt: activeSlot.startAt,
          endAt: activeSlot.endAt,
          timeZone: selected.timeZone,
          feeMinor: selected.consultationFeeMinor,
          feeVersion: selected.consultationFeeVersion,
        }
      : activeChoice &&
          typeof activeChoice.consultationFeeMinor === "string" &&
          typeof activeChoice.consultationFeeVersion === "number" &&
          validFee(activeChoice.consultationFeeMinor, activeChoice.consultationFeeVersion)
        ? {
            doctorRef,
            centerRef: activeChoice.centerRef,
            doctorName: doctor.doctorName,
            centerName: activeChoice.centerName,
            startAt: activeChoice.startAt,
            endAt: activeChoice.endAt,
            timeZone: activeChoice.timeZone,
            feeMinor: activeChoice.consultationFeeMinor,
            feeVersion: activeChoice.consultationFeeVersion,
          }
        : null;

  const returnPath =
    "/health-network/doctors/" +
    encodeURIComponent(doctorRef) +
    "/schedule" +
    choose(active?.startAt ?? "", activeChoice?.centerRef ?? "");
  const patientHref = "/patients/me?returnTo=" + encodeURIComponent(returnPath);

  // Live Fee & Contribution calculation for Summary Box
  const rawFeeStr =
    active?.feeMinor ??
    selected?.consultationFeeMinor ??
    selectedCenter?.consultationFeeMinor ??
    null;
  const approvedFeeMinor = validMinor(rawFeeStr) ? Number(rawFeeStr) : null;

  const activeCenterSlug =
    selectedCenter?.centerSlug ??
    activeChoice?.centerSlug ??
    preferredCenter?.centerSlug ??
    "";

  const matchingBenefit =
    benefits.state === "READY"
      ? benefits.items.find((b) => !activeCenterSlug || b.centerSlug === activeCenterSlug) ??
        benefits.items[0] ??
        null
      : null;

  let contributionMinor = 0;
  let contributionText = "Center-controlled";
  if (matchingBenefit) {
    const maxCap = Number(matchingBenefit.maximumSupportMinor);
    if (
      matchingBenefit.mode === "PERCENT" &&
      matchingBenefit.percentBasisPoints !== null
    ) {
      const pct = Math.round(matchingBenefit.percentBasisPoints / 100);
      if (approvedFeeMinor !== null) {
        const rawAmt = Math.round(
          (approvedFeeMinor * matchingBenefit.percentBasisPoints) / 10000
        );
        contributionMinor = Number.isFinite(maxCap) ? Math.min(rawAmt, maxCap) : rawAmt;
        contributionText = `${pct}% (${formatINR(contributionMinor)})`;
      } else {
        contributionText = `${pct}%`;
      }
    } else if (
      matchingBenefit.mode === "FIXED" &&
      matchingBenefit.fixedSupportMinor !== null
    ) {
      const fixedAmt = Number(matchingBenefit.fixedSupportMinor);
      if (Number.isFinite(fixedAmt) && fixedAmt > 0) {
        contributionMinor =
          approvedFeeMinor !== null ? Math.min(fixedAmt, approvedFeeMinor) : fixedAmt;
        contributionText = `Upto ${formatINR(fixedAmt)}`;
      }
    }
  }

  const payableMinor =
    approvedFeeMinor !== null ? Math.max(0, approvedFeeMinor - contributionMinor) : null;

  const selectedSlotLabel = activeSlot
    ? `${activeSlot.startLocal} – ${activeSlot.endLocal}`
    : activeChoice
      ? time
      : "";

  return (
    <HealthcarePublicChrome>
      <main className={"cg-public-shell " + styles.scheduleShell}>
        <DoctorScheduleClient
          doctorRef={doctorRef}
          doctorName={doctor.doctorName}
          specialties={doctor.specialties}
          qualifications={doctor.qualifications}
          experienceYears={doctor.experienceYears}
          bio={doctor.bio}
          todayStr={todayStr}
          selectedDate={date}
          mode={mode}
          selectedTime={time}
          centerRef={centerRef}
          selectedCenterName={
            active?.centerName ?? selectedCenter?.centerName ?? preferredCenter?.centerName ?? ""
          }
          selectedCenterAddress={
            selectedCenter
              ? `${selectedCenter.address}, ${selectedCenter.pinCode}`
              : preferredCenter
                ? `${preferredCenter.address}, ${preferredCenter.pinCode}`
                : ""
          }
          selectedSlotStartAt={active?.startAt ?? ""}
          selectedSlotLabel={selectedSlotLabel}
          centers={(options?.centers ?? []).map((c) => ({
            centerRef: c.centerRef,
            centerSlug: c.centerSlug,
            centerName: c.centerName,
            address: c.address,
            pinCode: c.pinCode,
            hasWorkingSchedule: c.hasWorkingSchedule,
            consultationFeeMinor: c.consultationFeeMinor,
          }))}
          slots={selected?.slots ?? []}
          timeZone={selected?.timeZone ?? selectedCenter?.timeZone ?? "Asia/Kolkata"}
          timeChoices={alternatives?.centerChoices ?? []}
          validReschedule={validReschedule}
          rescheduleRef={rescheduleRef}
          rescheduleVersion={version}
          approvedFeeMinor={approvedFeeMinor}
          contributionMinor={contributionMinor}
          contributionText={contributionText}
          payableMinor={payableMinor}
          patientHref={patientHref}
          hasActiveSelection={!!active}
          activeCenterRef={active?.centerRef ?? ""}
          activeEndAt={active?.endAt ?? ""}
          activeFeeMinor={active?.feeMinor ?? ""}
          activeFeeVersion={active?.feeVersion ?? 0}
          doctorsList={doctorsList}
          autoAssignedSlots={autoAssignedSlots}
          initialStep={query.step === "patient" ? "patient" : "slot"}
        >
          {active ? (
            validReschedule ? (
              <PatientRescheduleAction
                key={[rescheduleRef, active.centerRef, active.startAt, active.feeVersion].join("|")}
                bookingRef={rescheduleRef}
                expectedVersion={version}
                {...active}
              />
            ) : (
              <PatientBookingAction
                key={[active.centerRef, active.startAt, active.feeVersion].join("|")}
                {...active}
              />
            )
          ) : (
            <p className={styles.emptyNote}>
              Select an available time slot to review the fee and reserve your appointment.
            </p>
          )}
        </DoctorScheduleClient>
      </main>
    </HealthcarePublicChrome>
  );
}
