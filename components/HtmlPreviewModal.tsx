"use client";

import { useEffect, useState } from "react";

type Preview = { html: string; entry: string; pages: { index: number; name: string }[] };

/**
 * Renders a student's HTML/CSS/JS submission. The page runs in a sandboxed iframe
 * WITHOUT allow-same-origin, so its scripts get an opaque origin and can't read
 * Klassroom's cookies, storage or page.
 */
export function HtmlPreviewModal({ submissionId, title, onClose }: { submissionId: string; title: string; onClose: () => void }) {
  const [page, setPage] = useState<number | null>(null);
  const [data, setData] = useState<Preview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let cancelled = false;
    const qs = page !== null ? `?page=${page}` : "";
    fetch(`/api/submissions/${submissionId}/preview${qs}`, { cache: "no-store" })
      .then(async (r) => {
        const json = await r.json().catch(() => ({}));
        if (cancelled) return;
        if (!r.ok) { setError((json as { error?: string }).error ?? "Couldn't build the preview"); setData(null); return; }
        setError(null);
        setData(json as Preview);
      })
      .catch(() => { if (!cancelled) setError("Couldn't build the preview"); });
    return () => { cancelled = true; };
  }, [submissionId, page, reloadKey]);

  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center bg-[rgba(0,0,0,0.5)]" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="bg-paper border border-border rounded-2xl shadow-xl flex flex-col" style={{ width: "min(1100px, 94vw)", height: "88vh" }}>
        <div className="flex items-center gap-3 px-4 py-3 border-b border-border flex-wrap">
          <div style={{ flex: 1, minWidth: 0 }}>
            <p className="font-serif text-[17px] text-ink leading-tight">Page preview</p>
            <p className="text-[12px] text-ink-3 truncate">{title}{data ? ` · ${data.entry}` : ""}</p>
          </div>
          {data && data.pages.length > 1 && (
            <select className="form-input" style={{ maxWidth: 220, padding: "6px 10px" }} value={page ?? data.pages.find((p) => p.name === data.entry)?.index ?? ""} onChange={(e) => setPage(Number(e.target.value))}>
              {data.pages.map((p) => <option key={p.index} value={p.index}>{p.name}</option>)}
            </select>
          )}
          <button className="copy-btn" style={{ padding: "6px 10px", fontSize: 13 }} onClick={() => setReloadKey((k) => k + 1)}>Reload</button>
          <button className="copy-btn" style={{ padding: "6px 10px", fontSize: 13 }} onClick={onClose}>Close</button>
        </div>
        <div style={{ flex: 1, background: "#fff", borderBottomLeftRadius: 16, borderBottomRightRadius: 16, overflow: "hidden" }}>
          {error ? (
            <p className="text-[14px] text-ink-3 p-6">{error}</p>
          ) : !data ? (
            <div className="p-6"><span className="skeleton h-6 w-48 block" /></div>
          ) : (
            <iframe
              key={reloadKey}
              title="Student page preview"
              sandbox="allow-scripts allow-modals allow-forms"
              srcDoc={data.html}
              style={{ width: "100%", height: "100%", border: 0, background: "#fff" }}
            />
          )}
        </div>
        <p className="text-[11px] text-ink-3 px-4 py-2">
          Built from the uploaded files: linked CSS/JS are inlined and images shown. localStorage works but starts empty
          and resets when you reload. Pages that load files not included in the upload may look different from the student&apos;s computer.
        </p>
      </div>
    </div>
  );
}
