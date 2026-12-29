import { NextRequest, NextResponse } from "next/server";
import { findUserByEmail, findUserById, setUserPassword, userHasPassword, updateUser } from "../../../../lib/db";
import {
  createPasswordReset, consumePasswordReset, endAllSessionsForUser, startSession,
  clearLoginFailures, appBaseUrl, MIN_PASSWORD_LENGTH,
} from "../../../../lib/auth";
import { sendPasswordResetEmail } from "../../../../lib/email";

// POST /api/auth/reset — email a set/reset-password link.
// Always answers the same way so it can't be used to discover which emails have accounts.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({})) as { email?: string };
  const email = body.email?.trim() ?? "";
  const generic = NextResponse.json({ ok: true, message: "If that email has an account, a link is on its way." });
  if (!email) return generic;

  const user = await findUserByEmail(email);
  if (!user) return generic;

  const token = await createPasswordReset(user.id);
  if (!token) return generic; // a link was sent moments ago

  const firstTime = !(await userHasPassword(user.id));
  const link = `${appBaseUrl(req)}/reset-password?token=${encodeURIComponent(token)}`;
  try {
    await sendPasswordResetEmail(user, link, firstTime);
  } catch (err) {
    console.error("[auth/reset] failed to send reset email:", err);
    if (process.env.NODE_ENV === "development") {
      // No working email in dev — print the link so the flow can still be tested.
      console.log(`[auth/reset] dev reset link for ${user.email}: ${link}`);
    }
  }
  return generic;
}

// PUT /api/auth/reset — set a new password using the emailed token, then sign in.
export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => ({})) as { token?: string; password?: string };
  const { token, password } = body;

  if (!password || password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json({ error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` }, { status: 400 });
  }
  if (!token) {
    return NextResponse.json({ error: "This link is invalid or has expired." }, { status: 400 });
  }

  const userId = await consumePasswordReset(token);
  const user = userId ? await findUserById(userId) : null;
  if (!user) {
    return NextResponse.json({ error: "This link is invalid or has expired." }, { status: 400 });
  }

  await setUserPassword(user.id, password);
  // The link arrived at this inbox, which proves the person owns the email.
  if (user.emailVerified === false) await updateUser(user.id, { emailVerified: true });
  // A password change signs out every other device.
  await endAllSessionsForUser(user.id);
  await clearLoginFailures(user.email);

  const res = NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  await startSession(res, user.id);
  return res;
}
