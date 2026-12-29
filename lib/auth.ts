// lib/auth.ts — server-side sessions and authorization helpers.
//
// How identity works:
//   • On login/signup the server mints a random session token, stores only its
//     SHA-256 hash in the `sessions` collection, and hands the raw token to the
//     browser in an HttpOnly cookie. Page scripts can't read or forge it.
//   • Every API route calls requireUser / requireAdmin, which resolves the
//     cookie back to a user. Routes must NEVER trust a userId/adminId/studentId
//     sent in the request body or query string — the session is the only source
//     of truth for "who is calling".
//
// Server-only: imports the database layer. Never import this from a client component.

import { createHash, randomBytes } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { ObjectId, type Db } from "mongodb";
import { getDb, findUserById, findClassroomById, findClassrooms } from "./db";
import type { User } from "@/models/User";
import type { Classroom } from "@/models/Classroom";

export const SESSION_COOKIE = "klassroom_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 30; // 30 days

export type AuthUser = Omit<User, "passwordHash">;

// ─── Token helpers ────────────────────────────────────────────────────────────

export function newToken(): string {
  return randomBytes(32).toString("base64url");
}

export function hashToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

// ─── Indexes (created once per process, best-effort) ──────────────────────────

let indexPromise: Promise<unknown> | null = null;
function ensureAuthIndexes(db: Db) {
  indexPromise ??= Promise.all([
    db.collection("sessions").createIndex({ tokenHash: 1 }, { unique: true }),
    db.collection("sessions").createIndex({ userId: 1 }),
    // TTL: Mongo deletes expired sessions on its own.
    db.collection("sessions").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("passwordResets").createIndex({ tokenHash: 1 }, { unique: true }),
    db.collection("passwordResets").createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 }),
    db.collection("loginFailures").createIndex({ at: 1 }, { expireAfterSeconds: 15 * 60 }),
    db.collection("loginFailures").createIndex({ email: 1 }),
  ]).catch(() => { /* non-fatal — lookups still work without the indexes */ });
  return indexPromise;
}

// ─── Sessions ─────────────────────────────────────────────────────────────────

/** Create a session for a user and attach its cookie to the response. */
export async function startSession(res: NextResponse, userId: string): Promise<void> {
  const db = await getDb();
  await ensureAuthIndexes(db);
  const token = newToken();
  const now = new Date();
  await db.collection("sessions").insertOne({
    tokenHash: hashToken(token),
    userId,
    createdAt: now,
    expiresAt: new Date(now.getTime() + SESSION_TTL_SECONDS * 1000),
  });
  res.cookies.set({
    name: SESSION_COOKIE,
    value: token,
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });
}

/** Delete the caller's session (if any) and clear the cookie. */
export async function endSession(req: NextRequest, res: NextResponse): Promise<void> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (token) {
    const db = await getDb();
    await db.collection("sessions").deleteOne({ tokenHash: hashToken(token) });
  }
  res.cookies.set({ name: SESSION_COOKIE, value: "", httpOnly: true, path: "/", maxAge: 0 });
}

/** Sign a user out everywhere (used after a password change). */
export async function endAllSessionsForUser(userId: string): Promise<void> {
  const db = await getDb();
  await db.collection("sessions").deleteMany({ userId });
}

/** Resolve the session cookie to a user, or null if missing/expired/unknown. */
export async function getSessionUser(req: NextRequest): Promise<AuthUser | null> {
  const token = req.cookies.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const db = await getDb();
  const session = await db.collection("sessions").findOne({ tokenHash: hashToken(token) });
  if (!session) return null;
  // The TTL index sweeps lazily (~once a minute), so check expiry ourselves too.
  if ((session.expiresAt as Date).getTime() <= Date.now()) return null;
  return findUserById(session.userId as string);
}

// ─── Route guards ─────────────────────────────────────────────────────────────

type Guard<T> = { user: AuthUser; error?: never } & T | { error: NextResponse; user?: never };

export function unauthorized() {
  return NextResponse.json({ error: "Not signed in" }, { status: 401 });
}
export function forbidden() {
  return NextResponse.json({ error: "Forbidden" }, { status: 403 });
}

export async function requireUser(req: NextRequest): Promise<Guard<object>> {
  const user = await getSessionUser(req);
  if (!user) return { error: unauthorized() };
  return { user };
}

export async function requireAdmin(req: NextRequest): Promise<Guard<object>> {
  const check = await requireUser(req);
  if (check.error) return check;
  if (check.user.role !== "admin") return { error: forbidden() };
  return check;
}

export async function requireStudent(req: NextRequest): Promise<Guard<object>> {
  const check = await requireUser(req);
  if (check.error) return check;
  if (check.user.role !== "student") return { error: forbidden() };
  return check;
}

/** Caller must be the admin who owns this classroom. */
export async function requireClassroomOwner(
  req: NextRequest,
  classroomId: string | null | undefined,
): Promise<Guard<{ classroom: Classroom }>> {
  const check = await requireAdmin(req);
  if (check.error) return check;
  const classroom = classroomId && ObjectId.isValid(classroomId) ? await findClassroomById(classroomId) : null;
  if (!classroom) return { error: NextResponse.json({ error: "Classroom not found" }, { status: 404 }) };
  if (classroom.adminId !== check.user.id) return { error: forbidden() };
  return { user: check.user, classroom };
}

/** Caller must own the classroom (admin) or be enrolled in it (student). */
export async function requireClassroomAccess(
  req: NextRequest,
  classroomId: string | null | undefined,
): Promise<Guard<{ classroom: Classroom }>> {
  const check = await requireUser(req);
  if (check.error) return check;
  const classroom = classroomId && ObjectId.isValid(classroomId) ? await findClassroomById(classroomId) : null;
  if (!classroom) return { error: NextResponse.json({ error: "Classroom not found" }, { status: 404 }) };
  if (!canAccessClassroom(check.user, classroom)) return { error: forbidden() };
  return { user: check.user, classroom };
}

export function canAccessClassroom(user: AuthUser, classroom: Classroom): boolean {
  return user.role === "admin"
    ? classroom.adminId === user.id
    : classroom.memberIds.includes(user.id);
}

/** Students don't get the roster of their classmates' ids. */
export function classroomForViewer(user: AuthUser, c: Classroom): Classroom {
  return user.role === "admin" ? c : { ...c, memberIds: [] };
}

/** Classrooms the user owns (admin) or is enrolled in (student). */
export async function accessibleClassrooms(user: AuthUser): Promise<Classroom[]> {
  return user.role === "admin"
    ? findClassrooms({ adminId: user.id })
    : findClassrooms({ memberId: user.id });
}

/** Keep only the requested classroom ids the user may see. */
export async function filterAccessibleClassroomIds(user: AuthUser, requested: string[]): Promise<string[]> {
  const allowed = new Set((await accessibleClassrooms(user)).map((c) => c.id));
  return [...new Set(requested)].filter((id) => allowed.has(id));
}

// ─── Login throttling ─────────────────────────────────────────────────────────
// Failed attempts per email are kept for 15 minutes (TTL index). After
// MAX_FAILURES the account refuses further password attempts until they age out.

const MAX_FAILURES = 10;

export async function isLoginLocked(email: string): Promise<boolean> {
  const db = await getDb();
  await ensureAuthIndexes(db);
  const since = new Date(Date.now() - 15 * 60 * 1000);
  const count = await db.collection("loginFailures").countDocuments({ email: email.toLowerCase(), at: { $gt: since } });
  return count >= MAX_FAILURES;
}

export async function recordLoginFailure(email: string): Promise<void> {
  const db = await getDb();
  await db.collection("loginFailures").insertOne({ email: email.toLowerCase(), at: new Date() });
}

export async function clearLoginFailures(email: string): Promise<void> {
  const db = await getDb();
  await db.collection("loginFailures").deleteMany({ email: email.toLowerCase() });
}

// ─── One-time email links (password reset/setup, email verification) ──────────
// Both kinds live in `passwordResets`, told apart by `purpose`. Tokens created
// before `purpose` existed are treated as "reset".

// "setup" is a password-setup link an instructor sends in bulk: same flow as
// "reset", but it lasts longer because students open those emails whenever.
export type EmailTokenPurpose = "reset" | "setup" | "verify";

const TOKEN_TTL_MS: Record<EmailTokenPurpose, number> = {
  reset: 60 * 60 * 1000,           // 1 hour
  setup: 7 * 24 * 60 * 60 * 1000,  // 7 days
  verify: 24 * 60 * 60 * 1000,     // 24 hours
};
const TOKEN_COOLDOWN_MS = 2 * 60 * 1000; // at most one email per 2 minutes per account and purpose

function purposeFilter(purpose: EmailTokenPurpose) {
  return purpose === "verify" ? { purpose: "verify" } : { purpose: { $ne: "verify" } };
}

/**
 * Create a one-time link token for a user. Returns the raw token (for the
 * email link), or null if a link of this kind was sent in the last 2 minutes —
 * that stops the endpoints being used to spam someone's inbox.
 */
export async function createEmailToken(userId: string, purpose: EmailTokenPurpose): Promise<string | null> {
  const db = await getDb();
  await ensureAuthIndexes(db);
  const recent = await db.collection("passwordResets").findOne({
    userId,
    ...purposeFilter(purpose),
    createdAt: { $gt: new Date(Date.now() - TOKEN_COOLDOWN_MS) },
  });
  if (recent) return null;
  // Only the newest link of each kind works.
  await db.collection("passwordResets").deleteMany({ userId, ...purposeFilter(purpose) });
  const token = newToken();
  const now = new Date();
  await db.collection("passwordResets").insertOne({
    tokenHash: hashToken(token),
    userId,
    purpose,
    createdAt: now,
    expiresAt: new Date(now.getTime() + TOKEN_TTL_MS[purpose]),
  });
  return token;
}

/** Consume a token of the given kind. Returns its userId, or null if invalid/expired/used. */
export async function consumeEmailToken(token: string, purpose: EmailTokenPurpose): Promise<string | null> {
  const db = await getDb();
  const doc = await db.collection("passwordResets").findOneAndDelete({ tokenHash: hashToken(token), ...purposeFilter(purpose) });
  if (!doc) return null;
  if ((doc.expiresAt as Date).getTime() <= Date.now()) return null;
  return doc.userId as string;
}

export const createPasswordReset = (userId: string) => createEmailToken(userId, "reset");
// Consumes "reset" and "setup" links alike (both live under purpose != "verify").
export const consumePasswordReset = (token: string) => consumeEmailToken(token, "reset");

/** Where emailed links point. Comes from config, never the request's Host header. */
export function appBaseUrl(req: NextRequest): string {
  if (process.env.NEXT_PUBLIC_BASE_URL) return process.env.NEXT_PUBLIC_BASE_URL.replace(/\/$/, "");
  if (process.env.NODE_ENV === "development") return req.nextUrl.origin;
  return "https://klassroom.cv";
}

export const MIN_PASSWORD_LENGTH = 8;
