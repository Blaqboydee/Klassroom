import { NextRequest, NextResponse } from "next/server";
import { findClassrooms, findUsersByIds } from "../../../lib/db";
import { requireAdmin } from "../../../lib/auth";

// GET /api/users — an instructor's students: everyone enrolled in at least one
// classroom they own. Never the whole user table. (The old ?role=student query
// is accepted and ignored — this only ever returns students.)
// Per-class streaks are derived separately via /api/streaks (see lib/streak.ts).
export async function GET(req: NextRequest) {
  const check = await requireAdmin(req);
  if (check.error) return check.error;

  const classrooms = await findClassrooms({ adminId: check.user.id });
  const memberIds = [...new Set(classrooms.flatMap((c) => c.memberIds))];
  const users = (await findUsersByIds(memberIds))
    .filter((u) => u.role === "student")
    .map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, phone: u.phone ?? "", emailOptIn: u.emailOptIn ?? false }));
  return NextResponse.json({ users });
}
