import { NextRequest, NextResponse } from "next/server";
import { findUserByEmail, addMemberToClassroom, removeMemberFromClassroom } from "@/lib/db";
import { requireClassroomOwner } from "@/lib/auth";

// POST /api/classrooms/[id]/members — owner adds a student by email
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const check = await requireClassroomOwner(req, id);
  if (check.error) return check.error;

  const body = await req.json().catch(() => ({})) as { email?: string };
  if (!body.email?.trim()) {
    return NextResponse.json({ error: "email is required" }, { status: 400 });
  }

  const target = await findUserByEmail(body.email.trim());
  if (!target) return NextResponse.json({ error: "No account found with that email" }, { status: 404 });
  if (target.role !== "student") return NextResponse.json({ error: "That account is not a student" }, { status: 400 });

  const student = { id: target.id, name: target.name, email: target.email, role: target.role, phone: target.phone ?? "" };

  // Already a member — idempotent
  if (check.classroom.memberIds.includes(target.id)) {
    return NextResponse.json({ classroom: check.classroom, student });
  }

  const updated = await addMemberToClassroom(id, target.id);
  return NextResponse.json({ classroom: updated, student }, { status: 201 });
}

// DELETE /api/classrooms/[id]/members — owner removes a student (this class only)
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const check = await requireClassroomOwner(req, id);
  if (check.error) return check.error;

  const body = await req.json().catch(() => ({})) as { userId?: string };
  if (!body.userId) return NextResponse.json({ error: "userId is required" }, { status: 400 });

  const updated = await removeMemberFromClassroom(id, body.userId);
  if (!updated) return NextResponse.json({ error: "Classroom not found" }, { status: 404 });
  return NextResponse.json({ classroom: updated });
}
