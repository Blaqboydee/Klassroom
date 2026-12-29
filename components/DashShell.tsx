"use client";

// Dashboard chrome (top nav, mobile drawer, sign-out dialog) shared by newer
// pages. Older dashboard pages still carry their own copy of this markup.

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter, usePathname } from "next/navigation";
import { signOut } from "@/lib/session-client";
import { SUPPORT_ENABLED } from "@/lib/support";

type NavItem = { href: string; label: string; prefix?: boolean };

const ADMIN_NAV: NavItem[] = [
  { href: "/dashboard/admin", label: "Overview" },
  { href: "/dashboard/admin/assignments", label: "Assignments" },
  { href: "/dashboard/admin/notes", label: "Notes", prefix: true },
  { href: "/dashboard/admin/attendance", label: "Attendance" },
  { href: "/dashboard/admin/announcements", label: "Announcements" },
  { href: "/dashboard/admin/challenges", label: "Challenges" },
  ...(SUPPORT_ENABLED ? [{ href: "/dashboard/admin/support", label: "Support" }] : []),
  { href: "/live", label: "Live board" },
];

const STUDENT_NAV: NavItem[] = [
  { href: "/dashboard/student", label: "My assignments" },
  { href: "/dashboard/student/notes", label: "Notes", prefix: true },
  { href: "/dashboard/student/announcements", label: "Announcements" },
  { href: "/dashboard/student/history", label: "History" },
  ...(SUPPORT_ENABLED ? [{ href: "/dashboard/student/support", label: "Support" }] : []),
];

export function DashShell({ role, children }: { role: "admin" | "student"; children: ReactNode }) {
  const router = useRouter();
  const pathname = usePathname() ?? "";
  const [navOpen, setNavOpen] = useState(false);
  const [showSignOut, setShowSignOut] = useState(false);
  const items = role === "admin" ? ADMIN_NAV : STUDENT_NAV;
  const isActive = (it: NavItem) => (it.prefix ? pathname.startsWith(it.href) : pathname === it.href);

  return (
    <>
      <nav className="dash-nav">
        <Link href={`/dashboard/${role}`} className="brand">Klass<span>room</span></Link>
        <div className="nav-links">
          {items.map((it) => (
            <Link key={it.href} href={it.href} className={`nav-link-dash${isActive(it) ? " active" : ""}`}>{it.label}</Link>
          ))}
          <button className="nav-signout" onClick={() => setShowSignOut(true)}>Sign out</button>
        </div>
        <button className="nav-burger" aria-label={navOpen ? "Close menu" : "Open menu"} onClick={() => setNavOpen((o) => !o)}>
          {navOpen
            ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
            : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/></svg>}
        </button>
      </nav>
      {navOpen && (
        <div className="nav-drawer">
          {items.map((it) => (
            <Link key={it.href} href={it.href} className={`nav-link-dash${isActive(it) ? " active" : ""}`} onClick={() => setNavOpen(false)}>{it.label}</Link>
          ))}
          <button className="nav-signout" onClick={() => { setNavOpen(false); setShowSignOut(true); }}>Sign out</button>
        </div>
      )}

      <main className="page">{children}</main>

      {showSignOut && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(0,0,0,0.35)]" onClick={(e) => { if (e.target === e.currentTarget) setShowSignOut(false); }}>
          <div className="bg-paper border border-border rounded-2xl shadow-xl w-full max-w-[360px] mx-4 p-6 flex flex-col gap-5">
            <div>
              <h2 className="font-serif text-[20px] text-ink leading-tight mb-1">Sign out?</h2>
              <p className="text-[13px] text-ink-3">You will be returned to the login page.</p>
            </div>
            <div className="flex gap-2 justify-end">
              <button className="px-4 py-2 rounded-lg border border-border text-ink-2 text-[14px] font-medium bg-paper-2 hover:bg-paper-3 transition-colors" onClick={() => setShowSignOut(false)}>Cancel</button>
              <button className="btn-primary" style={{ background: "#dc2626", borderColor: "#dc2626", padding: "8px 18px", fontSize: 14 }} onClick={() => signOut(router)}>Sign out</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
