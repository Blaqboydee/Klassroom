"use client";

import { useRef, useState } from "react";
import type { Assignment } from "@/models/Assignment";
import type { PublicSubmission } from "@/models/Submission";
import {
  acceptAttribute, allowedContentType, fileCategoriesOf, submissionTypeOf, FILE_CATEGORIES,
  MAX_SUBMISSION_FILES, MAX_SUBMISSION_FILE_BYTES,
} from "@/lib/fileTypes";
import { linkError } from "@/lib/validation";
import { uploadSubmissionFile, formatBytes } from "@/lib/submissionUpload";
import { SubmissionAttachments } from "./SubmissionAttachments";
import { SubmissionTimeline } from "./SubmissionFlags";
import { isAfterDue } from "@/lib/streak";

/**
 * A student's hand-in area for one assignment: submit, view, edit or delete,
 * following what the assignment accepts (a link, files, or either).
 */
export function SubmissionPanel({ assignment, submission, onChanged }: {
  assignment: Assignment;
  submission?: PublicSubmission;
  onChanged: () => void;
}) {
  const type = submissionTypeOf(assignment);
  const categories = fileCategoriesOf(assignment);
  const acceptsLink = type !== "file";
  const acceptsFiles = type !== "link";

  const [editing, setEditing] = useState(false);
  const [link, setLink] = useState("");
  const [keep, setKeep] = useState<boolean[]>([]);   // which existing files survive an edit
  const [newFiles, setNewFiles] = useState<File[]>([]);
  const [busy, setBusy] = useState<string | null>(null); // progress text while saving
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  const formOpen = !submission || editing;
  const keptCount = keep.filter(Boolean).length;

  function startEdit() {
    setLink(submission?.link ?? "");
    setKeep((submission?.files ?? []).map(() => true));
    setNewFiles([]);
    setError(null);
    setEditing(true);
  }

  function cancelEdit() {
    setEditing(false);
    setNewFiles([]);
    setError(null);
  }

  function addFiles(list: FileList | null) {
    if (!list) return;
    setError(null);
    const incoming = [...list];
    for (const f of incoming) {
      if (!allowedContentType(f.name, categories)) { setError(`“${f.name}” isn't a file type this assignment accepts.`); return; }
      if (f.size > MAX_SUBMISSION_FILE_BYTES) { setError(`“${f.name}” is larger than 25 MB.`); return; }
    }
    const total = keptCount + newFiles.length + incoming.length;
    if (total > MAX_SUBMISSION_FILES) { setError(`You can attach up to ${MAX_SUBMISSION_FILES} files.`); return; }
    setNewFiles((prev) => [...prev, ...incoming]);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function save() {
    setError(null);
    const trimmed = link.trim();
    if (trimmed) {
      const bad = linkError(trimmed);
      if (bad) { setError(bad); return; }
    }
    const fileCount = keptCount + newFiles.length;
    if (type === "link" && !trimmed) { setError("Paste the link to your work."); return; }
    if (type === "file" && fileCount === 0) { setError("Attach at least one file."); return; }
    if (type === "either" && !trimmed && fileCount === 0) { setError("Add a link or attach at least one file."); return; }

    try {
      const uploaded: { key: string; name: string }[] = [];
      for (let i = 0; i < newFiles.length; i++) {
        const f = newFiles[i];
        setBusy(`Uploading ${newFiles.length > 1 ? `${i + 1} of ${newFiles.length}` : f.name}…`);
        uploaded.push(await uploadSubmissionFile(assignment.id, f, (p) => {
          setBusy(`Uploading ${newFiles.length > 1 ? `${i + 1} of ${newFiles.length}` : f.name}… ${Math.round(p * 100)}%`);
        }));
      }
      setBusy("Saving…");
      const files = [
        ...keep.map((k, i) => (k ? { existing: i } : null)).filter(Boolean),
        ...uploaded,
      ];
      const res = submission
        ? await fetch(`/api/submissions/${submission.id}`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...(acceptsLink ? { link: trimmed || null } : {}), ...(acceptsFiles ? { files } : {}) }),
          })
        : await fetch("/api/submissions", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ assignmentId: assignment.id, ...(trimmed ? { link: trimmed } : {}), ...(acceptsFiles ? { files: uploaded } : {}) }),
          });
      const json = await res.json().catch(() => ({})) as { error?: string };
      if (!res.ok) throw new Error(json.error ?? "Couldn't save your submission");
      setEditing(false);
      setLink("");
      setNewFiles([]);
      onChanged();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Couldn't save your submission");
    } finally {
      setBusy(null);
    }
  }

  async function remove() {
    if (!submission) return;
    setBusy("Deleting…");
    const res = await fetch(`/api/submissions/${submission.id}`, { method: "DELETE" }).catch(() => null);
    setBusy(null);
    setConfirmDelete(false);
    if (res?.ok) onChanged(); else setError("Couldn't delete your submission");
  }

  // ── Submitted, not editing ──
  if (submission && !formOpen) {
    return (
      <div className="flex flex-col gap-2 mt-2">
        <SubmissionTimeline submission={submission} audience="student" />
        <SubmissionAttachments submission={submission} title={assignment.title} showPreview />
        <div className="flex items-center gap-2 flex-wrap">
          {!confirmDelete ? (
            <>
              <button className="copy-btn" style={{ fontSize: 13, padding: "4px 10px" }} onClick={startEdit} disabled={!!busy}>Edit submission</button>
              <button className="copy-btn" style={{ fontSize: 13, padding: "4px 10px", color: "#dc2626" }} onClick={() => setConfirmDelete(true)} disabled={!!busy}>Delete</button>
            </>
          ) : (
            <>
              <span className="text-[13px] text-ink-2">Delete this submission{(submission.files?.length ?? 0) > 0 ? " and its files" : ""}?</span>
              <button className="copy-btn" style={{ fontSize: 13, padding: "4px 10px", color: "#dc2626" }} onClick={remove} disabled={!!busy}>{busy ?? "Yes, delete"}</button>
              <button className="copy-btn" style={{ fontSize: 13, padding: "4px 10px" }} onClick={() => setConfirmDelete(false)} disabled={!!busy}>Cancel</button>
            </>
          )}
        </div>
        {error && <p className="text-[12px] text-red">{error}</p>}
        {(submission.grade || submission.feedback) && (
          <div style={{ background: "var(--color-paper-2)", border: "1px solid var(--color-border)", borderRadius: 10, padding: "10px 12px", display: "flex", flexDirection: "column", gap: 4 }}>
            {submission.grade && (
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <span style={{ fontSize: 14, fontWeight: 600, color: "var(--color-ink-3)", textTransform: "uppercase", letterSpacing: "0.06em" }}>Grade</span>
                <span style={{ fontFamily: "var(--mono)", fontWeight: 700, fontSize: 14, color: "var(--color-teal)" }}>{submission.grade}</span>
              </div>
            )}
            {submission.feedback && <p style={{ fontSize: 14, color: "var(--color-ink-2)", margin: 0, lineHeight: 1.5 }}>{submission.feedback}</p>}
          </div>
        )}
      </div>
    );
  }

  // ── New submission or editing ──
  const existingFiles = submission?.files ?? [];
  const canAddMore = keptCount + newFiles.length < MAX_SUBMISSION_FILES;
  const pastDue = isAfterDue(assignment.dueDate);
  const editWarning = submission
    ? submission.grade || submission.feedback
      ? "This has already been graded. If you change it, your instructor will see that it changed after grading."
      : pastDue
        ? "The due date has passed. Your submission keeps its original time, but your instructor will see it was changed late."
        : null
    : null;
  return (
    <div className="flex flex-col gap-2 mt-3">
      {editWarning && (
        <p className="text-[12px]" style={{ margin: 0, background: "rgba(217,119,6,0.1)", border: "1px solid rgba(217,119,6,0.35)", color: "#92400e", borderRadius: 8, padding: "6px 10px" }}>
          ⚠ {editWarning}
        </p>
      )}
      {acceptsLink && (
        <input
          type="url"
          className={`submit-input${error && !acceptsFiles ? " error" : ""}`}
          placeholder={type === "either" ? "Link to your work (optional if you attach files)" : "https://github.com/you/project or deployment URL"}
          value={link}
          onChange={(e) => { setLink(e.target.value); setError(null); }}
          disabled={!!busy}
        />
      )}

      {acceptsFiles && (
        <div className="flex flex-col gap-1.5">
          {existingFiles.map((f, i) => (
            <div key={`e${i}`} className="flex items-center gap-2 text-[13px] border border-border rounded-lg px-2.5 py-1.5" style={{ opacity: keep[i] ? 1 : 0.5 }}>
              <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", textDecoration: keep[i] ? "none" : "line-through" }}>{f.name}</span>
              <span className="text-ink-3 text-[11px]">{formatBytes(f.size)}</span>
              <button type="button" className="copy-btn" style={{ fontSize: 12, padding: "2px 8px" }} disabled={!!busy}
                onClick={() => setKeep((k) => k.map((v, j) => (j === i ? !v : v)))}>{keep[i] ? "Remove" : "Undo"}</button>
            </div>
          ))}
          {newFiles.map((f, i) => (
            <div key={`n${i}`} className="flex items-center gap-2 text-[13px] border border-border rounded-lg px-2.5 py-1.5 bg-paper-2">
              <span style={{ flex: 1, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{f.name}</span>
              <span className="text-ink-3 text-[11px]">{formatBytes(f.size)}</span>
              <button type="button" className="copy-btn" style={{ fontSize: 12, padding: "2px 8px" }} disabled={!!busy}
                onClick={() => setNewFiles((prev) => prev.filter((_, j) => j !== i))}>Remove</button>
            </div>
          ))}
          {canAddMore && (
            <label className="copy-btn" style={{ alignSelf: "flex-start", fontSize: 13, padding: "6px 12px", cursor: busy ? "default" : "pointer" }}>
              + {keptCount + newFiles.length === 0 ? "Attach files" : "Add more files"}
              <input ref={fileInput} type="file" multiple hidden accept={acceptAttribute(categories)} disabled={!!busy} onChange={(e) => addFiles(e.target.files)} />
            </label>
          )}
          <p className="text-[11px] text-ink-3" style={{ margin: 0 }}>
            Up to {MAX_SUBMISSION_FILES} files, 25 MB each · {categories.map((c) => FILE_CATEGORIES[c].label).join(", ")}
          </p>
        </div>
      )}

      {error && <p className="text-[12px] text-red">{error}</p>}

      <div className="flex gap-2">
        <button className="submit-btn-dash" onClick={save} disabled={!!busy}>
          {busy ?? (submission ? "Save changes" : "Submit")}
        </button>
        {submission && (
          <button className="copy-btn" style={{ padding: "6px 10px", fontSize: 14, color: "var(--color-ink-3)" }} onClick={cancelEdit} disabled={!!busy}>Cancel</button>
        )}
      </div>
    </div>
  );
}
