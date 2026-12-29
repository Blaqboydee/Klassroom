"use client";

import { useState } from "react";
import type { PublicSubmission } from "@/models/Submission";
import { extensionOf, IMAGE_EXTENSIONS } from "@/lib/fileTypes";
import { formatBytes } from "@/lib/submissionUpload";
import { HtmlPreviewModal } from "./HtmlPreviewModal";

const GITHUB = /^https?:\/\/(www\.)?github\.com\//i;

/** Read-only view of what was handed in: the link and/or files, with image thumbnails and an HTML preview. */
export function SubmissionAttachments({ submission, title, showPreview = true }: { submission: PublicSubmission; title?: string; showPreview?: boolean }) {
  const [previewOpen, setPreviewOpen] = useState(false);
  const files = submission.files ?? [];
  const hasHtml = files.some((f) => ["html", "htm"].includes(extensionOf(f.name)));
  const fileUrl = (i: number, download = false) => `/api/submissions/${submission.id}/files/${i}${download ? "?download=1" : ""}`;

  return (
    <div className="flex flex-col gap-2">
      {submission.link && (
        <div className="submitted-link" style={{ display: "flex", alignItems: "center", gap: 6 }}>
          <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" style={{ flexShrink: 0 }}>
            <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/>
            <path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>
          </svg>
          <a href={submission.link} target="_blank" rel="noopener noreferrer" style={{ flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "inherit" }}>{submission.link}</a>
          {GITHUB.test(submission.link) && (
            <a href={submission.link.replace(GITHUB, "https://stackblitz.com/github/")} target="_blank" rel="noopener noreferrer" className="copy-btn" style={{ fontSize: 12, padding: "2px 8px" }}>StackBlitz</a>
          )}
        </div>
      )}

      {files.length > 0 && (
        <div className="flex flex-col gap-1.5">
          {files.map((f, i) => {
            const ext = extensionOf(f.name);
            const isImage = IMAGE_EXTENSIONS.has(ext);
            return (
              <div key={i} className="flex items-center gap-2 border border-border rounded-lg px-2.5 py-2 bg-paper-2">
                {isImage ? (
                  // eslint-disable-next-line @next/next/no-img-element -- signed, short-lived storage URL behind an auth redirect
                  <img src={fileUrl(i)} alt="" style={{ width: 40, height: 40, objectFit: "cover", borderRadius: 6, flexShrink: 0, background: "#fff" }} />
                ) : (
                  <span style={{ width: 40, height: 40, borderRadius: 6, background: "var(--color-paper-3, #e8e6e1)", display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 10, fontWeight: 700, color: "var(--color-ink-3)", textTransform: "uppercase", flexShrink: 0 }}>{ext || "file"}</span>
                )}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <p className="text-[13px] text-ink truncate" style={{ margin: 0 }}>{f.name}</p>
                  <p className="text-[11px] text-ink-3" style={{ margin: 0 }}>{formatBytes(f.size)}</p>
                </div>
                {(isImage || ext === "pdf") && (
                  <a className="copy-btn" style={{ fontSize: 12, padding: "3px 8px" }} href={fileUrl(i)} target="_blank" rel="noopener noreferrer">Open</a>
                )}
                <a className="copy-btn" style={{ fontSize: 12, padding: "3px 8px" }} href={fileUrl(i, true)}>Download</a>
              </div>
            );
          })}
          {showPreview && hasHtml && (
            <button type="button" className="btn-primary" style={{ alignSelf: "flex-start", fontSize: 13, padding: "6px 14px" }} onClick={() => setPreviewOpen(true)}>
              Preview web page
            </button>
          )}
        </div>
      )}

      {previewOpen && <HtmlPreviewModal submissionId={submission.id} title={title ?? "Submission"} onClose={() => setPreviewOpen(false)} />}
    </div>
  );
}
