import { HealthcarePublicChrome } from "../../../../shared/healthcare-public-chrome";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  directory,
  publicAreas,
  publicDoctor,
  type PublicDoctor,
} from "../../../../features/health-network/public-directory-source";
import { currentConsultationBenefits } from "../../../../features/healthcare-assistance/public-consultation-benefits";
import { publicLabOffers } from "../../../../features/diagnostics/public-lab-offers";
import { DoctorProfileClient } from "./doctor-profile-client";
import styles from "./doctor-profile.module.css";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ doctorRef: string }> };

const formatINR = (minor: number) =>
  new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100);

const CATEGORY_OPTIONS = [
  { value: "POLYCLINIC", label: "Poly Clinic" },
  { value: "DIAGNOSTIC_CENTER", label: "Diagnostic Centre" },
  { value: "DENTAL_CLINIC", label: "Dental Clinic" },
  { value: "MEDICAL_LABORATORY", label: "Medical Laboratories" },
  { value: "HOSPITAL", label: "Hospital" },
  { value: "NURSING_HOME", label: "Nursing Home" },
  { value: "PHARMACY", label: "Retail Pharmacy" },
  { value: "ORTHOPEDIC_CLINIC", label: "Orthopedic Centre" },
  { value: "HOMEOPATHY_CLINIC", label: "Homoeopathy Centre" },
  { value: "AYURVEDIC_CLINIC", label: "Ayurvedic Centre" },
];

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { doctorRef } = await params;
  const doctor = await publicDoctor(doctorRef);
  if (!doctor) {
    return {
      title: "Verified doctor unavailable | CareGanga",
      robots: { index: false, follow: false },
    };
  }
  return {
    title: doctor.doctorName + " | CareGanga Healthcare Network",
    description:
      "Verified doctor profile and current eligible centers. Contact the center to confirm services.",
    alternates: { canonical: "/health-network/doctors/" + encodeURIComponent(doctorRef) },
    robots: { index: true, follow: true },
  };
}

export default async function VerifiedDoctor({ params }: Props) {
  const { doctorRef } = await params;

  const [doctor, doctorsRes, areas, benefits, labOffers] = await Promise.all([
    publicDoctor(doctorRef),
    directory<PublicDoctor>("doctors", new URLSearchParams()),
    publicAreas(),
    currentConsultationBenefits({ doctorRef }),
    publicLabOffers(new URLSearchParams()),
  ]);

  if (!doctor) notFound();

  const bookable = doctor.centers.some((c) => c.fee !== null);

  // Deduplicate doctors list for left sidebar
  const seenDocs = new Set<string>();
  const doctorsList = (doctorsRes.state === "READY" ? doctorsRes.items : [])
    .filter((d) => {
      const k = d.doctorRef.toLowerCase();
      if (seenDocs.has(k)) return false;
      seenDocs.add(k);
      return true;
    })
    .map((d) => ({
      doctorRef: d.doctorRef,
      doctorName: d.doctorName,
      specialties: d.specialties,
      qualifications: d.qualifications,
      centerName: d.centerName,
    }));

  // Ensure current doctor is always in the sidebar list
  if (!seenDocs.has(doctorRef.toLowerCase())) {
    doctorsList.unshift({
      doctorRef,
      doctorName: doctor.doctorName,
      specialties: doctor.specialties,
      qualifications: doctor.qualifications,
      centerName: doctor.centers[0]?.centerName ?? "",
    });
  }

  const districts = areas
    .filter((a) => a.level === "DISTRICT")
    .map((a) => ({ value: a.value, label: a.label }));

  // Live Fee & Contribution calculation from first center with fee + CG-17 benefits
  const primaryFeeCenter = doctor.centers.find((c) => c.fee !== null);
  const approvedFeeMinor = primaryFeeCenter?.fee?.amountMinor ?? null;

  const matchingBenefit =
    benefits.state === "READY"
      ? benefits.items.find(
          (b) =>
            !primaryFeeCenter ||
            b.centerSlug === primaryFeeCenter.centerSlug
        ) ?? benefits.items[0] ?? null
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
        const rawAmt = Math.round((approvedFeeMinor * matchingBenefit.percentBasisPoints) / 10000);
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

  const doctorBenefitSummary =
    benefits.state === "READY" && benefits.items.length > 0
      ? contributionText
      : "Policy Controlled";

  const labBenefitSummary = (() => {
    if (labOffers.state !== "READY" || labOffers.items.length === 0) {
      return "Approved Lab Rates";
    }
    const discounts = labOffers.items
      .map((o) => {
        const base = Number(o.basePriceMinor);
        const pat = Number(o.patientPriceMinor);
        if (!Number.isFinite(base) || base <= 0 || !Number.isFinite(pat) || pat >= base) return 0;
        return Math.round(((base - pat) / base) * 100);
      })
      .filter((d) => d > 0);
    return discounts.length > 0 ? `Upto ${Math.max(...discounts)}% Discount` : "Approved Lab Rates";
  })();

  return (
    <HealthcarePublicChrome>
      <main className={"cg-public-shell " + styles.profileShell}>
        <DoctorProfileClient
          doctorRef={doctorRef}
          doctorName={doctor.doctorName}
          specialties={doctor.specialties}
          qualifications={doctor.qualifications}
          experienceYears={doctor.experienceYears}
          bio={doctor.bio}
          notice={doctor.notice}
          centers={doctor.centers.map((c) => ({
            centerSlug: c.centerSlug,
            centerName: c.centerName,
            address: c.address,
            pinCode: c.pinCode,
            feeMinor: c.fee?.amountMinor ?? null,
          }))}
          bookable={bookable}
          doctorsList={doctorsList}
          districts={districts}
          categoryOptions={CATEGORY_OPTIONS}
          approvedFeeMinor={approvedFeeMinor}
          contributionMinor={contributionMinor}
          contributionText={contributionText}
          payableMinor={payableMinor}
          benefitDisclaimer={benefits.disclaimer}
          doctorBenefitSummary={doctorBenefitSummary}
          labBenefitSummary={labBenefitSummary}
        />
      </main>
    </HealthcarePublicChrome>
  );
}
