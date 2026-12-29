"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { dashboardFor } from "@/lib/session-client";

// Landing page for the confirm-your-email link: verifies, signs in, joins the
// invited class if the link carried a code, then opens the dashboard.
export default function VerifyEmailPage() {
  return (
    <Suspense fallback={null}>
      <VerifyEmailInner />
    </Suspense>
  );
}

function VerifyEmailInner() {
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token");
  const join = params.get("join");
  const [error, setError] = useState<string | null>(token ? null : "This link is incomplete. Open the link from your email again.");
  const started = useRef(false);

  useEffect(() => {
    if (!token || started.current) return;
    started.current = true; // the token works once — don't send it twice in dev's double-mount
    (async () => {
      const res = await fetch("/api/auth/verify", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token }),
      }).catch(() => null);
      const json = res ? await res.json().catch(() => ({})) as { error?: string; user?: { role: "student" | "admin" } } : {};
      if (!res?.ok || !json.user) {
        setError(json.error ?? "Something went wrong. Please try again.");
        return;
      }
      window.history.replaceState(null, "", "/verify-email");
      if (join && json.user.role === "student") {
        await fetch("/api/classrooms/join", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ code: join }),
        }).catch(() => { /* non-fatal: they can still join from the dashboard */ });
      }
      router.replace(dashboardFor(json.user.role));
    })();
  }, [token, join, router]);

  return (
    <div className="min-h-screen flex flex-col relative overflow-hidden">
      <div className="decorative-grid" />
      <nav className="px-8 h-[60px] flex items-center justify-between relative z-10 border-b border-border">
        <Link href="/" className="brand-link">Klass<span>room</span></Link>
        <Link href="/login" className="help-link">Sign in</Link>
      </nav>
      <main className="flex-1 flex items-center justify-center p-8 relative z-10">
        <div className="w-full max-w-[420px] animate-scale-in bg-paper border border-border rounded-[20px] p-10 shadow-[0_24px_64px_rgba(15,14,12,0.08),0_4px_16px_rgba(15,14,12,0.04)]">
          {error ? (
            <>
              <h1 className="font-serif text-[28px] leading-[1.1] text-ink mb-3">Couldn&apos;t confirm your email</h1>
              <p className="text-[14px] text-ink-3 leading-[1.55] mb-6">{error}</p>
              <p className="text-[13px] text-ink-3 leading-[1.55]">
                Links expire after 24 hours and work once. Try signing in: if your email still needs confirming, you can get a new link there.
              </p>
              <Link href="/login" className="submit-btn mt-6">Go to sign in</Link>
            </>
          ) : (
            <>
              <div className="spinner mb-4" />
              <h1 className="font-serif text-[28px] leading-[1.1] text-ink mb-2">Confirming your email…</h1>
              <p className="text-[14px] text-ink-3">You&apos;ll be taken to your dashboard in a moment.</p>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
