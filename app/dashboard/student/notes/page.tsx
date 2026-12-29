"use client";

import { useMemo } from "react";
import { DashShell } from "@/components/DashShell";
import { useSessionUser } from "@/lib/session-client";
import { useClassrooms } from "@/hooks/useClassrooms";
import { useNotes, formatBytes } from "@/hooks/useNotes";

export default function StudentNotesPage() {
  const { user } = useSessionUser("student");
  const { classrooms, loading: classroomsLoading } = useClassrooms({ memberId: user?.id });
  const ids = useMemo(() => classrooms.map((c) => c.id), [classrooms]);
  const { notes, loading } = useNotes(ids);

  const byClassroom = classrooms
    .map((c) => ({ classroom: c, notes: notes.filter((n) => n.classroomId === c.id) }))
    .filter((g) => g.notes.length > 0);
  const showClassNames = classrooms.length > 1;

  return (
    <DashShell role="student">
      <div className="page-header">
        <h1 className="greeting">Class notes</h1>
        <p className="greeting-sub">Notes your instructors have shared, newest class first</p>
      </div>

      {classroomsLoading || loading ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          {[0, 1, 2].map((i) => <div key={i} className="skeleton" style={{ height: 64, borderRadius: 12 }} />)}
        </div>
      ) : classrooms.length === 0 ? (
        <p className="text-[14px] text-ink-3">Join a class from <a href="/dashboard/student" className="underline">My assignments</a> to see its notes.</p>
      ) : byClassroom.length === 0 ? (
        <p className="text-[14px] text-ink-3">No notes yet. Your instructor&apos;s notes will show up here.</p>
      ) : (
        byClassroom.map(({ classroom, notes: list }) => (
          <section key={classroom.id} style={{ marginBottom: 28 }}>
            {showClassNames && <div className="section-label">{classroom.name}</div>}
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {list.map((n) => (
                <div key={n.id} className="card" style={{ padding: "14px 16px", display: "flex", alignItems: "center", gap: 14, flexWrap: "wrap" }}>
                  {n.classNumber !== null && (
                    <div style={{ minWidth: 56, textAlign: "center", padding: "6px 8px", borderRadius: 10, background: "rgba(13,148,136,0.08)", color: "var(--color-teal)" }}>
                      <div style={{ fontSize: 10, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}>Class</div>
                      <div style={{ fontSize: 20, fontWeight: 700, fontFamily: "var(--font-serif)", lineHeight: 1.1 }}>{n.classNumber}</div>
                    </div>
                  )}
                  <div style={{ flex: "1 1 220px", minWidth: 0 }}>
                    <p style={{ margin: 0, fontWeight: 600, color: "var(--color-ink)", fontSize: 15 }}>{n.title}</p>
                    <p style={{ margin: "3px 0 0", fontSize: 13, color: "var(--color-ink-3)" }}>
                      Shared {new Date(n.publishAt).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" })} · PDF · {formatBytes(n.fileSize)}
                    </p>
                  </div>
                  <div style={{ display: "flex", gap: 6, fontSize: 13 }}>
                    <a className="btn-primary" style={{ fontSize: 13, textDecoration: "none" }} href={`/api/notes/${n.id}/file`} target="_blank" rel="noopener noreferrer">Read</a>
                    <a className="btn-secondary" style={{ textDecoration: "none" }} href={`/api/notes/${n.id}/file?download=1`}>Download</a>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))
      )}
    </DashShell>
  );
}
