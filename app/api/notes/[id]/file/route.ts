import { NextRequest, NextResponse } from "next/server";
import { findNoteById } from "../../../../../lib/db";
import { requireClassroomAccess } from "../../../../../lib/auth";
import { signedDownloadUrl } from "../../../../../lib/storage";
import { isPublished } from "../../../../../lib/notes";

// GET /api/notes/:id/file[?download=1] — open (or download) the PDF.
// Checks access, then redirects to a signed R2 link that expires in 5 minutes,
// so the file itself is never publicly reachable and links can't be passed around for long.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const note = await findNoteById(id);
  if (!note) return NextResponse.json({ error: "Note not found" }, { status: 404 });

  const check = await requireClassroomAccess(req, note.classroomId);
  if (check.error) return check.error;
  // Students can't open scheduled or hidden notes, even with the id.
  if (check.user.role === "student" && !isPublished(note)) {
    return NextResponse.json({ error: "Note not found" }, { status: 404 });
  }

  const download = new URL(req.url).searchParams.get("download") === "1";
  const url = await signedDownloadUrl(note.fileKey, note.fileName, !download);
  const res = NextResponse.redirect(url, 302);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
