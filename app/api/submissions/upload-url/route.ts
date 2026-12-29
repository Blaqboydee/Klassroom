import { NextRequest, NextResponse } from "next/server";
import { findAssignmentById, findClassroomById } from "../../../../lib/db";
import { requireStudent } from "../../../../lib/auth";
import { newObjectKey, signedUploadUrl, storageConfigured } from "../../../../lib/storage";
import {
  allowedContentType, extensionOf, fileCategoriesOf, submissionTypeOf, MAX_SUBMISSION_FILE_BYTES,
} from "../../../../lib/fileTypes";
import { submissionPrefix } from "../../../../lib/submissionFiles";

// POST /api/submissions/upload-url — an enrolled student asks for a one-off URL to upload one file to.
// Body: { assignmentId, fileName, size }. Returns { key, uploadUrl, contentType }; the browser must
// PUT with exactly that Content-Type, then include { key, name } in its submission.
export async function POST(req: NextRequest) {
  const check = await requireStudent(req);
  if (check.error) return check.error;

  const body = await req.json().catch(() => ({})) as { assignmentId?: string; fileName?: string; size?: number };
  const assignment = body.assignmentId ? await findAssignmentById(body.assignmentId) : null;
  if (!assignment) return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
  const classroom = await findClassroomById(assignment.classroomId);
  if (!classroom || !classroom.memberIds.includes(check.user.id)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  if (!storageConfigured()) {
    return NextResponse.json({ error: "File uploads aren't set up on this server yet." }, { status: 503 });
  }
  if (submissionTypeOf(assignment) === "link") {
    return NextResponse.json({ error: "This assignment takes a link, not files" }, { status: 400 });
  }

  const fileName = body.fileName?.trim() ?? "";
  const contentType = allowedContentType(fileName, fileCategoriesOf(assignment));
  if (!contentType) {
    return NextResponse.json({ error: `“${fileName || "That file"}” isn't a file type this assignment accepts` }, { status: 400 });
  }
  const size = Number(body.size);
  if (!Number.isInteger(size) || size <= 0) return NextResponse.json({ error: "File size is required" }, { status: 400 });
  if (size > MAX_SUBMISSION_FILE_BYTES) return NextResponse.json({ error: `“${fileName}” is larger than 25 MB` }, { status: 400 });

  const key = newObjectKey(submissionPrefix(classroom.id, assignment.id, check.user.id), extensionOf(fileName));
  const uploadUrl = await signedUploadUrl(key, contentType, size);
  return NextResponse.json({ key, uploadUrl, contentType });
}
