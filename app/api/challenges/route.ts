import { NextRequest, NextResponse } from "next/server";
import { createChallenge, findChallenges, findUsersByIds } from "../../../lib/db";
import { sendChallengeEmail } from "../../../lib/email";
import { requireClassroomAccess, requireClassroomOwner } from "../../../lib/auth";

// GET /api/challenges?classroomId=xxx — challenges for a classroom the caller owns or is enrolled in
export async function GET(req: NextRequest) {
  const classroomId = new URL(req.url).searchParams.get("classroomId");
  if (!classroomId) return NextResponse.json({ challenges: [] });

  const check = await requireClassroomAccess(req, classroomId);
  if (check.error) return check.error;

  const challenges = await findChallenges({ classroomId });
  return NextResponse.json({ challenges });
}

// POST /api/challenges — classroom owner launches a challenge
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({})) as {
    classroomId?: string;
    title?: string;
    description?: string;
    windowMinutes?: number;
    prize?: string;
  };

  const { classroomId, title, description, windowMinutes, prize } = body;
  if (!classroomId || !title?.trim() || !windowMinutes) {
    return NextResponse.json({ error: "classroomId, title, and windowMinutes are required" }, { status: 400 });
  }

  const check = await requireClassroomOwner(req, classroomId);
  if (check.error) return check.error;
  const { classroom, user } = check;

  const challenge = await createChallenge({
    classroomId,
    adminId: user.id,
    title: title.trim(),
    description: description?.trim() ?? "",
    windowMinutes: Number(windowMinutes),
    prize: prize?.trim() ?? "",
    status: "active",
    createdAt: new Date().toISOString(),
  });

  // Fire-and-forget: email enrolled students who opted in
  if (classroom.memberIds.length > 0) {
    findUsersByIds(classroom.memberIds)
      .then((students) => sendChallengeEmail(students, classroom, challenge))
      .catch(() => { /* non-fatal */ });
  }

  return NextResponse.json({ challenge }, { status: 201 });
}
