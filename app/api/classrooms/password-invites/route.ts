import { NextRequest, NextResponse } from "next/server";
import { findClassrooms, findStudentsWithoutPassword } from "../../../../lib/db";
import { requireAdmin, createEmailToken, appBaseUrl, type AuthUser } from "../../../../lib/auth";
import { sendPasswordSetupInvites } from "../../../../lib/email";

async function passwordlessStudents(admin: AuthUser) {
  const classrooms = await findClassrooms({ adminId: admin.id });
  const memberIds = [...new Set(classrooms.flatMap((c) => c.memberIds))];
  return findStudentsWithoutPassword(memberIds);
}

// GET /api/classrooms/password-invites — how many of my students still have no password
export async function GET(req: NextRequest) {
  const check = await requireAdmin(req);
  if (check.error) return check.error;
  const students = await passwordlessStudents(check.user);
  return NextResponse.json({ count: students.length });
}

// POST /api/classrooms/password-invites — email each of them a 7-day set-password link
export async function POST(req: NextRequest) {
  const check = await requireAdmin(req);
  if (check.error) return check.error;

  const students = await passwordlessStudents(check.user);
  const items: { user: { email: string; name: string }; link: string }[] = [];
  let skipped = 0;
  for (const s of students) {
    const token = await createEmailToken(s.id, "setup");
    if (!token) { skipped++; continue; } // emailed in the last 2 minutes
    items.push({ user: s, link: `${appBaseUrl(req)}/reset-password?token=${encodeURIComponent(token)}` });
  }

  let failed = 0;
  if (items.length > 0) {
    try {
      failed = await sendPasswordSetupInvites(items, check.user.name);
    } catch (err) {
      console.error("[password-invites] send failed:", err);
      failed = items.length;
      if (process.env.NODE_ENV === "development") {
        for (const it of items) console.log(`[password-invites] dev setup link for ${it.user.email}: ${it.link}`);
      }
    }
  }

  return NextResponse.json({ sent: items.length - failed, failed, skipped });
}
