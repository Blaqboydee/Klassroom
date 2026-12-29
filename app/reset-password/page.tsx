"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";

// Two modes on one page:
//   /reset-password               → ask for an email, send a set/reset link
//   /reset-password?token=…       → choose a new password, then sign straight in
export default function ResetPasswordPage() {
  return (
    <Suspense fallback={null}>
      <ResetPasswordInner />
    </Suspense>
  );
}

function ResetPasswordInner() {
  const router = useRouter();
  const token = useSearchParams().get("token");

  return (
    <div className="min-h-screen flex flex-col relative overflow-hidden">
      <div className="decorative-grid" />
      <nav className="px-8 h-[60px] flex items-center justify-between relative z-10 border-b border-border">
        <Link href="/" className="brand-link">Klass<span>room</span></Link>
        <Link href="/login" className="help-link">Back to sign in</Link>
      </nav>
      <main className="flex-1 flex items-center justify-center p-8 relative z-10">
        <div className="w-full max-w-[420px]">
          <div className="animate-scale-in bg-paper border border-border rounded-[20px] p-10 shadow-[0_24px_64px_rgba(15,14,12,0.08),0_4px_16px_rgba(15,14,12,0.04)]">
            {token ? (
              <SetPasswordForm token={token} onDone={(role) => router.push(role === "admin" ? "/dashboard/admin" : "/dashboard/student")} />
            ) : (
              <RequestLinkForm />
            )}
          </div>
        </div>
      </main>
    </div>
  );
}

function RequestLinkForm() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "sent">("idle");
  const isValidEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!isValidEmail || state === "loading") return;
    setState("loading");
    await fetch("/api/auth/reset", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: email.trim() }),
    }).catch(() => { /* same message either way */ });
    setState("sent");
  }

  return (
    <>
      <h1 className="font-serif text-[30px] leading-[1.1] tracking-[-0.5px] text-ink mb-2">Set or reset your password</h1>
      <p className="text-[14px] font-light text-ink-3 leading-[1.55] mb-8">
        Enter your account email and we&apos;ll send you a link. Use this if you forgot your password,
        or if you used to sign in with just your email.
      </p>
      {state === "sent" ? (
        <div className="p-[12px_14px] bg-paper-2 rounded-[10px] border border-border text-[14px] text-ink-2 leading-[1.55]">
          If <strong>{email.trim()}</strong> has an account, a link is on its way. It works once and expires in 1 hour.
          Check your spam folder if you don&apos;t see it.
        </div>
      ) : (
        <form onSubmit={handleSubmit} noValidate>
          <label htmlFor="email" className="block text-[13px] font-medium text-ink-2 mb-[6px] tracking-[0.01em]">Email address</label>
          <input
            id="email"
            type="email"
            className="login-input mb-4"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            disabled={state === "loading"}
            autoFocus
            autoComplete="email"
          />
          <button type="submit" className="submit-btn" disabled={!isValidEmail || state === "loading"}>
            {state === "loading" ? <><div className="spinner" /> Sending…</> : "Send link"}
          </button>
        </form>
      )}
    </>
  );
}

function SetPasswordForm({ token, onDone }: { token: string; onDone: (role: "student" | "admin") => void }) {
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [state, setState] = useState<"idle" | "loading" | "error" | "success">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const valid = password.length >= 8 && password === confirm;

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!valid || state === "loading" || state === "success") return;
    setState("loading");
    setErrorMsg("");
    try {
      const res = await fetch("/api/auth/reset", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token, password }),
      });
      const json = await res.json().catch(() => ({})) as { error?: string; user?: { role: "student" | "admin" } };
      if (!res.ok || !json.user) {
        setState("error");
        setErrorMsg(json.error ?? "Something went wrong. Please try again.");
        return;
      }
      setState("success");
      // Drop the one-time token from the address bar / history.
      window.history.replaceState(null, "", "/reset-password");
      setTimeout(() => onDone(json.user!.role), 1000);
    } catch {
      setState("error");
      setErrorMsg("Network error. Please try again.");
    }
  }

  return (
    <>
      <h1 className="font-serif text-[30px] leading-[1.1] tracking-[-0.5px] text-ink mb-2">Choose a password</h1>
      <p className="text-[14px] font-light text-ink-3 leading-[1.55] mb-8">At least 8 characters. You&apos;ll be signed in straight after.</p>
      <form onSubmit={handleSubmit} noValidate>
        <label htmlFor="password" className="block text-[13px] font-medium text-ink-2 mb-[6px] tracking-[0.01em]">New password</label>
        <input
          id="password"
          type="password"
          className="login-input mb-4"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={state === "loading" || state === "success"}
          autoFocus
          autoComplete="new-password"
        />
        <label htmlFor="confirm" className="block text-[13px] font-medium text-ink-2 mb-[6px] tracking-[0.01em]">Confirm password</label>
        <input
          id="confirm"
          type="password"
          className={`login-input mb-2${confirm && password !== confirm ? " error" : ""}`}
          value={confirm}
          onChange={(e) => setConfirm(e.target.value)}
          disabled={state === "loading" || state === "success"}
          autoComplete="new-password"
        />
        {confirm && password !== confirm && <p className="text-[12px] text-red mb-2">Passwords do not match</p>}
        {state === "error" && (
          <p className="text-[13px] text-red mb-3">
            {errorMsg} {errorMsg.includes("expired") && <a href="/reset-password" className="underline">Request a new link</a>}
          </p>
        )}
        <button type="submit" className={`submit-btn mt-2${state === "success" ? " success-btn" : ""}`} disabled={!valid || state === "loading" || state === "success"}>
          {state === "loading" ? <><div className="spinner" /> Saving…</> : state === "success" ? "Signed in — redirecting…" : "Set password"}
        </button>
      </form>
    </>
  );
}
