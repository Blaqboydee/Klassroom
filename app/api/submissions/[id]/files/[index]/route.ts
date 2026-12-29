import { NextRequest, NextResponse } from "next/server";
import { requireSubmissionViewer } from "../../../../../../lib/submissionAccess";
import { signedDownloadUrl } from "../../../../../../lib/storage";
import { extensionOf, INLINE_EXTENSIONS } from "../../../../../../lib/fileTypes";

// GET /api/submissions/:id/files/:index[?download=1] — open or download one attached file.
// Images and PDFs open in the browser; everything else (HTML, SVG, code, Office files…)
// always downloads, served as a generic binary so nothing can run from it.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; index: string }> }) {
  const { id, index } = await params;
  const check = await requireSubmissionViewer(req, id);
  if (check.error) return check.error;

  const file = check.submission.files?.[Number(index)];
  if (!file || !/^\d+$/.test(index)) return NextResponse.json({ error: "File not found" }, { status: 404 });

  const canInline = INLINE_EXTENSIONS.has(extensionOf(file.name));
  const inline = canInline && new URL(req.url).searchParams.get("download") !== "1";
  const url = await signedDownloadUrl(file.key, file.name, inline, 300, canInline ? undefined : "application/octet-stream");
  const res = NextResponse.redirect(url, 302);
  res.headers.set("Cache-Control", "private, no-store");
  return res;
}
