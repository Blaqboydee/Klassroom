import { NextRequest, NextResponse } from "next/server";
import { findNoteById, updateNote, deleteNote } from "../../../../lib/db";
import { requireClassroomOwner } from "../../../../lib/auth";
import { deleteObject } from "../../../../lib/storage";
import { toPublicNote, verifyUploadedPdf, parseClassNumber, parsePublishAt } from "../../../../lib/notes";
import type { Note } from "@/models/Note";

async function ownedNote(req: NextRequest, id: string) {
  const note = await findNoteById(id);
  if (!note) return { error: NextResponse.json({ error: "Note not found" }, { status: 404 }) };
  const check = await requireClassroomOwner(req, note.classroomId);
  if (check.error) return { error: check.error };
  return { note };
}

// PATCH /api/notes/:id — edit title / class number / publish time, hide or show,
// or swap in a new file (upload it first via /api/notes/upload-url, then send its key).
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const check = await ownedNote(req, id);
  if (check.error) return check.error;
  const { note } = check;

  const body = await req.json().catch(() => ({})) as {
    title?: string; classNumber?: unknown; publishAt?: unknown; hidden?: boolean; key?: string; fileName?: string;
  };
  const patch: Partial<Note> = {};

  if (body.title !== undefined) {
    const title = body.title.trim();
    if (!title || title.length > 200) return NextResponse.json({ error: "Title must be 1–200 characters" }, { status: 400 });
    patch.title = title;
  }
  if (body.classNumber !== undefined) {
    const n = parseClassNumber(body.classNumber);
    if (n === "invalid") return NextResponse.json({ error: "Class number must be a whole number" }, { status: 400 });
    patch.classNumber = n;
  }
  if (body.publishAt !== undefined) {
    const p = parsePublishAt(body.publishAt);
    if (p === "invalid") return NextResponse.json({ error: "Invalid publish date" }, { status: 400 });
    patch.publishAt = p;
  }
  if (typeof body.hidden === "boolean") patch.hidden = body.hidden;

  let oldKey: string | null = null;
  if (body.key !== undefined) {
    const verified = await verifyUploadedPdf(note.classroomId, body.key);
    if ("error" in verified) return NextResponse.json({ error: verified.error }, { status: 400 });
    patch.fileKey = body.key;
    patch.fileSize = verified.size;
    patch.fileName = (body.fileName?.trim() || note.fileName).slice(0, 200);
    if (body.key !== note.fileKey) oldKey = note.fileKey;
  }

  if (Object.keys(patch).length === 0) return NextResponse.json({ error: "Nothing to update" }, { status: 400 });

  const updated = await updateNote(id, patch);
  if (!updated) return NextResponse.json({ error: "Note not found" }, { status: 404 });
  if (oldKey) await deleteObject(oldKey);
  return NextResponse.json({ note: toPublicNote(updated) });
}

// DELETE /api/notes/:id — remove the note and its file
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const check = await ownedNote(req, id);
  if (check.error) return check.error;

  await deleteNote(id);
  await deleteObject(check.note.fileKey);
  return NextResponse.json({ ok: true });
}
