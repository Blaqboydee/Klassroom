import { NextRequest, NextResponse } from "next/server";
import { findClassroomById, removeMemberFromClassroom } from "../../../../lib/db";
import { requireStudent } from "../../../../lib/auth";

// POST /api/classrooms/leave — the signed-in student leaves a classroom
export async function POST(req: NextRequest) {
  const check = await requireStudent(req);
  if (check.error) return check.error;

  const body = await req.json().catch(() => ({})) as { classroomId?: string };
  if (!body.classroomId) {
    return NextResponse.json({ error: "classroomId is required" }, { status: 400 });
  }

  const classroom = await findClassroomById(body.classroomId);
  if (!classroom) return NextResponse.json({ error: "Classroom not found" }, { status: 404 });

  await removeMemberFromClassroom(body.classroomId, check.user.id);
  return NextResponse.json({ ok: true });
}
