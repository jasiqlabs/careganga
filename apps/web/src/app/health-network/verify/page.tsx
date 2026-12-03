import type { Metadata } from "next";
import { VerifyBookingClient } from "./verify-booking-client";

export const metadata: Metadata = {
  title: "Verify Booking · CareGanga Healthcare Network",
  description: "Verify CareGanga Healthcare Network appointment booking status.",
};

export default async function VerifyBookingPage({
  searchParams,
}: {
  searchParams: Promise<{ bookingId?: string }>;
}) {
  const params = await searchParams;
  const bookingId = typeof params.bookingId === "string" ? params.bookingId : "";
  return <VerifyBookingClient bookingId={bookingId} />;
}
