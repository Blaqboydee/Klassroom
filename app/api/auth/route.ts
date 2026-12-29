import { NextRequest, NextResponse } from "next/server";
import { findUserByEmail, createUser, hashPassword, verifyUserPassword } from "../../../lib/db";
import {
  startSession, endSession, getSessionUser,
  isLoginLocked, recordLoginFailure, clearLoginFailures,
  MIN_PASSWORD_LENGTH,
} from "../../../lib/auth";
import { sendVerificationLink } from "../../../lib/verification";

function publicUser(u: { id: string; name: string; email: string; role: "student" | "admin" }) {
  return { id: u.id, name: u.name, email: u.email, role: u.role };
}

// GET /api/auth — who is signed in (from the session cookie)
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });
  return NextResponse.json({ user: publicUser(user) });
}

// POST /api/auth — sign in with email + password; sets the session cookie
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({})) as { email?: string; password?: string };
  const email = body.email?.trim().toLowerCase() ?? "";
  const password = body.password ?? "";

  if (!email) {
    return NextResponse.json({ error: "email is required" }, { status: 400 });
  }

  if (await isLoginLocked(email)) {
    return NextResponse.json(
      { error: "Too many failed attempts. Wait 15 minutes or reset your password." },
      { status: 429 },
    );
  }

  const result = await verifyUserPassword(email, password);

  if (!result.ok && result.reason === "no_password") {
    // Account predates passwords — the client offers to email a set-password link.
    return NextResponse.json(
      { error: "This account needs a password before you can sign in.", needsPasswordSetup: true },
      { status: 403 },
    );
  }

  if (!result.ok) {
    await recordLoginFailure(email);
    return NextResponse.json({ error: "Incorrect email or password" }, { status: 401 });
  }

  await clearLoginFailures(email);
  if (result.user.emailVerified === false) {
    // Right password, but the inbox hasn't been confirmed yet.
    return NextResponse.json(
      { error: "Confirm your email first — check your inbox for the link.", needsVerification: true },
      { status: 403 },
    );
  }
  const res = NextResponse.json({ user: publicUser(result.user) });
  await startSession(res, result.user.id);
  return res;
}

// PUT /api/auth — create an account and sign it in
export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const { name, email, role, password, phone, join } = body as { name?: string; email?: string; role?: "student" | "admin"; password?: string; phone?: string; join?: string };

  if (!name?.trim() || !email?.trim() || !role) {
    return NextResponse.json({ error: "name, email, and role are required" }, { status: 400 });
  }

  if (!["student", "admin"].includes(role)) {
    return NextResponse.json({ error: "Invalid role" }, { status: 400 });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
    return NextResponse.json({ error: "A valid email is required" }, { status: 400 });
  }

  // Every account needs a password.
  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` }, { status: 400 });
  }

  // Students must give a reachable phone number — instructors rely on it.
  const trimmedPhone = (phone ?? "").trim();
  if (role === "student") {
    if ((trimmedPhone.match(/\d/g)?.length ?? 0) < 7) {
      return NextResponse.json({ error: "A valid phone number is required" }, { status: 400 });
    }
    if (trimmedPhone.length > 32) {
      return NextResponse.json({ error: "Phone number is too long" }, { status: 400 });
    }
  }

  const existing = await findUserByEmail(email.trim());
  if (existing) {
    return NextResponse.json({ error: "An account with that email already exists" }, { status: 409 });
  }

  const passwordHash = await hashPassword(password);
  const user = await createUser({
    name: name.trim(),
    email: email.trim(),
    role,
    streak: 0,
    lastSubmissionDate: null,
    passwordHash,
    emailVerified: false,
    ...(role === "student" ? { phone: trimmedPhone } : {}),
  });

  // No session until they click the link in their inbox — proves the email is theirs.
  await sendVerificationLink(req, user, role === "student" ? join : undefined);
  return NextResponse.json({ user: publicUser(user), needsVerification: true }, { status: 201 });
}

// DELETE /api/auth — sign out
export async function DELETE(req: NextRequest) {
  const res = NextResponse.json({ ok: true });
  await endSession(req, res);
  return res;
}
