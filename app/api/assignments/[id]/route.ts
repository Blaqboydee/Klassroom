import { NextRequest, NextResponse } from "next/server";
import { updateAssignment, deleteAssignment, deleteSubmissionsByAssignmentId, findAssignmentById } from "../../../../lib/db";
import { requireClassroomOwner } from "../../../../lib/auth";
import { parseSubmissionSettings } from "../../../../lib/fileTypes";
import { deletePrefix, storageConfigured } from "../../../../lib/storage";

// The caller must be the admin who owns the classroom this assignment belongs to.
async function verifyOwner(req: NextRequest, assignmentId: string) {
  const assignment = await findAssignmentById(assignmentId);
  if (!assignment) return { error: NextResponse.json({ error: "Assignment not found" }, { status: 404 }) };
  const check = await requireClassroomOwner(req, assignment.classroomId);
  if (check.error) return { error: check.error };
  return { assignment };
}

// PATCH /api/assignments/:id — update title, description, or dueDate
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const { title, description, dueDate } = body as { title?: string; description?: string; dueDate?: string };

  const check = await verifyOwner(req, id);
  if (check.error) return check.error;

  const settings = parseSubmissionSettings(body as { submissionType?: unknown; fileTypes?: unknown });
  if ("error" in settings) return NextResponse.json({ error: settings.error }, { status: 400 });

  if (!title?.trim() && !dueDate && !settings.submissionType && !settings.fileTypes && description === undefined) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  // Existing submissions are kept as they are; new settings apply to future submissions and edits.
  const patch: Parameters<typeof updateAssignment>[1] = { ...settings };
  if (title?.trim()) patch.title = title.trim();
  if (description !== undefined) patch.description = description;
  if (dueDate) patch.dueDate = dueDate;

  const assignment = await updateAssignment(id, patch);
  if (!assignment) return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
  return NextResponse.json({ assignment });
}

// DELETE /api/assignments/:id — delete an assignment and its submissions
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const check = await verifyOwner(req, id);
  if (check.error) return check.error;

  const deleted = await deleteAssignment(id);
  if (!deleted) return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
  await deleteSubmissionsByAssignmentId(id);
  // …and every file students uploaded for it.
  if (storageConfigured() && check.assignment) await deletePrefix(`submissions/${check.assignment.classroomId}/${id}/`);
  return NextResponse.json({ success: true });
}
