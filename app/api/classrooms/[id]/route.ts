import { NextRequest, NextResponse } from "next/server";
import { updateClassroom, deleteClassroomCascade, deleteNotesByClassroomId } from "../../../../lib/db";
import { deleteObjects, deletePrefix, storageConfigured } from "../../../../lib/storage";
import { requireClassroomOwner } from "../../../../lib/auth";

// PATCH /api/classrooms/:id — rename a classroom (owner only)
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const check = await requireClassroomOwner(req, id);
  if (check.error) return check.error;

  const body = await req.json().catch(() => ({}));
  const { name } = body as { name?: string };
  if (!name?.trim()) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }

  const classroom = await updateClassroom(id, { name: name.trim() });
  if (!classroom) return NextResponse.json({ error: "Classroom not found" }, { status: 404 });
  return NextResponse.json({ classroom });
}

// DELETE /api/classrooms/:id — delete a classroom and everything in it (owner only)
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const check = await requireClassroomOwner(req, id);
  if (check.error) return check.error;

  const deleted = await deleteClassroomCascade(id);
  if (!deleted) return NextResponse.json({ error: "Classroom not found" }, { status: 404 });
  // Class notes and their PDFs go with the classroom.
  const noteKeys = await deleteNotesByClassroomId(id);
  if (storageConfigured()) {
    if (noteKeys.length > 0) await deleteObjects(noteKeys);
    await deletePrefix(`submissions/${id}/`); // every student upload in this class
  }
  return NextResponse.json({ success: true });
}
