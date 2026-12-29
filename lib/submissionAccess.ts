// lib/submissionAccess.ts — who may open a submission's files (server-only).

import type { NextRequest } from "next/server";
import { NextResponse } from "next/server";
import { findSubmissionById, findAssignmentById, findClassroomById } from "./db";
import { requireUser } from "./auth";
import type { Submission } from "@/models/Submission";

/** The student who submitted it, or the instructor who owns the classroom. */
export async function requireSubmissionViewer(req: NextRequest, id: string): Promise<{ submission: Submission; error?: never } | { error: NextResponse }> {
  const check = await requireUser(req);
  if (check.error) return { error: check.error };
  const submission = await findSubmissionById(id);
  if (!submission) return { error: NextResponse.json({ error: "Submission not found" }, { status: 404 }) };
  if (check.user.role === "student") {
    if (submission.studentId !== check.user.id) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
    return { submission };
  }
  const assignment = await findAssignmentById(submission.assignmentId);
  const classroom = assignment ? await findClassroomById(assignment.classroomId) : null;
  if (!classroom || classroom.adminId !== check.user.id) return { error: NextResponse.json({ error: "Forbidden" }, { status: 403 }) };
  return { submission };
}
