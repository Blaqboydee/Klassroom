import { NextRequest, NextResponse } from "next/server";
import { findAttendanceSessions, upsertAttendanceSession, findClassrooms } from "../../../lib/db";
import { requireAdmin, requireClassroomOwner } from "../../../lib/auth";
import type { AttendanceRecord, AttendanceStatus } from "@/models/Attendance";

const VALID_STATUSES: AttendanceStatus[] = ["present", "absent"];

// GET /api/attendance?classroomId=xxx&classroomId=yyy — roll calls for classrooms
// the caller owns. Ids they don't own are dropped, so one instructor can never
// read another's register. (Students see their own rate via /api/attendance/summary.)
export async function GET(req: NextRequest) {
  const check = await requireAdmin(req);
  if (check.error) return check.error;

  const requested = new URL(req.url).searchParams.getAll("classroomId");
  const owned = new Set((await findClassrooms({ adminId: check.user.id })).map((c) => c.id));
  const classroomIds = requested.filter((id) => owned.has(id));
  if (classroomIds.length === 0) {
    return NextResponse.json({ sessions: [] });
  }
  const sessions = await findAttendanceSessions({ classroomIds });
  return NextResponse.json({ sessions });
}

// POST /api/attendance — instructor saves the roll for one class day.
// Upserts on (classroomId, date): saving a date twice corrects it rather than
// creating a second session.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({})) as {
    classroomId?: string;
    date?: string;
    note?: string;
    records?: AttendanceRecord[];
  };
  const { classroomId, date, note, records } = body;

  if (!classroomId || !date || !Array.isArray(records)) {
    return NextResponse.json(
      { error: "classroomId, date, and records are required" },
      { status: 400 }
    );
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json({ error: "date must be an ISO date (YYYY-MM-DD)" }, { status: 400 });
  }

  const check = await requireClassroomOwner(req, classroomId);
  if (check.error) return check.error;
  const { classroom } = check;
  const adminId = check.user.id;

  // Only mark students actually on the roster, once each, with a known status.
  const members = new Set(classroom.memberIds);
  const seen = new Set<string>();
  const clean: AttendanceRecord[] = [];
  for (const r of records) {
    if (!members.has(r?.studentId) || seen.has(r.studentId)) continue;
    if (!VALID_STATUSES.includes(r.status)) {
      return NextResponse.json({ error: `Invalid status "${r.status}"` }, { status: 400 });
    }
    seen.add(r.studentId);
    clean.push({ studentId: r.studentId, status: r.status });
  }

  const session = await upsertAttendanceSession({
    classroomId,
    adminId,
    date,
    note: note?.trim() ?? "",
    records: clean,
  });

  return NextResponse.json({ session }, { status: 201 });
}
