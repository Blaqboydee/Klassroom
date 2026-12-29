"use client";

import { useEffect, useState } from "react";

// Shown on the instructor dashboard while any of their students still have no
// password (accounts from before passwords were required). One click emails
// each of them a 7-day set-password link.
export function PasswordInviteBanner() {
  const [count, setCount] = useState(0);
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [result, setResult] = useState<{ sent: number; failed: number; skipped: number } | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/classrooms/password-invites", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { count: 0 }))
      .then((d: { count: number }) => { if (!cancelled) setCount(d.count); })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  if (count === 0 && state === "idle") return null;

  async function send() {
    setState("sending");
    try {
      const res = await fetch("/api/classrooms/password-invites", { method: "POST" });
      if (!res.ok) throw new Error();
      setResult(await res.json());
      setState("done");
    } catch {
      setState("error");
    }
  }

  return (
    <div className="mb-6 p-[14px_16px] rounded-[12px] border border-border bg-paper-2 flex items-center justify-between gap-4 flex-wrap text-[14px] text-ink-2">
      {state === "done" && result ? (
        <span>
          Sent {result.sent} set-password {result.sent === 1 ? "email" : "emails"}.
          {result.skipped > 0 && ` ${result.skipped} already got one in the last couple of minutes.`}
          {result.failed > 0 && ` ${result.failed} failed to send — try again shortly.`}
          {" "}Links last 7 days.
        </span>
      ) : (
        <>
          <span>
            <strong>{count} {count === 1 ? "student hasn't" : "students haven't"}</strong> set a password yet, so they
            can&apos;t sign in until they do.
          </span>
          <button type="button" className="create-btn" onClick={send} disabled={state === "sending"}>
            {state === "sending" ? "Sending…" : state === "error" ? "Failed — try again" : `Email ${count === 1 ? "them" : `all ${count}`} a link`}
          </button>
        </>
      )}
    </div>
  );
}
