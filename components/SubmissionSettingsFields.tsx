"use client";

import { ALL_FILE_CATEGORIES, FILE_CATEGORIES, type FileCategory, type SubmissionType } from "@/lib/fileTypes";

const TYPE_OPTIONS: { value: SubmissionType; label: string; hint: string }[] = [
  { value: "link", label: "A link", hint: "GitHub, a live site, Google Drive, Figma…" },
  { value: "file", label: "Files", hint: "Upload images, documents, code or a zipped folder" },
  { value: "either", label: "Link or files", hint: "Students choose" },
];

/** "What do students hand in?" — used when creating and editing an assignment. */
export function SubmissionSettingsFields({ type, fileTypes, onChange, disabled }: {
  type: SubmissionType;
  fileTypes: FileCategory[];
  onChange: (next: { type: SubmissionType; fileTypes: FileCategory[] }) => void;
  disabled?: boolean;
}) {
  const toggle = (c: FileCategory) => {
    const next = fileTypes.includes(c) ? fileTypes.filter((x) => x !== c) : [...fileTypes, c];
    onChange({ type, fileTypes: next });
  };
  return (
    <div className="flex flex-col gap-2">
      <label className="text-[11px] text-ink-3 font-medium uppercase tracking-wide pl-0.5">Students submit</label>
      <div className="flex gap-2 flex-wrap">
        {TYPE_OPTIONS.map((o) => (
          <button
            key={o.value}
            type="button"
            disabled={disabled}
            title={o.hint}
            onClick={() => onChange({ type: o.value, fileTypes })}
            className="text-[13px] px-3 py-1.5 rounded-lg border transition-colors"
            style={{
              borderColor: type === o.value ? "var(--color-teal)" : "var(--color-border)",
              background: type === o.value ? "rgba(13,148,136,0.08)" : "var(--color-paper-2)",
              color: type === o.value ? "var(--color-teal)" : "var(--color-ink-2)",
              fontWeight: type === o.value ? 600 : 400,
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
      {type !== "link" && (
        <div className="flex flex-col gap-1.5 mt-1">
          <span className="text-[12px] text-ink-3">Allowed file types</span>
          <div className="flex flex-col gap-1">
            {ALL_FILE_CATEGORIES.map((c) => (
              <label key={c} className="flex items-start gap-2 text-[13px] text-ink-2" style={{ cursor: disabled ? "default" : "pointer" }}>
                <input type="checkbox" checked={fileTypes.includes(c)} onChange={() => toggle(c)} disabled={disabled} style={{ marginTop: 3 }} />
                <span><strong style={{ fontWeight: 600 }}>{FILE_CATEGORIES[c].label}</strong> <span className="text-ink-3">· {FILE_CATEGORIES[c].hint}</span></span>
              </label>
            ))}
          </div>
          {fileTypes.length === 0 && <span className="text-[12px] text-red">Pick at least one file type.</span>}
          <span className="text-[11px] text-ink-3">Up to 5 files per submission, 25 MB each.</span>
        </div>
      )}
    </div>
  );
}
