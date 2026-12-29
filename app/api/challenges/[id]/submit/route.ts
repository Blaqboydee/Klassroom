import { NextRequest, NextResponse } from "next/server";
import { findChallengeById, createChallengeSubmission, findChallengeSubmissionByStudent, findClassroomById } from "../../../../../lib/db";
import { requireStudent } from "../../../../../lib/auth";
import { linkError } from "../../../../../lib/validation";

// POST /api/challenges/[id]/submit — an enrolled student submits a solution link
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const check = await requireStudent(req);
  if (check.error) return check.error;
  const { user } = check;

  const { id } = await params;
  const body = await req.json().catch(() => ({})) as { link?: string };
  if (!body.link?.trim()) {
    return NextResponse.json({ error: "link is required" }, { status: 400 });
  }
  const badLink = linkError(body.link);
  if (badLink) return NextResponse.json({ error: badLink }, { status: 400 });

  const challenge = await findChallengeById(id);
  if (!challenge) return NextResponse.json({ error: "Challenge not found" }, { status: 404 });

  const classroom = await findClassroomById(challenge.classroomId);
  if (!classroom || !classroom.memberIds.includes(user.id)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (challenge.status === "closed") return NextResponse.json({ error: "Challenge is closed" }, { status: 409 });

  // Check time window
  const elapsed = (Date.now() - new Date(challenge.createdAt).getTime()) / 60000;
  if (elapsed > challenge.windowMinutes) {
    return NextResponse.json({ error: "Submission window has closed" }, { status: 409 });
  }

  // One submission per student
  const existing = await findChallengeSubmissionByStudent(id, user.id);
  if (existing) return NextResponse.json({ error: "You have already submitted" }, { status: 409 });

  const submission = await createChallengeSubmission({
    challengeId: id,
    studentId: user.id,
    studentName: user.name,
    link: body.link.trim(),
    submittedAt: new Date().toISOString(),
  });

  return NextResponse.json({ submission }, { status: 201 });
}
