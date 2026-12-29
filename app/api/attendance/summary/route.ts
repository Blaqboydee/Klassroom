import { NextRequest, NextResponse } from "next/server";
import { getStudentClassroomAttendance, getClassroomAttendance } from "../../../../lib/db";
import { requireUser, requireClassroomOwner } from "../../../../lib/auth";

// GET /api/attendance/summary — derive attendance stats on read (see lib/attendance.ts).
//   ?studentId=Y   → the signed-in student's own attendance in each of their classes
//   ?classroomId=X → every member's attendance in classroom X (owner only)
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const studentId = searchParams.get("studentId");
  const classroomId = searchParams.get("classroomId");

  if (classroomId) {
    const check = await requireClassroomOwner(req, classroomId);
    if (check.error) return check.error;
    return NextResponse.json({ summaries: await getClassroomAttendance(classroomId) });
  }
  if (studentId) {
    const check = await requireUser(req);
    if (check.error) return check.error;
    if (check.user.id !== studentId) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return NextResponse.json({ summaries: await getStudentClassroomAttendance(studentId) });
  }
  return NextResponse.json({ error: "studentId or classroomId is required" }, { status: 400 });
}
