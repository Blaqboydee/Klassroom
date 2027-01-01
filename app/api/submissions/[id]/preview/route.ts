import { NextRequest, NextResponse } from "next/server";
import { requireSubmissionViewer } from "../../../../../lib/submissionAccess";
import { readObjectText, signedDownloadUrl } from "../../../../../lib/storage";
import { extensionOf, IMAGE_EXTENSIONS } from "../../../../../lib/fileTypes";
import { injectPreviewShim } from "../../../../../lib/previewShim";
import type { SubmissionFile } from "@/models/Submission";

const MAX_TEXT_BYTES = 2 * 1024 * 1024; // per HTML/CSS/JS file

/** "./css/Style.css?v=2" → "style.css" */
function baseName(ref: string): string {
  const clean = ref.split(/[?#]/)[0];
  let name = clean.slice(clean.lastIndexOf("/") + 1);
  try { name = decodeURIComponent(name); } catch { /* keep raw */ }
  return name.toLowerCase();
}

function attr(tag: string, name: string): string | null {
  const m = tag.match(new RegExp(`\\b${name}\\s*=\\s*(["'])(.*?)\\1`, "i")) ?? tag.match(new RegExp(`\\b${name}\\s*=\\s*([^\\s>]+)`, "i"));
  return m ? (m[2] ?? m[1]) : null;
}

// GET /api/submissions/:id/preview[?page=<file index>] — build a single self-contained
// HTML document from an HTML/CSS/JS submission, for the grading view.
// Linked .css/.js files are inlined; images point at short-lived signed URLs.
// The result is returned as JSON and must only be rendered in a sandboxed iframe
// (no allow-same-origin), so student scripts can't touch Klassroom.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const check = await requireSubmissionViewer(req, id);
  if (check.error) return check.error;

  const files = check.submission.files ?? [];
  const pages = files.map((f, index) => ({ index, name: f.name })).filter((p) => ["html", "htm"].includes(extensionOf(p.name)));
  if (pages.length === 0) return NextResponse.json({ error: "This submission has no HTML file to preview" }, { status: 404 });

  const requested = Number(new URL(req.url).searchParams.get("page"));
  const entry = pages.find((p) => p.index === requested)
    ?? pages.find((p) => baseName(p.name) === "index.html")
    ?? pages[0];

  const byName = new Map<string, SubmissionFile>();
  for (const f of files) byName.set(baseName(f.name), f);

  let html = await readObjectText(files[entry.index].key, MAX_TEXT_BYTES);
  if (html === null) return NextResponse.json({ error: "Couldn't read the HTML file (it may be over 2 MB)" }, { status: 422 });

  const textCache = new Map<string, string | null>();
  const textOf = async (f: SubmissionFile) => {
    if (!textCache.has(f.key)) textCache.set(f.key, await readObjectText(f.key, MAX_TEXT_BYTES));
    return textCache.get(f.key) ?? null;
  };
  const urlCache = new Map<string, string>();
  const imageUrl = async (ref: string): Promise<string | null> => {
    const f = byName.get(baseName(ref));
    if (!f || !IMAGE_EXTENSIONS.has(extensionOf(f.name))) return null;
    if (!urlCache.has(f.key)) urlCache.set(f.key, await signedDownloadUrl(f.key, f.name, true, 1800));
    return urlCache.get(f.key)!;
  };
  const replaceAsync = async (input: string, re: RegExp, fn: (...m: string[]) => Promise<string>) => {
    const parts: Promise<string>[] = [];
    input.replace(re, (...m) => { parts.push(fn(...(m as string[]))); return ""; });
    const done = await Promise.all(parts);
    let i = 0;
    return input.replace(re, () => done[i++]);
  };

  // 1. <link rel="stylesheet" href="style.css"> → <style>…</style>
  html = await replaceAsync(html, /<link\b[^>]*>/gi, async (tag) => {
    const href = attr(tag, "href");
    const rel = (attr(tag, "rel") ?? "").toLowerCase();
    const f = href ? byName.get(baseName(href)) : undefined;
    if (!f || !rel.includes("stylesheet") || extensionOf(f.name) !== "css") return tag;
    const css = await textOf(f);
    return css === null ? tag : `<style data-file="${f.name.replace(/"/g, "")}">\n${css.replace(/<\/style/gi, "<\\/style")}\n</style>`;
  });

  // 2. <script src="app.js"></script> → <script>…</script> (keeps type="module" etc.)
  html = await replaceAsync(html, /<script\b([^>]*?)\bsrc\s*=\s*(["'])([^"']+)\2([^>]*)>\s*<\/script>/gi, async (tag, pre, _q, src, post) => {
    const f = byName.get(baseName(src));
    if (!f || extensionOf(f.name) !== "js") return tag;
    const js = await textOf(f);
    return js === null ? tag : `<script${pre}${post}>\n${js.replace(/<\/script/gi, "<\\/script")}\n</script>`;
  });

  // 3. Images referenced by src/href/poster and CSS url(...) → signed URLs
  html = await replaceAsync(html, /\b(src|href|poster)\s*=\s*(["'])([^"']+)\2/gi, async (whole, name, q, ref) => {
    const url = await imageUrl(ref);
    return url ? `${name}=${q}${url}${q}` : whole;
  });
  html = await replaceAsync(html, /url\(\s*(["']?)([^"')]+)\1\s*\)/gi, async (whole, q, ref) => {
    const url = await imageUrl(ref);
    return url ? `url(${q}${url}${q})` : whole;
  });

  // 4. Working (in-memory) localStorage/sessionStorage — the sandbox denies the real ones.
  html = injectPreviewShim(html);

  return NextResponse.json(
    { html, entry: entry.name, pages },
    { headers: { "Cache-Control": "private, no-store" } },
  );
}
