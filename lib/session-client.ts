"use client";

// Client-side view of the signed-in user. The real session is an HttpOnly
// cookie the browser sends automatically; this just asks the server who it
// belongs to. Nothing here is trusted by the API — it only drives the UI.

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";

export interface SessionUser {
  id: string;
  name: string;
  email: string;
  role: "student" | "admin";
}

// Pre-cookie builds kept the user in localStorage. It's no longer read; clear it.
const LEGACY_KEY = "klassroom_user";

export function dashboardFor(role: SessionUser["role"]) {
  return role === "admin" ? "/dashboard/admin" : "/dashboard/student";
}

/** Fetch the signed-in user, or null if signed out. */
export async function fetchSessionUser(): Promise<SessionUser | null> {
  try {
    const res = await fetch("/api/auth", { cache: "no-store" });
    if (!res.ok) return null;
    const data = await res.json() as { user: SessionUser };
    return data.user;
  } catch {
    return null;
  }
}

/**
 * Load the signed-in user for a page.
 *   requiredRole given → signed-out visitors go to /login, the wrong role goes to its own dashboard.
 *   requiredRole omitted → no redirects; user is null when signed out.
 */
export function useSessionUser(requiredRole?: SessionUser["role"]): { user: SessionUser | null; loading: boolean } {
  const router = useRouter();
  const [user, setUser] = useState<SessionUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    try { localStorage.removeItem(LEGACY_KEY); } catch { /* ignore */ }
    fetchSessionUser().then((u) => {
      if (cancelled) return;
      if (requiredRole) {
        if (!u) { router.replace("/login"); return; }
        if (u.role !== requiredRole) { router.replace(dashboardFor(u.role)); return; }
      }
      setUser(u);
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [requiredRole, router]);

  return { user, loading };
}

/** End the session on the server, then go to the login page. */
export async function signOut(router: { push: (href: string) => void }) {
  try { await fetch("/api/auth", { method: "DELETE" }); } catch { /* ignore */ }
  try { localStorage.removeItem(LEGACY_KEY); } catch { /* ignore */ }
  router.push("/login");
}
