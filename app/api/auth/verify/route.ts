import { NextRequest, NextResponse } from "next/server";
import { findUserByEmail, findUserById, updateUser } from "../../../../lib/db";
import { consumeEmailToken, startSession } from "../../../../lib/auth";
import { sendVerificationLink } from "../../../../lib/verification";

// POST /api/auth/verify — (re)send the confirm-your-email link.
// Same answer whatever the email, so it can't be used to probe for accounts.
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({})) as { email?: string; join?: string };
  const generic = NextResponse.json({ ok: true, message: "If that account still needs confirming, a link is on its way." });
  const email = body.email?.trim();
  if (!email) return generic;
  const user = await findUserByEmail(email);
  if (user && user.emailVerified === false) await sendVerificationLink(req, user, body.join);
  return generic;
}

// PUT /api/auth/verify — confirm the email with the emailed token, then sign in.
export async function PUT(req: NextRequest) {
  const body = await req.json().catch(() => ({})) as { token?: string };
  const userId = body.token ? await consumeEmailToken(body.token, "verify") : null;
  const user = userId ? await findUserById(userId) : null;
  if (!user) {
    return NextResponse.json({ error: "This link is invalid or has expired." }, { status: 400 });
  }
  if (user.emailVerified === false) await updateUser(user.id, { emailVerified: true });

  const res = NextResponse.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  await startSession(res, user.id);
  return res;
}
