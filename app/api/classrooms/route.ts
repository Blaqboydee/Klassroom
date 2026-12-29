import { NextRequest, NextResponse } from "next/server";
import { randomInt } from "crypto";
import { createClassroom, findClassroomByCode } from "../../../lib/db";
import { requireUser, requireAdmin, accessibleClassrooms, classroomForViewer } from "../../../lib/auth";

// 6-character uppercase join code (no ambiguous chars), from a CSPRNG.
function generateCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  for (let i = 0; i < 6; i++) code += chars[randomInt(chars.length)];
  return code;
}

// GET /api/classrooms           — classrooms the caller owns (admin) or has joined (student)
// GET /api/classrooms?code=X    — public lookup for the invite page: name + code only
export async function GET(req: NextRequest) {
  const code = new URL(req.url).searchParams.get("code");

  if (code) {
    const classroom = await findClassroomByCode(code.trim().toUpperCase());
    if (!classroom) return NextResponse.json({ classroom: null }, { status: 404 });
    return NextResponse.json({ classroom: { id: classroom.id, name: classroom.name, code: classroom.code } });
  }

  const check = await requireUser(req);
  if (check.error) return check.error;
  const classrooms = await accessibleClassrooms(check.user);
  return NextResponse.json({ classrooms: classrooms.map((c) => classroomForViewer(check.user, c)) });
}

// POST /api/classrooms — instructor creates a new classroom
export async function POST(req: NextRequest) {
  const check = await requireAdmin(req);
  if (check.error) return check.error;

  const body = await req.json().catch(() => ({}));
  const { name } = body as { name?: string };
  if (!name?.trim()) {
    return NextResponse.json({ error: "name is required" }, { status: 400 });
  }

  // Ensure code is unique (retry a few times — collision extremely unlikely)
  let code = generateCode();
  for (let i = 0; i < 4; i++) {
    const existing = await findClassroomByCode(code);
    if (!existing) break;
    code = generateCode();
  }

  const classroom = await createClassroom({
    name: name.trim(),
    code,
    adminId: check.user.id,
    memberIds: [],
    createdAt: new Date().toISOString(),
  });

  return NextResponse.json({ classroom }, { status: 201 });
}
