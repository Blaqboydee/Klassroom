// lib/notes.ts — rules shared by the class-notes API routes (server-only).

import type { Note, PublicNote } from "@/models/Note";
import { headObject, readObjectStart } from "./storage";

export const MAX_NOTE_BYTES = 25 * 1024 * 1024; // 25 MB
export const NOTE_CONTENT_TYPE = "application/pdf";

/** Students only see a note once its publish time has passed and it isn't hidden. */
export function isPublished(note: Note, now = Date.now()): boolean {
  return !note.hidden && new Date(note.publishAt).getTime() <= now;
}

export function toPublicNote(note: Note): PublicNote {
  const { fileKey: _k, uploadedBy: _u, ...rest } = note;
  void _k; void _u;
  return rest;
}

/** Keys are issued per classroom; a note may only point at a file under its own classroom's prefix. */
export function noteKeyPrefix(classroomId: string) {
  return `notes/${classroomId}`;
}

/**
 * Confirm the browser really uploaded the file: it exists under this classroom's
 * prefix, is within the size limit, and starts with the PDF signature "%PDF-".
 * Returns its size, or an error message.
 */
export async function verifyUploadedPdf(classroomId: string, key: string): Promise<{ size: number } | { error: string }> {
  if (typeof key !== "string" || !key.startsWith(`${noteKeyPrefix(classroomId)}/`) || key.includes("..")) {
    return { error: "Invalid file reference" };
  }
  const head = await headObject(key);
  if (!head) return { error: "Upload not found — try uploading the file again" };
  if (head.size > MAX_NOTE_BYTES) return { error: "File is larger than 25 MB" };
  const start = await readObjectStart(key, 5);
  if (!start || start.toString("latin1") !== "%PDF-") return { error: "That file isn't a valid PDF" };
  return { size: head.size };
}

/** Normalise an optional class number from the request body. */
export function parseClassNumber(v: unknown): number | null | "invalid" {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isInteger(n) && n >= 0 && n <= 10000 ? n : "invalid";
}

/** Normalise a publish time; missing means "now". */
export function parsePublishAt(v: unknown): string | "invalid" {
  if (v === null || v === undefined || v === "") return new Date().toISOString();
  const d = new Date(String(v));
  return Number.isNaN(d.getTime()) ? "invalid" : d.toISOString();
}
