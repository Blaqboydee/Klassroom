"use client";

import type { PublicSubmission } from "@/models/Submission";

const fmt = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

const amber = { background: "rgba(217,119,6,0.1)", border: "1px solid rgba(217,119,6,0.35)", color: "#92400e" };

/**
 * When it was handed in and what happened since: edits after the due date and
 * changes after grading. Shown to instructors in the grading view and to students
 * on their own submission, so both see the same record.
 */
export function SubmissionTimeline({ submission, audience }: { submission: PublicSubmission; audience: "instructor" | "student" }) {
  const s = submission;
  // Students already see the submitted time on their assignment card.
  const rows: { text: string; warn?: boolean }[] = audience === "instructor"
    ? [{ text: `Submitted ${fmt(s.submittedAt)} · ${s.isLate ? "late" : "on time"}` }]
    : [];
  if (s.lateEditedAt) {
    rows.push({ text: `Changed after the due date — last on ${fmt(s.lateEditedAt)}`, warn: true });
  } else if (s.lastEditedAt) {
    rows.push({ text: `Last edited ${fmt(s.lastEditedAt)} (before the due date)` });
  }
  if (s.editedAfterGradingAt) {
    rows.push({
      text: audience === "instructor"
        ? `Changed after you graded it (${fmt(s.editedAfterGradingAt)}) — re-check before saving`
        : `Changed after grading (${fmt(s.editedAfterGradingAt)}) — your instructor will see this`,
      warn: true,
    });
  }
  if (rows.length === 0) return null;
  return (
    <div className="flex flex-col gap-1">
      {rows.map((r, i) => (
        <p key={i} className="text-[12px]" style={{ margin: 0, ...(r.warn ? { ...amber, borderRadius: 8, padding: "4px 8px", fontWeight: 600 } : { color: "var(--color-ink-3)" }) }}>
          {r.warn ? "⚠ " : ""}{r.text}
        </p>
      ))}
    </div>
  );
}

/** Tiny badges for the submissions table. */
export function SubmissionFlagBadges({ submission }: { submission: PublicSubmission }) {
  if (!submission.lateEditedAt && !submission.editedAfterGradingAt) return null;
  return (
    <div className="flex flex-col items-center gap-0.5">
      {submission.lateEditedAt && (
        <span title={`Changed after the due date (${fmt(submission.lateEditedAt)})`} style={{ ...amber, fontSize: 10, fontWeight: 700, padding: "0 5px", borderRadius: 999, whiteSpace: "nowrap" }}>edited late</span>
      )}
      {submission.editedAfterGradingAt && (
        <span title={`Changed after grading (${fmt(submission.editedAfterGradingAt)})`} style={{ ...amber, fontSize: 10, fontWeight: 700, padding: "0 5px", borderRadius: 999, whiteSpace: "nowrap" }}>changed after grade</span>
      )}
    </div>
  );
}
