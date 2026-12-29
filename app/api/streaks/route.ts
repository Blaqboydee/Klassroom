import { NextRequest, NextResponse } from "next/server";
import { getStudentClassroomStreaks, getClassroomStreaks } from "../../../lib/db";
import { requireUser, requireClassroomAccess } from "../../../lib/auth";

// GET /api/streaks — derive streaks on read (see lib/streak.ts). Streaks are
// per-class: a (student, classroom) pair, never pooled across classes.
//   ?studentId=Y   → the signed-in student's own streak in each class
//   ?classroomId=X → every member's streak in classroom X (owner or enrolled student — it's the leaderboard)
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const studentId = searchParams.get("studentId");
  const classroomId = searchParams.get("classroomId");

  if (classroomId) {
    const check = await requireClassroomAccess(req, classroomId);
    if (check.error) return check.error;
    return NextResponse.json({ streaks: await getClassroomStreaks(classroomId) });
  }
  if (studentId) {
    const check = await requireUser(req);
    if (check.error) return check.error;
    if (check.user.id !== studentId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ streaks: await getStudentClassroomStreaks(studentId) });
  }
  return NextResponse.json({ error: "studentId or classroomId is required" }, { status: 400 });
}
