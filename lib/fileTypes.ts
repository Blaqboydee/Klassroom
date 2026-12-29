// lib/fileTypes.ts — which files an assignment can accept. Safe on client and server.

export type SubmissionType = "link" | "file" | "either";
export type FileCategory = "images" | "documents" | "code" | "design" | "archives";

export const MAX_SUBMISSION_FILES = 5;
export const MAX_SUBMISSION_FILE_BYTES = 25 * 1024 * 1024; // 25 MB

// extension → the Content-Type we store it with. The server picks the type from
// this list, never from the browser, so an upload can't claim to be something else.
export const FILE_CATEGORIES: Record<FileCategory, { label: string; hint: string; ext: Record<string, string> }> = {
  images: {
    label: "Images",
    hint: "PNG, JPG, WebP, GIF",
    ext: { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", webp: "image/webp", gif: "image/gif" },
  },
  documents: {
    label: "Documents",
    hint: "PDF, Word, PowerPoint, Excel, CSV, TXT",
    ext: {
      pdf: "application/pdf",
      doc: "application/msword",
      docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      ppt: "application/vnd.ms-powerpoint",
      pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      xls: "application/vnd.ms-excel",
      xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      csv: "text/csv",
      txt: "text/plain",
    },
  },
  code: {
    label: "Code",
    hint: "HTML, CSS, JS, JSON, Python, notebooks (.ipynb), SQL, Markdown",
    ext: {
      html: "text/html", htm: "text/html", css: "text/css", js: "text/javascript", json: "application/json",
      py: "text/x-python", ipynb: "application/x-ipynb+json", sql: "application/sql", md: "text/markdown",
    },
  },
  design: {
    label: "Design files",
    hint: "SVG, Photoshop, Illustrator, Figma, XD, Sketch",
    ext: {
      svg: "image/svg+xml", psd: "image/vnd.adobe.photoshop", ai: "application/postscript",
      fig: "application/octet-stream", xd: "application/octet-stream", sketch: "application/octet-stream",
    },
  },
  archives: {
    label: "ZIP folders",
    hint: "A whole project folder, zipped",
    ext: { zip: "application/zip" },
  },
};

export const ALL_FILE_CATEGORIES = Object.keys(FILE_CATEGORIES) as FileCategory[];

// Only these open in the browser; everything else downloads (HTML, SVG and
// friends could run scripts if opened directly).
export const INLINE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "gif", "pdf"]);
export const IMAGE_EXTENSIONS = new Set(["png", "jpg", "jpeg", "webp", "gif"]);

export function extensionOf(fileName: string): string {
  const m = fileName.toLowerCase().match(/\.([a-z0-9]{1,10})$/);
  return m ? m[1] : "";
}

/** Content-Type for this file if the categories allow it, else null. */
export function allowedContentType(fileName: string, categories: FileCategory[]): string | null {
  const ext = extensionOf(fileName);
  for (const c of categories) {
    const type = FILE_CATEGORIES[c]?.ext[ext];
    if (type) return type;
  }
  return null;
}

/** Value for <input type="file" accept=…>. */
export function acceptAttribute(categories: FileCategory[]): string {
  return categories.flatMap((c) => Object.keys(FILE_CATEGORIES[c].ext).map((e) => `.${e}`)).join(",");
}

export function normalizeCategories(v: unknown): FileCategory[] {
  if (!Array.isArray(v)) return [];
  return [...new Set(v.filter((c): c is FileCategory => typeof c === "string" && c in FILE_CATEGORIES))];
}

/** Assignments created before file submissions existed are link-only. */
export function submissionTypeOf(a: { submissionType?: SubmissionType }): SubmissionType {
  return a.submissionType ?? "link";
}
export function fileCategoriesOf(a: { fileTypes?: FileCategory[] }): FileCategory[] {
  return a.fileTypes && a.fileTypes.length > 0 ? a.fileTypes : ALL_FILE_CATEGORIES;
}

/** Validate submission settings from a request body. Undefined fields mean "not provided". */
export function parseSubmissionSettings(body: { submissionType?: unknown; fileTypes?: unknown }):
  { submissionType?: SubmissionType; fileTypes?: FileCategory[] } | { error: string } {
  const out: { submissionType?: SubmissionType; fileTypes?: FileCategory[] } = {};
  if (body.submissionType !== undefined) {
    if (body.submissionType !== "link" && body.submissionType !== "file" && body.submissionType !== "either") {
      return { error: "submissionType must be link, file or either" };
    }
    out.submissionType = body.submissionType;
  }
  if (body.fileTypes !== undefined) {
    const cats = normalizeCategories(body.fileTypes);
    if (cats.length === 0) return { error: "Pick at least one file type" };
    out.fileTypes = cats;
  }
  return out;
}
