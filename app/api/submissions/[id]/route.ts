import { NextRequest, NextResponse } from "next/server";
import { findSubmissionById, updateSubmission, deleteSubmission, findAssignmentById, findClassroomById, findUserById } from "../../../../lib/db";
import { sendGradedEmail } from "../../../../lib/email";
import { requireUser } from "../../../../lib/auth";
import { linkError } from "../../../../lib/validation";

// PATCH /api/submissions/[id]
//   Student (owner) updating link:      body = { link: string }
//   Instructor (classroom owner) grading: body = { grade?: string; feedback?: string }
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const check = await requireUser(req);
  if (check.error) return check.error;
  const { user } = check;

  const { id } = await params;
  const body = await req.json().catch(() => ({})) as { link?: string; grade?: string; feedback?: string };

  const existing = await findSubmissionById(id);
  if (!existing) return NextResponse.json({ error: "Submission not found" }, { status: 404 });

  if (user.role === "student") {
    if (existing.studentId !== user.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    if (!body.link?.trim()) return NextResponse.json({ error: "link is required" }, { status: 400 });
    const badLink = linkError(body.link);
    if (badLink) return NextResponse.json({ error: badLink }, { status: 400 });
    const updated = await updateSubmission(id, { link: body.link.trim() });
    return NextResponse.json({ submission: updated });
  }

  // Admin grading — only for submissions in a classroom they own.
  const assignment = await findAssignmentById(existing.assignmentId);
  const classroom = assignment ? await findClassroomById(assignment.classroomId) : null;
  if (!assignment || !classroom || classroom.adminId !== user.id) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (body.grade === undefined && body.feedback === undefined) {
    return NextResponse.json({ error: "grade or feedback is required" }, { status: 400 });
  }

  const updated = await updateSubmission(id, {
    ...(body.grade !== undefined ? { grade: body.grade } : {}),
    ...(body.feedback !== undefined ? { feedback: body.feedback } : {}),
  });

  // Fire-and-forget: email the student if they opted in and a grade was set
  if (body.grade !== undefined) {
    findUserById(existing.studentId)
      .then((student) => {
        if (student) return sendGradedEmail(student, classroom, assignment, body.grade!, body.feedback);
      })
      .catch(() => { /* non-fatal */ });
  }

  return NextResponse.json({ submission: updated });
}

// DELETE /api/submissions/[id] — a student deletes their own submission
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const check = await requireUser(req);
  if (check.error) return check.error;

  const { id } = await params;
  const existing = await findSubmissionById(id);
  if (!existing) return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  if (existing.studentId !== check.user.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  await deleteSubmission(id);

  // No streak write: streaks are derived on read from submissions (see lib/streak.ts).
  return NextResponse.json({ ok: true });
}
