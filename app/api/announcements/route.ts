import { NextRequest, NextResponse } from "next/server";
import { findAnnouncements, createAnnouncement, findUsersByIds, findClassrooms } from "../../../lib/db";
import { sendAnnouncementEmails, type AnnouncementRecipient } from "../../../lib/email";
import { requireUser, requireAdmin, filterAccessibleClassroomIds } from "../../../lib/auth";

// GET /api/announcements?classroomId=xxx&classroomId=yyy — only classrooms the caller can see
export async function GET(req: NextRequest) {
  const check = await requireUser(req);
  if (check.error) return check.error;

  const requested = new URL(req.url).searchParams.getAll("classroomId");
  const classroomIds = await filterAccessibleClassroomIds(check.user, requested);
  if (classroomIds.length === 0) return NextResponse.json({ announcements: [] });

  const announcements = await findAnnouncements({ classroomIds });
  return NextResponse.json({ announcements });
}

// POST /api/announcements — instructor posts to one or more of their own classrooms
export async function POST(req: NextRequest) {
  const check = await requireAdmin(req);
  if (check.error) return check.error;
  const { user } = check;

  const body = await req.json().catch(() => ({})) as {
    classroomId?: string;    // legacy single-class shape
    classroomIds?: string[]; // broadcast shape
    message?: string;
  };
  const { classroomId, classroomIds, message } = body;

  const ids = [...new Set(classroomIds ?? (classroomId ? [classroomId] : []))];
  if (ids.length === 0 || !message?.trim()) {
    return NextResponse.json({ error: "classroomIds and message are required" }, { status: 400 });
  }

  const owned = await findClassrooms({ adminId: user.id });
  const classrooms = owned.filter((c) => ids.includes(c.id));
  if (classrooms.length !== ids.length) {
    // Any id they don't own (or that doesn't exist) rejects the whole post.
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const createdAt = new Date().toISOString();
  const announcements = await Promise.all(
    classrooms.map((c) =>
      createAnnouncement({
        classroomId: c.id,
        authorId: user.id,
        authorName: user.name,
        message: message.trim(),
        createdAt,
      })
    )
  );

  // Fire-and-forget: email opted-in students, once each even if enrolled in
  // several of the selected classrooms.
  (async () => {
    const classNamesByStudent = new Map<string, string[]>();
    for (const c of classrooms) {
      for (const memberId of c.memberIds) {
        classNamesByStudent.set(memberId, [...(classNamesByStudent.get(memberId) ?? []), c.name]);
      }
    }
    if (classNamesByStudent.size === 0) return;
    const students = await findUsersByIds([...classNamesByStudent.keys()]);
    const recipients: AnnouncementRecipient[] = students.map((s) => ({
      email: s.email,
      name: s.name,
      emailOptIn: s.emailOptIn,
      classroomName: (classNamesByStudent.get(s.id) ?? []).join(" & "),
    }));
    await sendAnnouncementEmails(recipients, user.name, message.trim());
  })().catch(() => { /* non-fatal */ });

  return NextResponse.json({ announcements }, { status: 201 });
}
