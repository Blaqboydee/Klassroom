"use client";

import { useMemo, useRef, useState } from "react";
import { DashShell } from "@/components/DashShell";
import { useSessionUser } from "@/lib/session-client";
import { useClassrooms } from "@/hooks/useClassrooms";
import { useNotes, uploadNotePdf, formatBytes, noteLabel } from "@/hooks/useNotes";
import type { PublicNote } from "@/models/Note";

const MAX_BYTES = 25 * 1024 * 1024;
const labelStyle: React.CSSProperties = { display: "block", fontSize: 14, fontWeight: 600, marginBottom: 6, color: "var(--color-ink)", opacity: 0.6, textTransform: "uppercase", letterSpacing: "0.06em" };

/** ISO → value for <input type="datetime-local"> in the user's own timezone. */
function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** "JS-Class21-HTML-Graphics-and-OOP.pdf" → { classNumber: 21, title: "JS HTML Graphics and OOP" } */
function guessFromFileName(name: string): { classNumber: string; title: string } {
  const base = name.replace(/\.pdf$/i, "");
  const m = base.match(/class[\s_-]*(\d{1,4})/i);
  const title = base.replace(/class[\s_-]*\d{1,4}/i, " ").replace(/[_-]+/g, " ").replace(/\s+/g, " ").trim();
  return { classNumber: m ? m[1] : "", title };
}

function status(n: PublicNote): { text: string; tone: "live" | "scheduled" | "hidden" } {
  if (n.hidden) return { text: "Hidden from students", tone: "hidden" };
  if (new Date(n.publishAt).getTime() > Date.now()) {
    return { text: `Students see it ${new Date(n.publishAt).toLocaleString(undefined, { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" })}`, tone: "scheduled" };
  }
  return { text: "Visible to students", tone: "live" };
}

const toneStyle = {
  live: { background: "rgba(13,148,136,0.1)", color: "var(--color-teal)" },
  scheduled: { background: "rgba(217,119,6,0.12)", color: "#b45309" },
  hidden: { background: "var(--color-paper-3, #eee)", color: "var(--color-ink-3)" },
};

export default function AdminNotesPage() {
  const { user } = useSessionUser("admin");
  const { classrooms, loading: classroomsLoading } = useClassrooms({ adminId: user?.id });
  const [pickedId, setPickedId] = useState<string | null>(null);
  const classroomId = pickedId ?? classrooms[0]?.id ?? null;
  const ids = useMemo(() => (classroomId ? [classroomId] : []), [classroomId]);
  const { notes, setNotes, loading } = useNotes(ids);

  // ── Upload form ──
  const fileRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [classNumber, setClassNumber] = useState("");
  const [when, setWhen] = useState<"now" | "later">("now");
  const [publishLocal, setPublishLocal] = useState("");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [justAdded, setJustAdded] = useState("");

  function pickFile(f: File | null) {
    setError("");
    if (!f) { setFile(null); return; }
    if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) { setError("Notes must be PDF files."); return; }
    if (f.size > MAX_BYTES) { setError("That PDF is over 25 MB."); return; }
    setFile(f);
    const guess = guessFromFileName(f.name);
    if (!title) setTitle(guess.title);
    if (!classNumber) setClassNumber(guess.classNumber);
  }

  async function handleUpload(e: React.FormEvent) {
    e.preventDefault();
    if (!file || !classroomId || !title.trim() || progress !== null) return;
    if (when === "later" && !publishLocal) { setError("Pick when students should see it."); return; }
    setError("");
    setJustAdded("");
    setProgress(0);
    try {
      const key = await uploadNotePdf(classroomId, file, setProgress);
      const res = await fetch("/api/notes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          classroomId, key, fileName: file.name, title: title.trim(),
          classNumber: classNumber === "" ? null : Number(classNumber),
          publishAt: when === "later" ? new Date(publishLocal).toISOString() : undefined,
        }),
      });
      const json = await res.json().catch(() => ({})) as { note?: PublicNote; error?: string };
      if (!res.ok || !json.note) throw new Error(json.error ?? "Couldn't save the note");
      setNotes((prev) => [json.note!, ...prev].sort(sortNotes));
      setJustAdded(json.note.title);
      setFile(null); setTitle(""); setClassNumber(""); setWhen("now"); setPublishLocal("");
      if (fileRef.current) fileRef.current.value = "";
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setProgress(null);
    }
  }

  // ── Row actions ──
  const [busyId, setBusyId] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; title: string; classNumber: string; publishLocal: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<PublicNote | null>(null);
  const replaceRef = useRef<HTMLInputElement>(null);
  const [replaceTarget, setReplaceTarget] = useState<PublicNote | null>(null);
  const [rowError, setRowError] = useState<{ id: string; msg: string } | null>(null);

  async function patch(id: string, body: Record<string, unknown>) {
    setBusyId(id);
    setRowError(null);
    try {
      const res = await fetch(`/api/notes/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({})) as { note?: PublicNote; error?: string };
      if (!res.ok || !json.note) throw new Error(json.error ?? "Couldn't update the note");
      setNotes((prev) => prev.map((n) => (n.id === id ? json.note! : n)).sort(sortNotes));
      return true;
    } catch (err) {
      setRowError({ id, msg: err instanceof Error ? err.message : "Update failed" });
      return false;
    } finally {
      setBusyId(null);
    }
  }

  async function saveEdit() {
    if (!editing) return;
    const ok = await patch(editing.id, {
      title: editing.title,
      classNumber: editing.classNumber === "" ? null : Number(editing.classNumber),
      publishAt: editing.publishLocal ? new Date(editing.publishLocal).toISOString() : undefined,
    });
    if (ok) setEditing(null);
  }

  async function replaceFile(f: File | null) {
    const target = replaceTarget;
    setReplaceTarget(null);
    if (replaceRef.current) replaceRef.current.value = "";
    if (!f || !target || !classroomId) return;
    if (f.size > MAX_BYTES) { setRowError({ id: target.id, msg: "That PDF is over 25 MB." }); return; }
    setBusyId(target.id);
    try {
      const key = await uploadNotePdf(classroomId, f);
      await patch(target.id, { key, fileName: f.name });
    } catch (err) {
      setRowError({ id: target.id, msg: err instanceof Error ? err.message : "Upload failed" });
      setBusyId(null);
    }
  }

  async function doDelete() {
    const n = confirmDelete;
    setConfirmDelete(null);
    if (!n) return;
    setBusyId(n.id);
    const res = await fetch(`/api/notes/${n.id}`, { method: "DELETE" }).catch(() => null);
    setBusyId(null);
    if (res?.ok) setNotes((prev) => prev.filter((x) => x.id !== n.id));
    else setRowError({ id: n.id, msg: "Couldn't delete the note" });
  }

  return (
    <DashShell role="admin">
      <div className="page-header">
        <h1 className="greeting">Class notes</h1>
        <p className="greeting-sub">Upload your notes as PDFs. Students in the class can read them on their dashboard.</p>
      </div>

      {classroomsLoading ? (
        <span className="skeleton h-10 w-64 block" />
      ) : classrooms.length === 0 ? (
        <p className="text-[14px] text-ink-3">Create a classroom on the Overview page first.</p>
      ) : (
        <>
          {classrooms.length > 1 && (
            <div style={{ marginBottom: 20 }}>
              <select className="form-input" style={{ maxWidth: 320 }} value={classroomId ?? ""} onChange={(e) => { setPickedId(e.target.value); setEditing(null); }}>
                {classrooms.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            </div>
          )}

          {/* Upload */}
          <div className="card" style={{ marginBottom: 32, padding: "24px 24px 20px" }}>
            <div className="section-label" style={{ marginTop: 0 }}>Upload a note</div>
            <form onSubmit={handleUpload}>
              <div style={{ marginBottom: 12 }}>
                <label style={labelStyle}>PDF file *</label>
                <input ref={fileRef} type="file" accept="application/pdf,.pdf" onChange={(e) => pickFile(e.target.files?.[0] ?? null)} disabled={progress !== null} />
                {file && <p style={{ margin: "6px 0 0", fontSize: 13, color: "var(--color-ink-3)" }}>{file.name} · {formatBytes(file.size)}</p>}
              </div>
              <div className="form-grid">
                <div>
                  <label style={labelStyle}>Title *</label>
                  <input className="form-input" placeholder="e.g. HTML Graphics and Object-Oriented JavaScript" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
                </div>
                <div>
                  <label style={labelStyle}>Class number</label>
                  <input className="form-input" type="number" min={0} placeholder="e.g. 21" value={classNumber} onChange={(e) => setClassNumber(e.target.value)} />
                </div>
              </div>
              <div style={{ marginTop: 12 }}>
                <label style={labelStyle}>When can students see it?</label>
                <div style={{ display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center", fontSize: 14 }}>
                  <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <input type="radio" name="when" checked={when === "now"} onChange={() => setWhen("now")} /> Right away
                  </label>
                  <label style={{ display: "flex", gap: 6, alignItems: "center" }}>
                    <input type="radio" name="when" checked={when === "later"} onChange={() => setWhen("later")} /> From a date
                  </label>
                  {when === "later" && (
                    <input className="form-input" type="datetime-local" style={{ maxWidth: 240 }} value={publishLocal} onChange={(e) => setPublishLocal(e.target.value)} />
                  )}
                </div>
              </div>
              {error && <p style={{ marginTop: 10, fontSize: 14, color: "#dc2626" }}>{error}</p>}
              {justAdded && <p style={{ marginTop: 10, fontSize: 14, color: "var(--color-teal)", fontWeight: 600 }}>“{justAdded}” added.</p>}
              <div className="form-actions">
                <button type="submit" className="btn-primary" disabled={!file || !title.trim() || progress !== null}>
                  {progress !== null ? `Uploading… ${Math.round(progress * 100)}%` : "Upload note"}
                </button>
              </div>
            </form>
          </div>

          {/* List */}
          <div className="section-label">Notes in this class</div>
          {loading ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {[0, 1].map((i) => <div key={i} className="skeleton" style={{ height: 64, borderRadius: 12 }} />)}
            </div>
          ) : notes.length === 0 ? (
            <p className="text-[14px] text-ink-3">No notes yet. Upload your first one above.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {notes.map((n) => {
                const st = status(n);
                const busy = busyId === n.id;
                const isEditing = editing?.id === n.id;
                return (
                  <div key={n.id} className="card" style={{ padding: "14px 16px", opacity: busy ? 0.6 : 1 }}>
                    {isEditing ? (
                      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
                        <div className="form-grid">
                          <div>
                            <label style={labelStyle}>Title</label>
                            <input className="form-input" value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} maxLength={200} />
                          </div>
                          <div>
                            <label style={labelStyle}>Class number</label>
                            <input className="form-input" type="number" min={0} value={editing.classNumber} onChange={(e) => setEditing({ ...editing, classNumber: e.target.value })} />
                          </div>
                        </div>
                        <div>
                          <label style={labelStyle}>Students see it from</label>
                          <input className="form-input" type="datetime-local" style={{ maxWidth: 240 }} value={editing.publishLocal} onChange={(e) => setEditing({ ...editing, publishLocal: e.target.value })} />
                        </div>
                        <div style={{ display: "flex", gap: 8 }}>
                          <button className="btn-primary" style={{ fontSize: 14 }} onClick={saveEdit} disabled={busy || !editing.title.trim()}>Save</button>
                          <button className="btn-secondary" style={{ fontSize: 14 }} onClick={() => setEditing(null)}>Cancel</button>
                        </div>
                      </div>
                    ) : (
                      <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
                        <div style={{ flex: "1 1 260px", minWidth: 0 }}>
                          <p style={{ margin: 0, fontWeight: 600, color: "var(--color-ink)", fontSize: 15 }}>{noteLabel(n)}</p>
                          <p style={{ margin: "4px 0 0", fontSize: 13, color: "var(--color-ink-3)", display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
                            <span style={{ ...toneStyle[st.tone], padding: "2px 8px", borderRadius: 999, fontWeight: 600, fontSize: 12 }}>{st.text}</span>
                            <span>{n.fileName} · {formatBytes(n.fileSize)}</span>
                          </p>
                        </div>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap", fontSize: 13 }}>
                          <a className="btn-secondary" href={`/api/notes/${n.id}/file`} target="_blank" rel="noopener noreferrer">Open</a>
                          <button className="btn-secondary" disabled={busy} onClick={() => patch(n.id, { hidden: !n.hidden })}>{n.hidden ? "Show" : "Hide"}</button>
                          <button className="btn-secondary" disabled={busy} onClick={() => setEditing({ id: n.id, title: n.title, classNumber: n.classNumber === null ? "" : String(n.classNumber), publishLocal: toLocalInput(n.publishAt) })}>Edit</button>
                          <button className="btn-secondary" disabled={busy} onClick={() => { setReplaceTarget(n); replaceRef.current?.click(); }}>Replace PDF</button>
                          <button className="btn-secondary" disabled={busy} style={{ color: "#dc2626" }} onClick={() => setConfirmDelete(n)}>Delete</button>
                        </div>
                      </div>
                    )}
                    {rowError?.id === n.id && <p style={{ margin: "8px 0 0", fontSize: 13, color: "#dc2626" }}>{rowError.msg}</p>}
                  </div>
                );
              })}
            </div>
          )}
          <input ref={replaceRef} type="file" accept="application/pdf,.pdf" style={{ display: "none" }} onChange={(e) => replaceFile(e.target.files?.[0] ?? null)} />
        </>
      )}

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,0.35)]" onClick={(e) => { if (e.target === e.currentTarget) setConfirmDelete(null); }}>
          <div className="bg-paper border border-border rounded-2xl shadow-xl w-full max-w-[380px] mx-4 p-6 flex flex-col gap-5">
            <div>
              <h2 className="font-serif text-[20px] text-ink leading-tight mb-1">Delete this note?</h2>
              <p className="text-[13px] text-ink-3">“{noteLabel(confirmDelete)}” and its PDF will be removed for everyone. To keep it but stop students seeing it, use Hide instead.</p>
            </div>
            <div className="flex gap-2 justify-end">
              <button className="px-4 py-2 rounded-lg border border-border text-ink-2 text-[14px] font-medium bg-paper-2 hover:bg-paper-3 transition-colors" onClick={() => setConfirmDelete(null)}>Cancel</button>
              <button className="btn-primary" style={{ background: "#dc2626", borderColor: "#dc2626", padding: "8px 18px", fontSize: 14 }} onClick={doDelete}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </DashShell>
  );
}

// Same order as the API: newest class number first, then newest publish date.
function sortNotes(a: PublicNote, b: PublicNote) {
  const ca = a.classNumber ?? -1, cb = b.classNumber ?? -1;
  if (ca !== cb) return cb - ca;
  return b.publishAt.localeCompare(a.publishAt);
}
