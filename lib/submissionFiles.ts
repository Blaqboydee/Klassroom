// lib/submissionFiles.ts — rules for files attached to assignment submissions (server-only).

import type { Assignment } from "@/models/Assignment";
import type { Submission, SubmissionFile, PublicSubmission } from "@/models/Submission";
import {
  allowedContentType, extensionOf, fileCategoriesOf, MAX_SUBMISSION_FILE_BYTES, MAX_SUBMISSION_FILES,
  type SubmissionType,
} from "./fileTypes";
import { headObject, readObjectStart } from "./storage";

/** Each student's uploads for an assignment live under their own folder. */
export function submissionPrefix(classroomId: string, assignmentId: string, studentId: string) {
  return `submissions/${classroomId}/${assignmentId}/${studentId}`;
}

/** What the browser gets: submission minus storage keys. */
export function toPublicSubmission(s: Submission): PublicSubmission {
  if (!s.files) return s;
  return { ...s, files: s.files.map(({ key: _k, ...rest }) => { void _k; return rest; }) };
}

// File signatures for formats where we can cheaply confirm the bytes match the extension.
const SIGNATURES: Record<string, (b: Buffer) => boolean> = {
  png: (b) => b.subarray(0, 4).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47])),
  jpg: (b) => b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff,
  gif: (b) => b.subarray(0, 3).toString("latin1") === "GIF",
  webp: (b) => b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP",
  pdf: (b) => b.subarray(0, 5).toString("latin1") === "%PDF-",
  zip: (b) => b[0] === 0x50 && b[1] === 0x4b,               // also docx/xlsx/pptx
  ole: (b) => b.subarray(0, 4).equals(Buffer.from([0xd0, 0xcf, 0x11, 0xe0])), // doc/xls/ppt
};
const SIGNATURE_FOR_EXT: Record<string, keyof typeof SIGNATURES> = {
  png: "png", jpg: "jpg", jpeg: "jpg", gif: "gif", webp: "webp", pdf: "pdf",
  zip: "zip", docx: "zip", xlsx: "zip", pptx: "zip", doc: "ole", xls: "ole", ppt: "ole",
};

/**
 * Confirm one uploaded file belongs to this student's folder for this assignment,
 * is an allowed type, within the size limit, and (where checkable) really is what
 * its extension says. Returns the record to store, or an error message.
 */
export async function verifySubmissionFile(
  assignment: Assignment,
  studentId: string,
  file: { key?: unknown; name?: unknown },
): Promise<SubmissionFile | { error: string }> {
  const key = typeof file.key === "string" ? file.key : "";
  const name = typeof file.name === "string" ? file.name.trim().slice(0, 200) : "";
  const prefix = submissionPrefix(assignment.classroomId, assignment.id, studentId);
  if (!key.startsWith(`${prefix}/`) || key.includes("..")) return { error: "Invalid file reference" };
  if (!name) return { error: "File name is required" };

  const contentType = allowedContentType(name, fileCategoriesOf(assignment));
  if (!contentType) return { error: `“${name}” isn't a file type this assignment accepts` };
  if (extensionOf(key) !== extensionOf(name)) return { error: "Invalid file reference" };

  const head = await headObject(key);
  if (!head) return { error: `“${name}” didn't finish uploading — try again` };
  if (head.size > MAX_SUBMISSION_FILE_BYTES) return { error: `“${name}” is larger than 25 MB` };

  const sig = SIGNATURE_FOR_EXT[extensionOf(name)];
  if (sig) {
    const start = await readObjectStart(key, 12);
    if (!start || !SIGNATURES[sig](start)) return { error: `“${name}” doesn't look like a real .${extensionOf(name)} file` };
  }
  return { key, name, size: head.size, contentType };
}

/**
 * Work out the files a submission should end up with. Each requested entry is
 * either { existing: <index into the current files> } to keep a file, or
 * { key, name } for a fresh upload, which gets verified.
 */
export async function resolveSubmissionFiles(
  assignment: Assignment,
  studentId: string,
  requested: unknown,
  existing: SubmissionFile[] = [],
): Promise<SubmissionFile[] | { error: string }> {
  if (!Array.isArray(requested)) return { error: "files must be a list" };
  if (requested.length > MAX_SUBMISSION_FILES) return { error: `You can attach up to ${MAX_SUBMISSION_FILES} files` };
  const seen = new Set<string>();
  const out: SubmissionFile[] = [];
  for (const r of requested as { existing?: unknown; key?: unknown; name?: unknown }[]) {
    let file: SubmissionFile | { error: string };
    if (typeof r?.existing === "number") {
      const kept = existing[r.existing];
      if (!kept) return { error: "Invalid file reference" };
      file = kept;
    } else {
      file = await verifySubmissionFile(assignment, studentId, r ?? {});
      if ("error" in file) return file;
    }
    if (seen.has(file.key)) continue;
    seen.add(file.key);
    out.push(file);
  }
  return out;
}

/** Does a submission's link/files combination fit what the assignment accepts? */
export function attachmentRuleError(type: SubmissionType, hasLink: boolean, fileCount: number): string | null {
  if (type === "link") {
    if (fileCount > 0) return "This assignment takes a link, not files";
    if (!hasLink) return "A link is required";
  } else if (type === "file") {
    if (hasLink) return "This assignment takes files, not a link";
    if (fileCount === 0) return "Attach at least one file";
  } else if (!hasLink && fileCount === 0) {
    return "Add a link or attach at least one file";
  }
  return null;
}
