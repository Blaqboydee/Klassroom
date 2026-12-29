import { NextRequest, NextResponse } from "next/server";
import { deleteAnnouncement, findAnnouncementById } from "../../../../lib/db";
import { requireClassroomOwner } from "../../../../lib/auth";

// DELETE /api/announcements/[id] — the instructor who owns the classroom deletes an announcement
export async function DELETE(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const announcement = await findAnnouncementById(id);
  if (!announcement) return NextResponse.json({ error: "Announcement not found" }, { status: 404 });

  const check = await requireClassroomOwner(req, announcement.classroomId);
  if (check.error) return check.error;

  await deleteAnnouncement(id);
  return NextResponse.json({ ok: true });
}
