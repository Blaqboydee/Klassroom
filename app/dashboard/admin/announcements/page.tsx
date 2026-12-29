"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { useClassrooms } from "@/hooks/useClassrooms";
import { useAnnouncements } from "@/hooks/useAnnouncements";
import { useSessionUser, signOut } from "@/lib/session-client";
import { SUPPORT_ENABLED } from "@/lib/support";


export default function AdminAnnouncements() {
  const router = useRouter();
  const pathname = usePathname();
  const { user: currentUser } = useSessionUser("admin");


  const { classrooms, loading: classroomsLoading } = useClassrooms({ adminId: currentUser?.id });
  const { announcements, loading: announcementsLoading, posting, post: postAnnouncement, remove: removeAnnouncement } = useAnnouncements(
    { classroomIds: classrooms.map((c) => c.id) }
  );

  // null = untouched, so the first classroom stays preselected until the user changes it.
  const [selectedClassroomIds, setSelectedClassroomIds] = useState<string[] | null>(null);
  const selectedIds = selectedClassroomIds ?? (classrooms.length > 0 ? [classrooms[0].id] : []);
  const allSelected = classrooms.length > 0 && selectedIds.length === classrooms.length;

  function toggleClassroom(id: string) {
    setSelectedClassroomIds(
      selectedIds.includes(id) ? selectedIds.filter((x) => x !== id) : [...selectedIds, id]
    );
  }

  const [message, setMessage] = useState("");
  const [postedCount, setPostedCount] = useState(0);

  async function handlePost(e: React.FormEvent) {
    e.preventDefault();
    if (!message.trim() || selectedIds.length === 0 || !currentUser) return;
    const result = await postAnnouncement({
      classroomIds: selectedIds,
      authorId: currentUser.id,
      authorName: currentUser.name,
      message: message.trim(),
    });
    if (result) {
      setMessage("");
      setPostedCount(result.length);
      setTimeout(() => setPostedCount(0), 2500);
    }
  }

  const [navOpen, setNavOpen] = useState(false);
  const [showSignOutModal, setShowSignOutModal] = useState(false);

  function handleSignOut() {
    signOut(router);
  }

  return (
    <>
      {/* Nav */}
      <nav className="dash-nav">
        <Link href="/dashboard/admin" className="brand">Klass<span>room</span></Link>
        <div className="nav-links">
          <Link href="/dashboard/admin" className={`nav-link-dash${pathname === "/dashboard/admin" ? " active" : ""}`}>Overview</Link>
          <Link href="/dashboard/admin/assignments" className={`nav-link-dash${pathname === "/dashboard/admin/assignments" ? " active" : ""}`}>Assignments</Link>
          <Link href="/dashboard/admin/notes" className={`nav-link-dash${pathname?.startsWith("/dashboard/admin/notes") ? " active" : ""}`}>Notes</Link>
          <Link href="/dashboard/admin/attendance" className={`nav-link-dash${pathname === "/dashboard/admin/attendance" ? " active" : ""}`}>Attendance</Link>
          <Link href="/dashboard/admin/announcements" className={`nav-link-dash${pathname === "/dashboard/admin/announcements" ? " active" : ""}`}>Announcements</Link>
          <Link href="/dashboard/admin/challenges" className={`nav-link-dash${pathname === "/dashboard/admin/challenges" ? " active" : ""}`}>Challenges</Link>
          {SUPPORT_ENABLED && <Link href="/dashboard/admin/support" className={`nav-link-dash${pathname === "/dashboard/admin/support" ? " active" : ""}`}>Support</Link>}
          <Link href="/live" className={`nav-link-dash${pathname === "/live" ? " active" : ""}`}>Live board</Link>
          <button className="nav-signout" onClick={() => setShowSignOutModal(true)}>Sign out</button>
        </div>
        <button className="nav-burger" aria-label={navOpen ? "Close menu" : "Open menu"} onClick={() => setNavOpen((o) => !o)}>
          {navOpen
            ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
            : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/></svg>
          }
        </button>
      </nav>
      {navOpen && (
        <div className="nav-drawer">
          <Link href="/dashboard/admin" className={`nav-link-dash${pathname === "/dashboard/admin" ? " active" : ""}`} onClick={() => setNavOpen(false)}>Overview</Link>
          <Link href="/dashboard/admin/assignments" className={`nav-link-dash${pathname === "/dashboard/admin/assignments" ? " active" : ""}`} onClick={() => setNavOpen(false)}>Assignments</Link>
          <Link href="/dashboard/admin/notes" className={`nav-link-dash${pathname?.startsWith("/dashboard/admin/notes") ? " active" : ""}`} onClick={() => setNavOpen(false)}>Notes</Link>
          <Link href="/dashboard/admin/attendance" className={`nav-link-dash${pathname === "/dashboard/admin/attendance" ? " active" : ""}`} onClick={() => setNavOpen(false)}>Attendance</Link>
          <Link href="/dashboard/admin/announcements" className={`nav-link-dash${pathname === "/dashboard/admin/announcements" ? " active" : ""}`} onClick={() => setNavOpen(false)}>Announcements</Link>
          <Link href="/dashboard/admin/challenges" className={`nav-link-dash${pathname === "/dashboard/admin/challenges" ? " active" : ""}`} onClick={() => setNavOpen(false)}>Challenges</Link>
          {SUPPORT_ENABLED && <Link href="/dashboard/admin/support" className={`nav-link-dash${pathname === "/dashboard/admin/support" ? " active" : ""}`} onClick={() => setNavOpen(false)}>Support</Link>}
          <Link href="/live" className={`nav-link-dash${pathname === "/live" ? " active" : ""}`} onClick={() => setNavOpen(false)}>Live board</Link>
          <button className="nav-signout" onClick={() => { setNavOpen(false); setShowSignOutModal(true); }}>Sign out</button>
        </div>
      )}

      <main className="page">
        <div className="page-header">
          <h1 className="greeting">Announcements</h1>
          <p className="greeting-sub">Post messages to your classrooms</p>
        </div>

        {/* Compose */}
        <div className="section-label">New announcement</div>
        <div className="card" style={{ marginBottom: 16 }}>
          <div className="card-body">
            {classroomsLoading ? (
              <span className="skeleton h-9 w-full block rounded-lg mb-3" />
            ) : classrooms.length === 0 ? (
              <p className="text-[13px] text-ink-3 mb-2">
                <Link href="/dashboard/admin" className="underline">Create a classroom</Link> first.
              </p>
            ) : (
              <form onSubmit={handlePost}>
                {classrooms.length > 1 && (
                  <div className="mb-[10px]">
                    <div className="flex items-center justify-between mb-[6px]">
                      <span className="text-[13px] text-ink-3">Post to</span>
                      <button
                        type="button"
                        className="text-[13px] text-ink-3 underline"
                        onClick={() => setSelectedClassroomIds(allSelected ? [] : classrooms.map((c) => c.id))}
                      >
                        {allSelected ? "Clear all" : "Select all"}
                      </button>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {classrooms.map((c) => {
                        const checked = selectedIds.includes(c.id);
                        return (
                          <button
                            type="button"
                            key={c.id}
                            onClick={() => toggleClassroom(c.id)}
                            aria-pressed={checked}
                            className={`px-3 py-[6px] rounded-full border text-[13px] font-medium transition-colors ${
                              checked
                                ? "bg-ink text-paper border-ink"
                                : "bg-paper-2 text-ink-2 border-border hover:bg-paper-3"
                            }`}
                          >
                            {c.name} ({c.code})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
                <textarea
                  className="form-textarea"
                  placeholder="Write an announcement for your students…"
                  rows={3}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  disabled={posting || !currentUser}
                />
                <div className="form-actions">
                  {postedCount > 0 && (
                    <span className="success-msg">
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
                      Posted to {postedCount} {postedCount === 1 ? "class" : "classes"}
                    </span>
                  )}
                  <button className="create-btn" type="submit" disabled={posting || !message.trim() || selectedIds.length === 0 || !currentUser}>
                    {posting ? "Posting…" : selectedIds.length > 1 ? `Post to ${selectedIds.length} classes` : "Post"}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>

        {/* Feed */}
        <div className="section-label">Posted announcements</div>
        {announcementsLoading ? (
          <div className="flex flex-col gap-3">
            {[0, 1, 2].map((i) => (
              <div key={i} className="card" style={{ padding: 0 }}>
                <div className="card-body">
                  <span className="skeleton h-3 w-32 block mb-2" />
                  <span className="skeleton h-4 w-full block" />
                  <span className="skeleton h-4 w-3/4 block mt-1" />
                </div>
              </div>
            ))}
          </div>
        ) : announcements.length === 0 ? (
          <p className="text-[13px] text-ink-3 mt-2">No announcements yet.</p>
        ) : (
          <div className="flex flex-col gap-3">
            {announcements.map((a) => {
              const classroom = classrooms.find((c) => c.id === a.classroomId);
              return (
                <div key={a.id} className="card" style={{ padding: 0 }}>
                  <div className="card-body" style={{ display: "flex", gap: 12, alignItems: "flex-start" }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: "flex", alignItems: "center", gap: 6, marginBottom: 6, flexWrap: "wrap" }}>
                        {classroom && <span className="code-badge" style={{ fontSize: 14 }}>{classroom.name}</span>}
                        <span style={{ fontSize: 14, color: "var(--color-ink-3)", fontFamily: "var(--mono)" }}>
                          {new Date(a.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p style={{ margin: 0, fontSize: 14, color: "var(--color-ink)", lineHeight: 1.6, whiteSpace: "pre-wrap" }}>{a.message}</p>
                    </div>
                    <button
                      className="copy-btn"
                      title="Delete announcement"
                      style={{ color: "#dc2626", flexShrink: 0 }}
                      onClick={() => removeAnnouncement(a.id)}
                    >
                      <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="3 6 5 6 21 6"/>
                        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/>
                        <path d="M10 11v6M14 11v6"/>
                        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/>
                      </svg>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Sign-out modal */}
      {showSignOutModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,0.35)]" onClick={(e) => { if (e.target === e.currentTarget) setShowSignOutModal(false); }}>
          <div className="bg-paper border border-border rounded-2xl shadow-xl w-full max-w-[360px] mx-4 p-6 flex flex-col gap-5">
            <div>
              <h2 className="font-serif text-[20px] text-ink leading-tight mb-1">Sign out?</h2>
              <p className="text-[13px] text-ink-3">You will be returned to the login page.</p>
            </div>
            <div className="flex gap-2 justify-end">
              <button className="px-4 py-2 rounded-lg border border-border text-ink-2 text-[14px] font-medium bg-paper-2 hover:bg-paper-3 transition-colors" onClick={() => setShowSignOutModal(false)}>Cancel</button>
              <button className="btn-primary" style={{ background: "#dc2626", borderColor: "#dc2626", padding: "8px 18px", fontSize: 14 }} onClick={handleSignOut}>Sign out</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
