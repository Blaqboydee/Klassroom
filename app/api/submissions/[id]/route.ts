import { NextRequest, NextResponse } from "next/server";
import { findSubmissionById, updateSubmission, deleteSubmission, findAssignmentById, findClassroomById, findUserById } from "../../../../lib/db";
import { sendGradedEmail } from "../../../../lib/email";
import { requireUser } from "../../../../lib/auth";
import { linkError } from "../../../../lib/validation";
import { submissionTypeOf } from "../../../../lib/fileTypes";
import { isAfterDue } from "../../../../lib/streak";
import { attachmentRuleError, resolveSubmissionFiles, toPublicSubmission } from "../../../../lib/submissionFiles";
import { deleteObjects, storageConfigured } from "../../../../lib/storage";

// PATCH /api/submissions/[id]
//   Student (owner) editing:  body = { link?: string | null; files?: [{ key, name }] }
//     Omitted fields stay as they are. `files` is the complete new list: { existing: i }
//     for files to keep plus { key, name } for fresh uploads; anything left out is deleted.
//   Instructor (classroom owner) grading: body = { grade?: string; feedback?: string }
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const check = await requireUser(req);
  if (check.error) return check.error;
  const { user } = check;

  const { id } = await params;
  const body = await req.json().catch(() => ({})) as { link?: string | null; files?: unknown; grade?: string; feedback?: string };

  const existing = await findSubmissionById(id);
  if (!existing) return NextResponse.json({ error: "Submission not found" }, { status: 404 });

  if (user.role === "student") {
    if (existing.studentId !== user.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const assignment = await findAssignmentById(existing.assignmentId);
    if (!assignment) return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
    if (body.link === undefined && body.files === undefined) {
      return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
    }

    // Link: undefined = keep, "" or null = remove, string = replace.
    let nextLink = existing.link ?? "";
    if (body.link !== undefined) {
      nextLink = typeof body.link === "string" ? body.link.trim() : "";
      if (nextLink) {
        const badLink = linkError(nextLink);
        if (badLink) return NextResponse.json({ error: badLink }, { status: 400 });
      }
    }

    const currentFiles = existing.files ?? [];
    const nextFiles = body.files === undefined
      ? currentFiles
      : await resolveSubmissionFiles(assignment, user.id, body.files, currentFiles);
    if ("error" in nextFiles) return NextResponse.json({ error: nextFiles.error }, { status: 400 });

    const ruleError = attachmentRuleError(submissionTypeOf(assignment), Boolean(nextLink), nextFiles.length);
    if (ruleError) return NextResponse.json({ error: ruleError }, { status: 400 });

    // Edits keep the original submitted time and on-time/late status, but leave a
    // visible trail: when it last changed, whether that was after the due date,
    // and whether it changed after being graded.
    const now = new Date();
    const updated = await updateSubmission(id, {
      link: nextLink ? nextLink : null,
      files: nextFiles,
      lastEditedAt: now.toISOString(),
      ...(isAfterDue(assignment.dueDate, now) ? { lateEditedAt: now.toISOString() } : {}),
      ...(existing.grade || existing.feedback ? { editedAfterGradingAt: now.toISOString() } : {}),
    });
    // Files the student dropped are deleted from storage.
    const keep = new Set(nextFiles.map((f) => f.key));
    const dropped = currentFiles.filter((f) => !keep.has(f.key)).map((f) => f.key);
    if (dropped.length > 0 && storageConfigured()) await deleteObjects(dropped);
    return NextResponse.json({ submission: updated ? toPublicSubmission(updated) : null });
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
    gradedAt: new Date().toISOString(),
    editedAfterGradingAt: null, // the instructor has now looked at the current version
  });

  // Fire-and-forget: email the student if they opted in and a grade was set
  if (body.grade !== undefined) {
    findUserById(existing.studentId)
      .then((student) => {
        if (student) return sendGradedEmail(student, classroom, assignment, body.grade!, body.feedback);
      })
      .catch(() => { /* non-fatal */ });
  }

  return NextResponse.json({ submission: updated ? toPublicSubmission(updated) : null });
}

// DELETE /api/submissions/[id] — a student deletes their own submission (and its files)
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const check = await requireUser(req);
  if (check.error) return check.error;

  const { id } = await params;
  const existing = await findSubmissionById(id);
  if (!existing) return NextResponse.json({ error: "Submission not found" }, { status: 404 });
  if (existing.studentId !== check.user.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  await deleteSubmission(id);
  const keys = (existing.files ?? []).map((f) => f.key);
  if (keys.length > 0 && storageConfigured()) await deleteObjects(keys);

  // No streak write: streaks are derived on read from submissions (see lib/streak.ts).
  return NextResponse.json({ ok: true });
}
