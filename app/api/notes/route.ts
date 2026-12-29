import { NextRequest, NextResponse } from "next/server";
import { createNote, findNotes } from "../../../lib/db";
import { requireUser, requireClassroomOwner, filterAccessibleClassroomIds } from "../../../lib/auth";
import { isPublished, toPublicNote, verifyUploadedPdf, parseClassNumber, parsePublishAt } from "../../../lib/notes";

// GET /api/notes?classroomId=… (repeatable) — notes for classrooms the caller can see.
// Instructors (owners) get every note including scheduled/hidden ones; students only published ones.
export async function GET(req: NextRequest) {
  const check = await requireUser(req);
  if (check.error) return check.error;

  const requested = new URL(req.url).searchParams.getAll("classroomId");
  const classroomIds = await filterAccessibleClassroomIds(check.user, requested);
  const notes = await findNotes(classroomIds);

  if (check.user.role === "admin") return NextResponse.json({ notes: notes.map(toPublicNote) });
  return NextResponse.json({ notes: notes.filter((n) => isPublished(n)).map(toPublicNote) });
}

// POST /api/notes — register an uploaded PDF as a note (classroom owner only).
// Body: { classroomId, key, fileName, title, classNumber?, publishAt? }
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({})) as {
    classroomId?: string; key?: string; fileName?: string; title?: string; classNumber?: unknown; publishAt?: unknown;
  };

  const check = await requireClassroomOwner(req, body.classroomId);
  if (check.error) return check.error;

  const title = body.title?.trim() ?? "";
  if (!title) return NextResponse.json({ error: "Title is required" }, { status: 400 });
  if (title.length > 200) return NextResponse.json({ error: "Title is too long" }, { status: 400 });

  const classNumber = parseClassNumber(body.classNumber);
  if (classNumber === "invalid") return NextResponse.json({ error: "Class number must be a whole number" }, { status: 400 });
  const publishAt = parsePublishAt(body.publishAt);
  if (publishAt === "invalid") return NextResponse.json({ error: "Invalid publish date" }, { status: 400 });

  const verified = await verifyUploadedPdf(check.classroom.id, body.key ?? "");
  if ("error" in verified) return NextResponse.json({ error: verified.error }, { status: 400 });

  const now = new Date().toISOString();
  const note = await createNote({
    classroomId: check.classroom.id,
    title,
    classNumber,
    fileKey: body.key!,
    fileName: (body.fileName?.trim() || `${title}.pdf`).slice(0, 200),
    fileSize: verified.size,
    publishAt,
    hidden: false,
    uploadedBy: check.user.id,
    createdAt: now,
    updatedAt: now,
  });
  return NextResponse.json({ note: toPublicNote(note) }, { status: 201 });
}
