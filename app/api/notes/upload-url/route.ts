import { NextRequest, NextResponse } from "next/server";
import { requireClassroomOwner } from "../../../../lib/auth";
import { newObjectKey, signedUploadUrl, storageConfigured } from "../../../../lib/storage";
import { MAX_NOTE_BYTES, NOTE_CONTENT_TYPE, noteKeyPrefix } from "../../../../lib/notes";

// POST /api/notes/upload-url — classroom owner asks for a one-off URL to upload a PDF to.
// Body: { classroomId, contentType, size }. The browser then PUTs the file to `uploadUrl`
// and registers it with POST /api/notes using the returned `key`.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({})) as { classroomId?: string; contentType?: string; size?: number };

  const check = await requireClassroomOwner(req, body.classroomId);
  if (check.error) return check.error;

  if (!storageConfigured()) {
    return NextResponse.json({ error: "File uploads aren't set up on this server yet." }, { status: 503 });
  }
  if (body.contentType !== NOTE_CONTENT_TYPE) {
    return NextResponse.json({ error: "Notes must be PDF files" }, { status: 400 });
  }
  const size = Number(body.size);
  if (!Number.isInteger(size) || size <= 0) {
    return NextResponse.json({ error: "File size is required" }, { status: 400 });
  }
  if (size > MAX_NOTE_BYTES) {
    return NextResponse.json({ error: "File is larger than 25 MB" }, { status: 400 });
  }

  const key = newObjectKey(noteKeyPrefix(check.classroom.id), "pdf");
  const uploadUrl = await signedUploadUrl(key, NOTE_CONTENT_TYPE, size);
  return NextResponse.json({ key, uploadUrl });
}
