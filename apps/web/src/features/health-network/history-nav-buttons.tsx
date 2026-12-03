"use client";

import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight } from "lucide-react";
import styles from "./history-nav-buttons.module.css";

export function HistoryNavButtons({
  fallbackBackHref = "/health-network",
  onBack,
  onForward,
  forwardDisabled = false,
}: {
  fallbackBackHref?: string;
  onBack?: () => void;
  onForward?: () => void;
  forwardDisabled?: boolean;
}) {
  const router = useRouter();

  function handleBack() {
    if (onBack) {
      onBack();
      return;
    }
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push(fallbackBackHref);
    }
  }

  function handleForward() {
    if (onForward) {
      onForward();
      return;
    }
    router.forward();
  }

  return (
    <span className={styles.navGroup} aria-label="Page history navigation">
      <button
        type="button"
        className={styles.navBtn}
        onClick={handleBack}
        title="Go Back"
        aria-label="Go Back"
      >
        <ArrowLeft size={14} aria-hidden="true" />
      </button>
      <button
        type="button"
        className={styles.navBtn}
        onClick={handleForward}
        disabled={forwardDisabled}
        title="Go Forward"
        aria-label="Go Forward"
      >
        <ArrowRight size={14} aria-hidden="true" />
      </button>
    </span>
  );
}
