import { NextRequest, NextResponse } from "next/server";
import { findSubmissions, createSubmission, findAssignmentById, findAssignmentsByClassroomIds, findClassroomById } from "../../../lib/db";
import { requireUser, requireStudent, filterAccessibleClassroomIds, accessibleClassrooms } from "../../../lib/auth";
import { linkError } from "../../../lib/validation";
import { submissionTypeOf } from "../../../lib/fileTypes";
import { attachmentRuleError, resolveSubmissionFiles, toPublicSubmission } from "../../../lib/submissionFiles";

// GET /api/submissions — filters: ?studentId=, ?assignmentId=, ?classroomId= (repeatable)
//   Students only ever get their own submissions.
//   Admins only ever get submissions to assignments in classrooms they own.
export async function GET(req: NextRequest) {
  const check = await requireUser(req);
  if (check.error) return check.error;
  const { user } = check;

  const { searchParams } = new URL(req.url);
  const assignmentId = searchParams.get("assignmentId") ?? undefined;
  const requestedClassroomIds = searchParams.getAll("classroomId");

  // Scope to classrooms the caller can see, narrowed by any requested classroomIds.
  const classroomIds = requestedClassroomIds.length > 0
    ? await filterAccessibleClassroomIds(user, requestedClassroomIds)
    : (await accessibleClassrooms(user)).map((c) => c.id);

  const assignments = await findAssignmentsByClassroomIds(classroomIds);
  let assignmentIds = assignments.map((a) => a.id);
  if (assignmentId) assignmentIds = assignmentIds.filter((id) => id === assignmentId);
  if (assignmentIds.length === 0) return NextResponse.json({ submissions: [] });

  const studentId = user.role === "student" ? user.id : (searchParams.get("studentId") ?? undefined);
  const submissions = await findSubmissions({ studentId, assignmentIds });
  return NextResponse.json({ submissions: submissions.map(toPublicSubmission) });
}

// POST /api/submissions — a student submits an assignment in a class they're enrolled in.
// Body: { assignmentId, link?, files?: [{ key, name }] } — files come from /api/submissions/upload-url.
export async function POST(req: NextRequest) {
  const check = await requireStudent(req);
  if (check.error) return check.error;
  const studentId = check.user.id;

  const body = await req.json().catch(() => ({}));
  const { assignmentId, link, files } = body as { assignmentId?: string; link?: string; files?: unknown };

  if (!assignmentId) {
    return NextResponse.json({ error: "assignmentId is required" }, { status: 400 });
  }

  const assignment = await findAssignmentById(assignmentId);
  if (!assignment) return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
  const classroom = await findClassroomById(assignment.classroomId);
  if (!classroom || !classroom.memberIds.includes(studentId)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const existing = await findSubmissions({ studentId, assignmentId });
  if (existing.length > 0) {
    return NextResponse.json({ error: "You've already submitted this assignment — edit your submission instead" }, { status: 409 });
  }

  const trimmedLink = typeof link === "string" ? link.trim() : "";
  if (trimmedLink) {
    const badLink = linkError(trimmedLink);
    if (badLink) return NextResponse.json({ error: badLink }, { status: 400 });
  }

  const resolved = files === undefined ? [] : await resolveSubmissionFiles(assignment, studentId, files);
  if ("error" in resolved) return NextResponse.json({ error: resolved.error }, { status: 400 });

  const ruleError = attachmentRuleError(submissionTypeOf(assignment), Boolean(trimmedLink), resolved.length);
  if (ruleError) return NextResponse.json({ error: ruleError }, { status: 400 });

  const submittedAt = new Date().toISOString();

  // Late only after end-of-day (23:59:59 UTC) on the due date
  const dueEnd = new Date(assignment.dueDate);
  dueEnd.setUTCHours(23, 59, 59, 999);
  const isLate = new Date(submittedAt) > dueEnd;

  const submission = await createSubmission({
    studentId,
    assignmentId,
    ...(trimmedLink ? { link: trimmedLink } : {}),
    ...(resolved.length > 0 ? { files: resolved } : {}),
    submittedAt,
    isLate,
  });

  // No streak write: streaks are derived on read from submissions (see lib/streak.ts).
  return NextResponse.json({ submission: toPublicSubmission(submission) }, { status: 201 });
}
