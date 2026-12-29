import { NextRequest, NextResponse } from "next/server";
import { findChallengeById, updateChallenge, findChallengeSubmissions } from "../../../../lib/db";
import { requireClassroomAccess, requireClassroomOwner } from "../../../../lib/auth";

// GET /api/challenges/[id] — challenge + submissions.
// Admins (owner) see every submission; students see only their own, so nobody
// can copy a classmate's link during a live challenge.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const challenge = await findChallengeById(id);
  if (!challenge) return NextResponse.json({ error: "Challenge not found" }, { status: 404 });

  const check = await requireClassroomAccess(req, challenge.classroomId);
  if (check.error) return check.error;

  const all = await findChallengeSubmissions(id);
  const submissions = check.user.role === "admin" ? all : all.filter((s) => s.studentId === check.user.id);
  return NextResponse.json({ challenge, submissions });
}

// PATCH /api/challenges/[id] — owner closes the challenge and/or declares a winner
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const challenge = await findChallengeById(id);
  if (!challenge) return NextResponse.json({ error: "Challenge not found" }, { status: 404 });

  const check = await requireClassroomOwner(req, challenge.classroomId);
  if (check.error) return check.error;

  const body = await req.json().catch(() => ({})) as { status?: "closed"; winnerId?: string };

  const updates: Record<string, unknown> = {};
  if (body.status === "closed") {
    updates.status = "closed";
    updates.closedAt = new Date().toISOString();
  }
  if (body.winnerId) {
    // The winner must be someone who actually submitted; take their name from the record.
    const winner = (await findChallengeSubmissions(id)).find((s) => s.studentId === body.winnerId);
    if (!winner) return NextResponse.json({ error: "Winner must be a student who submitted" }, { status: 400 });
    updates.winnerId = winner.studentId;
    updates.winnerName = winner.studentName;
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const updated = await updateChallenge(id, updates as Parameters<typeof updateChallenge>[1]);
  if (!updated) return NextResponse.json({ error: "Challenge not found" }, { status: 404 });
  return NextResponse.json({ challenge: updated });
}
