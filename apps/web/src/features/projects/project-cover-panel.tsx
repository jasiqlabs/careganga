"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Eye,
  FileText,
  Film,
  Image as ImageIcon,
  Info,
  Loader2,
  RefreshCw,
  ShieldCheck,
  UploadCloud,
} from "lucide-react";
import "./project-cover-panel.css";

export type CoverFileItem = {
  fileRef: string;
  fileVersion: number;
  mime: string;
  size: string;
  createdAt: string;
  classification?: string;
};

type Upload = {
  uploadRef: string;
  status: string;
  uploadUrl?: string;
  uploadHeaders?: Record<string, string>;
  cleanVerified?: boolean;
  fileRef?: string | null;
  fileVersion?: number | null;
};

type Command = {
  key: string;
  hash: string;
  mime: string;
  size: number;
  intent?: string;
};

type UploadStage =
  | "IDLE"
  | "SELECTED"
  | "HASHING"
  | "INITIATING"
  | "UPLOADING"
  | "CONFIRMING"
  | "VERIFIED"
  | "FAILED";

const COVER_MIMES = ["image/jpeg", "image/png", "image/webp"];

async function request<T>(
  base: string,
  path: string,
  body?: Record<string, unknown>
): Promise<T> {
  const r = await fetch(base + path, {
    cache: "no-store",
    ...(body
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {}),
  });
  const v = await r.json().catch(() => null);
  if (!r.ok || !v) {
    throw Error(v?.message ?? "Private cover service unavailable.");
  }
  return v as T;
}

function formatFileSize(bytesStr: string | number): string {
  const bytes = Number(bytesStr);
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatMimeLabel(mimeType: string): string {
  if (mimeType === "image/jpeg") return "JPEG Image";
  if (mimeType === "image/png") return "PNG Image";
  if (mimeType === "image/webp") return "WebP Image";
  if (mimeType === "application/pdf") return "PDF Document";
  if (mimeType === "video/mp4") return "MP4 Video";
  return mimeType;
}

export function ProjectCoverPanel({
  projectRef,
  version,
  canUpload,
  initialFile,
  onProjectCover,
  sourceKind = "project",
  mediaKind = "all",
  externalFiles,
  externalError,
  onRefreshExternal,
}: {
  projectRef: string;
  version: number;
  canUpload: boolean;
  initialFile?: File;
  onProjectCover?: (
    cover: { ref: string; version: number; fileRef: string } | null
  ) => void;
  sourceKind?: "project" | "activity" | "visit" | "beneficiary";
  mediaKind?: "all" | "media" | "documents";
  externalFiles?: CoverFileItem[] | null;
  externalError?: string;
  onRefreshExternal?: () => void;
}) {
  const isBeneficiary = sourceKind === "beneficiary";
  const isVisit = sourceKind === "visit";
  const needsConsent = isVisit || isBeneficiary;
  const isActivity = sourceKind === "activity";
  const isProjectDoc = sourceKind === "project" && mediaKind === "documents";

  const allowed = useMemo(
    () =>
      isBeneficiary
        ? [...COVER_MIMES, "application/pdf"]
        : isVisit
        ? mediaKind === "documents"
          ? ["application/pdf"]
          : mediaKind === "media"
          ? [...COVER_MIMES, "video/mp4"]
          : [...COVER_MIMES, "application/pdf", "video/mp4"]
        : isProjectDoc
        ? [...COVER_MIMES, "application/pdf", "video/mp4"]
        : COVER_MIMES,
    [isBeneficiary, isVisit, mediaKind, isProjectDoc]
  );

  const base = isBeneficiary
    ? "/api/beneficiary-evidence/"
    : isVisit
    ? "/api/visit-evidence/"
    : isActivity
    ? "/api/activity-evidence/"
    : "/api/project-covers/";

  const label = isBeneficiary
    ? "Beneficiary evidence"
    : isVisit
    ? mediaKind === "documents"
      ? "Visit documents"
      : mediaKind === "media"
      ? "Visit photos and videos"
      : "Visit evidence"
    : isActivity
    ? "Activity Evidence"
    : isProjectDoc
    ? "Project Documents & Media"
    : "Project Cover Image";

  const api = useCallback(
    <T,>(path: string, body?: Record<string, unknown>) =>
      request<T>(base, path, body),
    [base]
  );

  const hasExternalSource = externalFiles !== undefined;

  const [internalFiles, setInternalFiles] = useState<CoverFileItem[] | null>(
    null
  );
  const [internalError, setInternalError] = useState("");
  const [file, setFile] = useState<File | null>(initialFile ?? null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState("");
  const [stage, setStage] = useState<UploadStage>(
    initialFile ? "SELECTED" : "IDLE"
  );
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [actionError, setActionError] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [previewFailed, setPreviewFailed] = useState(false);
  const [epoch, setEpoch] = useState(0);
  const [intent, setIntent] = useState("");
  const [consent, setConsent] = useState(false);

  const command = useRef<Command | null>(null);
  const running = useRef(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!initialFile) return;
    setFile(initialFile);
    setStage("SELECTED");
    command.current = null;
    setIntent("");
  }, [initialFile]);

  useEffect(() => {
    if (!file || !file.type.startsWith("image/")) {
      setLocalPreviewUrl("");
      return;
    }
    const url = URL.createObjectURL(file);
    setLocalPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const filterList = useCallback(
    (rawFiles: CoverFileItem[]) =>
      rawFiles.filter(
        (f) =>
          (!needsConsent || allowed.includes(f.mime)) &&
          (!isProjectDoc || f.classification === "PROJECT_DOCUMENT") &&
          (sourceKind !== "project" ||
            isProjectDoc ||
            f.classification !== "PROJECT_DOCUMENT")
      ),
    [needsConsent, allowed, isProjectDoc, sourceKind]
  );

  useEffect(() => {
    if (hasExternalSource) return;
    let live = true;
    setInternalFiles(null);
    setSelected(null);
    setPreviewFailed(false);
    setInternalError("");
    void api<{
      files: CoverFileItem[];
      projectVersion?: number;
      activityVersion?: number;
      visitVersion?: number;
      beneficiaryVersion?: number;
    }>(
      (isBeneficiary
        ? "beneficiaries/"
        : isVisit
        ? "visits/"
        : isActivity
        ? "activities/"
        : "projects/") + projectRef
    )
      .then((v) => {
        if (!live) return;
        const serverVer = isBeneficiary
          ? v.beneficiaryVersion
          : isVisit
          ? v.visitVersion
          : isActivity
          ? v.activityVersion
          : v.projectVersion;
        if (serverVer !== version) {
          setInternalError("Record changed; close and refresh the details.");
          return;
        }
        const list = filterList(v.files);
        setInternalFiles(list);
        setSelected(list[0]?.fileRef ?? null);
      })
      .catch((e) => {
        if (live) setInternalError(e instanceof Error ? e.message : "Failed to load evidence.");
      });
    return () => {
      live = false;
    };
  }, [
    hasExternalSource,
    api,
    isBeneficiary,
    isVisit,
    isActivity,
    projectRef,
    version,
    epoch,
    filterList,
  ]);

  const files = useMemo(() => {
    if (hasExternalSource) {
      return externalFiles === null ? null : filterList(externalFiles);
    }
    return internalFiles;
  }, [hasExternalSource, externalFiles, internalFiles, filterList]);

  useEffect(() => {
    if (!files || !files.length) {
      setSelected(null);
      return;
    }
    if (!selected || !files.some((f) => f.fileRef === selected)) {
      setSelected(files[0].fileRef);
      setPreviewFailed(false);
    }
  }, [files, selected]);

  useEffect(() => {
    if (!onProjectCover || sourceKind !== "project" || isProjectDoc) return;
    const latest = files?.find((f) => COVER_MIMES.includes(f.mime));
    onProjectCover(
      latest ? { ref: projectRef, version, fileRef: latest.fileRef } : null
    );
  }, [files, projectRef, version, sourceKind, isProjectDoc, onProjectCover]);

  const refreshAll = () => {
    setActionError("");
    if (hasExternalSource) {
      onRefreshExternal?.();
    } else {
      setEpoch((x) => x + 1);
    }
  };

  const accept = (v: Upload) => {
    if (!v.cleanVerified || !v.fileRef || !v.fileVersion) {
      throw Error("The original scanner has not verified this image.");
    }
    setStage("VERIFIED");
    setMessage(
      `${label} scanner-verified for this record revision (v${version}). It remains private.`
    );
    command.current = null;
    setIntent("");
    setFile(null);
    setConsent(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (hasExternalSource) {
      onRefreshExternal?.();
    } else {
      setEpoch((x) => x + 1);
    }
  };

  const verify = async () => {
    if (!command.current?.intent || running.current) return;
    running.current = true;
    setBusy(true);
    setStage("CONFIRMING");
    setActionError("");
    try {
      accept(await api<Upload>(`intents/${command.current.intent}/confirm`, {}));
    } catch (e) {
      setStage("FAILED");
      setActionError(
        e instanceof Error ? e.message : "Verification unavailable."
      );
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const upload = async () => {
    if (!canUpload || !file || running.current || (needsConsent && !consent)) {
      return;
    }
    running.current = true;
    setBusy(true);
    setActionError("");
    setMessage("");
    try {
      if (!allowed.includes(file.type) || file.size < 1 || file.size > 10485760) {
        throw Error("Choose an allowed file up to 10 MB.");
      }
      setStage("HASHING");
      const bytes = await file.arrayBuffer();
      const hash = Array.from(
        new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
        (x) => x.toString(16).padStart(2, "0")
      ).join("");

      const prior = command.current;
      const cmd: Command =
        prior?.hash === hash && prior.mime === file.type && prior.size === file.size
          ? prior
          : {
              key: crypto.randomUUID(),
              hash,
              mime: file.type,
              size: file.size,
            };
      command.current = cmd;

      setStage("INITIATING");
      const v = await api<Upload>("intents", {
        ...(isBeneficiary
          ? {
              beneficiaryRef: projectRef,
              beneficiaryVersion: version,
              consentConfirmed: true,
            }
          : isVisit
          ? {
              visitRef: projectRef,
              visitVersion: version,
              consentConfirmed: true,
            }
          : isActivity
          ? { activityRef: projectRef, activityVersion: version }
          : {
              projectRef,
              projectVersion: version,
              classification: isProjectDoc ? "PROJECT_DOCUMENT" : "PROJECT_COVER",
            }),
        requestKey: cmd.key,
        mime: cmd.mime,
        sizeBytes: cmd.size,
        sha256: cmd.hash,
      });
      cmd.intent = v.uploadRef;
      setIntent(v.uploadRef);

      if (v.cleanVerified) {
        accept(v);
        return;
      }
      if (v.status === "EXPIRED_OR_REJECTED") {
        command.current = null;
        setIntent("");
        throw Error(
          "Original upload expired or was rejected. Choose the file again."
        );
      }
      if (v.status !== "UPLOAD_READY" || !v.uploadUrl || !v.uploadHeaders) {
        throw Error(
          "Secure storage is not ready. No file was accepted."
        );
      }
      const url = new URL(v.uploadUrl);
      if (
        url.protocol !== "https:" ||
        url.username ||
        url.password ||
        url.hash ||
        v.uploadHeaders["Content-Type"] !== cmd.mime
      ) {
        throw Error("Invalid secure upload permission.");
      }

      setStage("UPLOADING");
      const sent = await fetch(v.uploadUrl, {
        method: "PUT",
        headers: v.uploadHeaders,
        body: bytes,
        credentials: "omit",
        cache: "no-store",
        signal: AbortSignal.timeout(45000),
      });
      if (!sent.ok) {
        throw Error(
          "Upload outcome unconfirmed. Verify the original upload before retrying."
        );
      }

      setStage("CONFIRMING");
      accept(await api<Upload>(`intents/${v.uploadRef}/confirm`, {}));
    } catch (e) {
      setStage("FAILED");
      setActionError(e instanceof Error ? e.message : "Upload unavailable.");
    } finally {
      running.current = false;
      setBusy(false);
    }
  };

  const selectedFileObj = useMemo(
    () => files?.find((f) => f.fileRef === selected) ?? null,
    [files, selected]
  );

  const combinedError = actionError || (hasExternalSource ? externalError : internalError) || "";

  const stageLabel: Record<UploadStage, string> = {
    IDLE: "Ready",
    SELECTED: "Ready to upload & scan",
    HASHING: "Computing SHA-256…",
    INITIATING: "Creating CG-19 upload intent…",
    UPLOADING: "Uploading to private storage…",
    CONFIRMING: "Scanning & verifying file…",
    VERIFIED: "Scanner-verified",
    FAILED: "Verification incomplete",
  };

  const acceptLabel = isProjectDoc
    ? "PNG, JPG, WebP, PDF, MP4 · up to 10 MB"
    : isBeneficiary
    ? "PNG, JPG, WebP, PDF · up to 10 MB"
    : isVisit
    ? mediaKind === "documents"
      ? "PDF · up to 10 MB"
      : mediaKind === "media"
      ? "PNG, JPG, WebP, MP4 · up to 10 MB"
      : "PNG, JPG, WebP, PDF, MP4 · up to 10 MB"
    : "PNG, JPG, WebP · up to 10 MB";

  return (
    <section className="cg-cov-card">
      <div className="cg-cov-head">
        <div className="cg-cov-title-wrap">
          <span className="cg-cov-icon" aria-hidden="true">
            {isProjectDoc ? <FileText size={17} /> : <ImageIcon size={17} />}
          </span>
          <div>
            <h3 className="cg-cov-title">
              {label} {files ? `(${files.length})` : ""}
            </h3>
            <p className="cg-cov-subtitle">
              {isBeneficiary
                ? "Private consented beneficiary evidence. Uploading never permits public release."
                : isVisit
                ? "Private visit photos, short videos and documents. Only authorized staff may access them. No public release."
                : isActivity
                ? "Private, scanner-verified activity evidence. No public consent is granted by uploading."
                : isProjectDoc
                ? `Private project documents and media bound to revision v${version}.`
                : `Private, scanner-verified cover image for revision v${version}. Editing project metadata creates a new revision.`}
            </p>
          </div>
        </div>

        <div className="cg-cov-actions">
          <span className="cg-cov-badge is-info">
            <ShieldCheck size={12} aria-hidden="true" />
            <span>Rev v{version}</span>
          </span>
          <button
            type="button"
            className="cg-cov-btn is-sm"
            disabled={busy}
            onClick={refreshAll}
          >
            <RefreshCw
              size={13}
              className={busy ? "cg-cov-spin" : ""}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {isProjectDoc && (
        <div className="cg-cov-notice is-info">
          <Info size={15} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
          <span>
            Note: Project attachments are bound to the current project revision
            (v{version}). The Web BFF file preview endpoint currently permits
            image MIME types (PNG, JPEG, WebP); PDF/MP4 downloads via this BFF
            route may return unavailable even when backend storage accepts them.
          </span>
        </div>
      )}

      {/* Existing Verified Files Table & Mobile Cards */}
      {files === null ? (
        <div className="cg-cov-empty">
          <Loader2 size={18} className="cg-cov-spin" aria-hidden="true" />
          <span>Checking verified files for revision v{version}…</span>
        </div>
      ) : files.length === 0 ? (
        <div className="cg-cov-empty">
          {isProjectDoc ? (
            <FileText size={22} aria-hidden="true" />
          ) : (
            <ImageIcon size={22} aria-hidden="true" />
          )}
          <strong>No verified {isProjectDoc ? "documents" : "files"} for revision v{version}</strong>
          <span>
            {canUpload
              ? "Select a file below to initiate CG-19 private upload and malware scanning."
              : "No scanner-verified evidence is attached to this revision."}
          </span>
        </div>
      ) : (
        <>
          <div className="cg-cov-table-wrap">
            <table className="cg-cov-table">
              <thead>
                <tr>
                  <th>Document Name</th>
                  <th>Document Type</th>
                  <th>File Size</th>
                  <th>Uploaded Date</th>
                  <th>Revision</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {files.map((item, idx) => {
                  const isSel = item.fileRef === selected;
                  const isImage = item.mime.startsWith("image/");
                  const isVideo = item.mime === "video/mp4";
                  return (
                    <tr
                      key={item.fileRef}
                      className={isSel ? "is-selected" : undefined}
                    >
                      <td>
                        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                          {isImage ? (
                            <ImageIcon size={14} color="#5035ef" aria-hidden="true" />
                          ) : isVideo ? (
                            <Film size={14} color="#0284c7" aria-hidden="true" />
                          ) : (
                            <FileText size={14} color="#dc2626" aria-hidden="true" />
                          )}
                          <div>
                            <strong style={{ display: "block", fontSize: 12 }}>
                              {item.classification === "PROJECT_DOCUMENT"
                                ? `Project Document #${files.length - idx}`
                                : item.classification === "PROJECT_COVER"
                                ? `Project Cover #${files.length - idx}`
                                : idx === 0
                                ? "Latest Verified File"
                                : `Verified File #${files.length - idx}`}
                            </strong>
                            {idx === 0 && (
                              <span className="cg-cov-badge is-verified" style={{ marginTop: 2 }}>
                                Latest
                              </span>
                            )}
                          </div>
                        </div>
                      </td>
                      <td>{formatMimeLabel(item.mime)}</td>
                      <td>{formatFileSize(item.size)}</td>
                      <td>{new Date(item.createdAt).toLocaleString("en-IN")}</td>
                      <td>
                        v{version} · file v{item.fileVersion}
                      </td>
                      <td>
                        <div className="cg-cov-actions">
                          {isImage ? (
                            <button
                              type="button"
                              className="cg-cov-btn is-sm"
                              onClick={() => {
                                setSelected(item.fileRef);
                                setPreviewFailed(false);
                              }}
                            >
                              <Eye size={12} aria-hidden="true" />
                              <span>{isSel ? "Previewing" : "Preview"}</span>
                            </button>
                          ) : null}
                          {(needsConsent || isProjectDoc || !isImage) && (
                            <a
                              className="cg-cov-btn is-sm"
                              href={base + "files/" + item.fileRef}
                              download
                            >
                              <Download size={12} aria-hidden="true" />
                              <span>Download</span>
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="cg-cov-mobile-list">
            {files.map((item, idx) => {
              const isSel = item.fileRef === selected;
              const isImage = item.mime.startsWith("image/");
              return (
                <div
                  key={item.fileRef}
                  className={`cg-cov-mobile-item ${isSel ? "is-selected" : ""}`}
                >
                  <div className="cg-cov-mobile-row">
                    <strong>
                      {item.classification === "PROJECT_DOCUMENT"
                        ? `Project Document #${files.length - idx}`
                        : idx === 0
                        ? "Latest Verified File"
                        : `Verified File #${files.length - idx}`}
                    </strong>
                    <span className="cg-cov-badge is-verified">
                      v{version} · f{item.fileVersion}
                    </span>
                  </div>
                  <div className="cg-cov-mobile-row" style={{ fontSize: 11.5, color: "#64748b" }}>
                    <span>{formatMimeLabel(item.mime)}</span>
                    <span>{formatFileSize(item.size)}</span>
                  </div>
                  <div style={{ fontSize: 11.5, color: "#64748b" }}>
                    {new Date(item.createdAt).toLocaleString("en-IN")}
                  </div>
                  <div className="cg-cov-actions">
                    {isImage && (
                      <button
                        type="button"
                        className="cg-cov-btn is-sm"
                        onClick={() => {
                          setSelected(item.fileRef);
                          setPreviewFailed(false);
                        }}
                      >
                        <Eye size={12} aria-hidden="true" />
                        <span>{isSel ? "Previewing" : "Preview"}</span>
                      </button>
                    )}
                    {(needsConsent || isProjectDoc || !isImage) && (
                      <a
                        className="cg-cov-btn is-sm"
                        href={base + "files/" + item.fileRef}
                        download
                      >
                        <Download size={12} aria-hidden="true" />
                        <span>Download</span>
                      </a>
                    )}
                  </div>
                </div>
              );
            })}
          </div>

          {selectedFileObj &&
            !previewFailed &&
            selectedFileObj.mime.startsWith("image/") && (
              <div className="cg-cov-preview-box">
                <img
                  className="cg-cov-preview-img"
                  alt={"Private " + label}
                  src={base + "files/" + selectedFileObj.fileRef}
                  onError={() => setPreviewFailed(true)}
                />
                <small style={{ color: "#64748b", fontSize: 11 }}>
                  Private scanner-verified preview · {formatMimeLabel(selectedFileObj.mime)} ·{" "}
                  {formatFileSize(selectedFileObj.size)}
                </small>
              </div>
            )}

          {previewFailed && (
            <div className="cg-cov-notice is-warn" role="alert">
              <AlertCircle size={15} aria-hidden="true" />
              <span>
                Verified image preview unavailable. Refresh before retrying.
              </span>
            </div>
          )}
        </>
      )}

      {/* Upload Section (strictly gated on canUpload) */}
      {canUpload && (
        <div className="cg-cov-dropzone">
          <input
            ref={fileInputRef}
            id={`cg-cov-file-${sourceKind}-${mediaKind}`}
            className="cg-cov-file-input"
            aria-label={"Choose " + label}
            type="file"
            accept={allowed.join(",")}
            disabled={busy}
            onChange={(e) => {
              const picked = e.target.files?.[0] ?? null;
              setFile(picked);
              setConsent(false);
              command.current = null;
              setIntent("");
              setActionError("");
              setMessage("");
              setStage(picked ? "SELECTED" : "IDLE");
            }}
          />
          <label
            htmlFor={`cg-cov-file-${sourceKind}-${mediaKind}`}
            className="cg-cov-drop-label"
          >
            <span className="cg-cov-drop-icon" aria-hidden="true">
              <UploadCloud size={18} />
            </span>
            <strong>Click to choose {label}</strong>
            <small>{acceptLabel}</small>
          </label>

          {file && (
            <div className="cg-cov-selected-file">
              <div style={{ display: "flex", alignItems: "center", gap: 10, minWidth: 0 }}>
                {localPreviewUrl && (
                  <img
                    src={localPreviewUrl}
                    alt="Selected local file preview — not yet verified"
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 6,
                      objectFit: "cover",
                      border: "1px solid #cbd5e1",
                      flexShrink: 0,
                    }}
                  />
                )}
                <div style={{ minWidth: 0 }}>
                  <strong
                    style={{
                      display: "block",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      whiteSpace: "nowrap",
                    }}
                  >
                    {file.name}
                  </strong>
                  <small style={{ color: "#64748b" }}>
                    {formatFileSize(file.size)} · Not yet scanner-verified
                  </small>
                </div>
              </div>
              <span className="cg-cov-stage-pill">
                {busy && <Loader2 size={12} className="cg-cov-spin" aria-hidden="true" />}
                <span>{stageLabel[stage]}</span>
              </span>
            </div>
          )}

          {needsConsent && (
            <label className="cg-cov-checkbox">
              <input
                type="checkbox"
                checked={consent}
                disabled={busy}
                onChange={(e) => setConsent(e.target.checked)}
              />
              <span>I confirm permission to retain this evidence privately.</span>
            </label>
          )}

          <div className="cg-cov-actions">
            <button
              type="button"
              className="cg-cov-btn is-primary"
              disabled={busy || !file || (needsConsent && !consent)}
              onClick={() => void upload()}
            >
              {busy ? (
                <>
                  <Loader2 size={13} className="cg-cov-spin" aria-hidden="true" />
                  <span>{stageLabel[stage]}</span>
                </>
              ) : (
                <>
                  <UploadCloud size={14} aria-hidden="true" />
                  <span>Upload and verify file</span>
                </>
              )}
            </button>
            {intent && (
              <button
                type="button"
                className="cg-cov-btn"
                disabled={busy}
                onClick={() => void verify()}
              >
                <ShieldCheck size={14} aria-hidden="true" />
                <span>Verify original upload</span>
              </button>
            )}
          </div>
        </div>
      )}

      {message && (
        <div className="cg-cov-notice is-success" role="status">
          <CheckCircle2 size={15} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
          <span>{message}</span>
        </div>
      )}

      {combinedError && (
        <div className="cg-cov-notice is-error" role="alert">
          <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} aria-hidden="true" />
          <span>{combinedError}</span>
        </div>
      )}
    </section>
  );
}
