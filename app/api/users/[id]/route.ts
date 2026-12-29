import { NextRequest, NextResponse } from "next/server";
import { findUserById, updateUser } from "../../../../lib/db";
import { requireUser } from "../../../../lib/auth";

// Users can only read and edit their own profile through this endpoint.
// (Instructors see their students via GET /api/users.)

// GET /api/users/:id — the signed-in user's profile fields
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const check = await requireUser(req);
  if (check.error) return check.error;
  const { id } = await params;
  if (id !== check.user.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const user = await findUserById(id);
  if (!user) return NextResponse.json({ error: "User not found" }, { status: 404 });
  return NextResponse.json({ user: { id: user.id, name: user.name, role: user.role, emailOptIn: user.emailOptIn ?? false, phone: user.phone ?? "" } });
}

// PATCH /api/users/:id — update your own profile fields (emailOptIn and/or phone).
// Only the fields present in the body are touched, so saving a phone number
// never clears an existing email preference and vice versa.
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const check = await requireUser(req);
  if (check.error) return check.error;
  const { id } = await params;
  if (id !== check.user.id) return NextResponse.json({ error: "Forbidden" }, { status: 403 });

  const body = await req.json().catch(() => ({})) as { emailOptIn?: boolean; phone?: string };

  const update: { emailOptIn?: boolean; phone?: string } = {};
  if (typeof body.emailOptIn === "boolean") update.emailOptIn = body.emailOptIn;
  if (typeof body.phone === "string") {
    const phone = body.phone.trim();
    // Phone is required — a blank or too-short value is rejected, not stored.
    if ((phone.match(/\d/g)?.length ?? 0) < 7) {
      return NextResponse.json({ error: "A valid phone number is required" }, { status: 400 });
    }
    if (phone.length > 32) {
      return NextResponse.json({ error: "Phone number is too long" }, { status: 400 });
    }
    update.phone = phone;
  }

  if (Object.keys(update).length === 0) {
    return NextResponse.json({ error: "Nothing to update" }, { status: 400 });
  }

  const updated = await updateUser(id, update);
  if (!updated) return NextResponse.json({ error: "User not found" }, { status: 404 });
  return NextResponse.json({ user: { id: updated.id, emailOptIn: updated.emailOptIn, phone: updated.phone ?? "" } });
}
