import { NextRequest, NextResponse } from "next/server";
import { findAssignmentsByClassroomIds, createAssignment, findUsersByIds } from "../../../lib/db";
import { sendNewAssignmentEmails } from "../../../lib/email";
import { requireUser, requireClassroomOwner, filterAccessibleClassroomIds } from "../../../lib/auth";
import { parseSubmissionSettings, ALL_FILE_CATEGORIES } from "../../../lib/fileTypes";

// GET /api/assignments?classroomId=… (repeatable) — assignments for classrooms
// the caller owns (admin) or is enrolled in (student). Others are silently dropped.
export async function GET(req: NextRequest) {
  const check = await requireUser(req);
  if (check.error) return check.error;

  const requested = new URL(req.url).searchParams.getAll("classroomId");
  const classroomIds = await filterAccessibleClassroomIds(check.user, requested);
  if (classroomIds.length === 0) return NextResponse.json({ assignments: [] });

  const assignments = await findAssignmentsByClassroomIds(classroomIds);
  // Preserve the old single-classroom ordering (newest first).
  if (requested.length === 1) assignments.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return NextResponse.json({ assignments });
}

// POST /api/assignments — create an assignment (classroom owner only)
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { title, description, dueDate, classroomId } = body as {
    title?: string;
    description?: string;
    dueDate?: string;
    classroomId?: string;
  };
  const settings = parseSubmissionSettings(body as { submissionType?: unknown; fileTypes?: unknown });
  if ("error" in settings) return NextResponse.json({ error: settings.error }, { status: 400 });
  const submissionType = settings.submissionType ?? "link";

  if (!title || !dueDate || !classroomId) {
    return NextResponse.json({ error: "title, dueDate, and classroomId are required" }, { status: 400 });
  }

  const check = await requireClassroomOwner(req, classroomId);
  if (check.error) return check.error;
  const { classroom } = check;

  const assignment = await createAssignment({
    classroomId,
    title,
    description: description ?? "",
    dueDate,
    createdAt: new Date().toISOString(),
    submissionType,
    ...(submissionType !== "link" ? { fileTypes: settings.fileTypes ?? ALL_FILE_CATEGORIES } : {}),
  });

  // Fire-and-forget: email enrolled students who opted in
  if (classroom.memberIds.length > 0) {
    findUsersByIds(classroom.memberIds)
      .then((students) => sendNewAssignmentEmails(students, classroom, assignment))
      .catch(() => { /* non-fatal */ });
  }

  return NextResponse.json({ assignment }, { status: 201 });
}
