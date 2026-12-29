"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";

type LoginState = "idle" | "loading" | "error" | "success" | "setup-sent" | "needs-verification";

// ─── Auth API call ────────────────────────────────────────────────────────────
// On success the server sets an HttpOnly session cookie; nothing is stored client-side.
async function loginUser(
  email: string, password: string
): Promise<
  | { ok: true; user: { id: string; name: string; role: "student" | "admin" } }
  | { ok: false; needsPasswordSetup?: boolean; needsVerification?: boolean; error: string }
> {
  const res = await fetch("/api/auth", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email, password }),
  });

  if (!res.ok) {
    const json = await res.json().catch(() => ({})) as { error?: string; needsPasswordSetup?: boolean; needsVerification?: boolean };
    if (res.status === 403 && json.needsPasswordSetup) return { ok: false, needsPasswordSetup: true, error: json.error ?? "" };
    if (res.status === 403 && json.needsVerification) return { ok: false, needsVerification: true, error: json.error ?? "" };
    if (res.status === 401) return { ok: false, error: "Incorrect email or password." };
    if (res.status === 429) return { ok: false, error: json.error ?? "Too many attempts. Try again in 15 minutes." };
    return { ok: false, error: "Something went wrong. Please try again." };
  }

  const json = await res.json() as { user: { id: string; name: string; role: "student" | "admin" } };
  return { ok: true, user: json.user };
}
// ─────────────────────────────────────────────────────────────────────────────

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [state, setState] = useState<LoginState>("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [navOpen, setNavOpen] = useState(false);
  const [joinCode, setJoinCode] = useState<string | null>(null);
  const [resent, setResent] = useState(false);

  useEffect(() => {
    const p = new URLSearchParams(window.location.search);
    const code = p.get("join");
    if (code) setJoinCode(code.toUpperCase());
  }, []);

  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
  const busy = state === "loading" || state === "success";

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidEmail || !password || busy) return;

    setState("loading");
    setErrorMsg("");

    const result = await loginUser(email.trim(), password);

    if (!result.ok) {
      if (result.needsPasswordSetup) {
        // Account was created before passwords were required — email a set-password link.
        await fetch("/api/auth/reset", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email: email.trim() }),
        }).catch(() => { /* the message below still tells them what to do */ });
        setState("setup-sent");
        return;
      }
      if (result.needsVerification) {
        setState("needs-verification");
        return;
      }
      setState("error");
      setErrorMsg(result.error);
      return;
    }

    const user = result.user;
    setState("success");

    // If arriving from an invite link, join the classroom first
    if (joinCode && user.role === "student") {
      await fetch("/api/classrooms/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code: joinCode }),
      }).catch(() => { /* non-fatal */ });
    }

    setTimeout(() => {
      router.push(user.role === "admin" ? "/dashboard/admin" : "/dashboard/student");
    }, 1400);
  }

  return (
    <>


      <div className="min-h-screen flex flex-col relative overflow-hidden">
        <div className="decorative-grid" />

        {/* Nav bar */}
        <nav className="px-8 h-[60px] flex items-center justify-between relative z-10 border-b border-border">
          <a href="/" className="brand-link">
            Klass<span>room</span>
          </a>
          <div className="nav-links-row">
            <a href="/signup" className="help-link">Create account</a>
            <a href="mailto:support@klassroom.com" className="help-link">Need help?</a>
          </div>
          <button className="auth-burger" aria-label={navOpen ? "Close menu" : "Open menu"} onClick={() => setNavOpen((o) => !o)}>
            {navOpen
              ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
              : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><line x1="4" x2="20" y1="6" y2="6"/><line x1="4" x2="20" y1="12" y2="12"/><line x1="4" x2="20" y1="18" y2="18"/></svg>
            }
          </button>
        </nav>
        {navOpen && (
          <div className="auth-drawer">
            <a href="/signup" className="help-link" onClick={() => setNavOpen(false)}>Create account</a>
            <a href="mailto:support@klassroom.com" className="help-link" onClick={() => setNavOpen(false)}>Need help?</a>
          </div>
        )}

        {/* Main content */}
        <main className="flex-1 flex items-center justify-center p-8 relative z-10">
          <div className="w-full max-w-[420px]">

            {/* Card */}
            <div className="animate-scale-in bg-paper border border-border rounded-[20px] p-10 shadow-[0_24px_64px_rgba(15,14,12,0.08),0_4px_16px_rgba(15,14,12,0.04)]">
              {/* Header */}
              <div className="mb-8">
                <div className="w-12 h-12 rounded-[14px] bg-ink flex items-center justify-center text-[22px] mb-5 text-paper">
                  <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M22 10v6M2 10l10-5 10 5-10 5z"/><path d="M6 12v5c3 3 9 3 12 0v-5"/></svg>
                </div>
                <h1 className="font-serif text-[30px] leading-[1.1] tracking-[-0.5px] text-ink mb-2">
                  Welcome back
                </h1>
                <p className="text-[14px] font-light text-ink-3 leading-[1.55]">
                  Sign in with your email and password.
                </p>
              </div>

              {/* Form */}
              <form onSubmit={handleSubmit} noValidate>
                <div className="mb-4">
                  <label htmlFor="email" className="block text-[13px] font-medium text-ink-2 mb-[6px] tracking-[0.01em]">
                    Email address
                  </label>
                  <input
                    id="email"
                    type="email"
                    className={`login-input${state === "error" ? " error" : ""}`}
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (state === "error" || state === "setup-sent" || state === "needs-verification") setState("idle");
                    }}
                    disabled={busy}
                    autoFocus
                    autoComplete="email"
                  />
                </div>

                <div className="mb-4">
                    <div className="flex items-baseline justify-between mb-[6px]">
                      <label htmlFor="password" className="block text-[13px] font-medium text-ink-2 tracking-[0.01em]">
                        Password
                      </label>
                      <a href="/reset-password" className="text-[12px] text-ink-3 underline">Forgot password?</a>
                    </div>
                    <div className="relative">
                      <input
                        id="password"
                        type={showPassword ? "text" : "password"}
                        className={`login-input pr-10${state === "error" ? " error" : ""}`}
                        placeholder="Your password"
                        value={password}
                        onChange={(e) => {
                          setPassword(e.target.value);
                          if (state === "error") setState("idle");
                        }}
                        disabled={busy}
                        autoComplete="current-password"
                      />
                      <button
                        type="button"
                        tabIndex={-1}
                        onClick={() => setShowPassword((v) => !v)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-ink-3 hover:text-ink transition-colors"
                        aria-label={showPassword ? "Hide password" : "Show password"}
                      >
                        {showPassword
                          ? <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/><path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
                          : <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
                        }
                      </button>
                    </div>
                  </div>

                  {/* Error message */}
                  {state === "error" && (
                    <div className="animate-slide-up mb-3 flex items-start gap-[6px] text-[13px] text-red">
                      <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className="mt-[2px] shrink-0">
                        <circle cx="7" cy="7" r="6" stroke="currentColor" strokeWidth="1.4" />
                        <path d="M7 4v3.5M7 9.5v.5" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
                      </svg>
                      {errorMsg}
                    </div>
                  )}

                  {state === "needs-verification" && (
                    <div className="animate-slide-up mb-3 p-[10px_12px] rounded-[10px] bg-paper-2 border border-border text-[13px] text-ink-2 leading-[1.5]">
                      Confirm your email first. We sent a link to <strong>{email.trim()}</strong> when you signed up.{" "}
                      <button type="button" className="underline" disabled={resent} onClick={async () => {
                        setResent(true);
                        await fetch("/api/auth/verify", {
                          method: "POST",
                          headers: { "Content-Type": "application/json" },
                          body: JSON.stringify({ email: email.trim() }),
                        }).catch(() => {});
                      }}>{resent ? "Sent. Check your inbox." : "Send it again"}</button>
                    </div>
                  )}

                  {state === "setup-sent" && (
                    <div className="animate-slide-up mb-3 p-[10px_12px] rounded-[10px] bg-paper-2 border border-border text-[13px] text-ink-2 leading-[1.5]">
                      Your account needs a password. We&apos;ve emailed a link to <strong>{email.trim()}</strong> to set one. It expires in 1 hour.
                    </div>
                  )}

                {/* Submit button */}
                <button
                  type="submit"
                  className={`submit-btn${state === "success" ? " success-btn" : ""}`}
                  disabled={!isValidEmail || !password || busy}
                >
                  {state === "loading" && <div className="spinner" />}
                  {state === "loading" && "Checking…"}

                  {state === "success" && (
                    <>
                      <div className="check-circle">
                        <svg width="11" height="11" viewBox="0 0 11 11" fill="none">
                          <path d="M2 5.5l2.5 2.5 4.5-4.5" stroke="white" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      </div>
                      Redirecting you now…
                    </>
                  )}

                  {(state === "idle" || state === "error" || state === "setup-sent" || state === "needs-verification") && (
                    <>
                      Sign in
                      <svg width="14" height="14" viewBox="0 0 14 14" fill="none">
                        <path d="M3 7h8M7 3l4 4-4 4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
                      </svg>
                    </>
                  )}
                </button>
              </form>

              {/* Divider */}
              <div className="my-7 border-t border-border" />

              {/* Info note */}
              <div className="flex items-start gap-[10px] p-[12px_14px] bg-paper-2 rounded-[10px] border border-border">
                <svg width="15" height="15" viewBox="0 0 15 15" fill="none" className="mt-[2px] shrink-0">
                  <circle cx="7.5" cy="7.5" r="6.5" stroke="var(--ink-3)" strokeWidth="1.2" />
                  <path d="M7.5 5v.5M7.5 7v3.5" stroke="var(--ink-3)" strokeWidth="1.4" strokeLinecap="round" />
                </svg>
                <p className="text-[12px] text-ink-3 leading-[1.55] font-light">
                  Used to sign in with just your email? Klassroom now needs a password: <a href="/reset-password" className="underline">set one here</a>.
                  No account yet? <a href="/signup" className="underline">Sign up</a>.
                </p>
              </div>
            </div>

         
          </div>
        </main>

        {/* Footer */}
        <footer className="p-5 text-center border-t border-border relative z-10">
          <p className="text-[12px] text-ink-3 font-mono">
          </p>
        </footer>
      </div>
    </>
  );
}