import { NextRequest, NextResponse } from "next/server";
import { findClassroomByCode, addMemberToClassroom } from "../../../../lib/db";
import { requireStudent, classroomForViewer } from "../../../../lib/auth";

// POST /api/classrooms/join — the signed-in student joins a classroom by code
export async function POST(req: NextRequest) {
  const check = await requireStudent(req);
  if (check.error) return check.error;
  const { user } = check;

  const body = await req.json().catch(() => ({}));
  const { code } = body as { code?: string };
  if (!code?.trim()) {
    return NextResponse.json({ error: "code is required" }, { status: 400 });
  }

  const classroom = await findClassroomByCode(code.trim());
  if (!classroom) {
    return NextResponse.json({ error: "No classroom found with that code" }, { status: 404 });
  }

  const updated = classroom.memberIds.includes(user.id)
    ? classroom
    : (await addMemberToClassroom(classroom.id, user.id)) ?? classroom;
  return NextResponse.json({ classroom: classroomForViewer(user, updated) });
}
