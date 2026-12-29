// lib/verification.ts — send the confirm-your-email link (server-only).

import type { NextRequest } from "next/server";
import { createEmailToken, appBaseUrl } from "./auth";
import { sendVerificationEmail } from "./email";
import type { User } from "@/models/User";

/** Email a verification link. A classroom invite code rides along so the join completes after confirming. */
export async function sendVerificationLink(req: NextRequest, user: Pick<User, "id" | "email" | "name">, joinCode?: string) {
  const token = await createEmailToken(user.id, "verify");
  if (!token) return; // one was sent in the last 2 minutes
  const params = new URLSearchParams({ token });
  if (joinCode && /^[A-Z0-9]{4,12}$/i.test(joinCode)) params.set("join", joinCode.toUpperCase());
  const link = `${appBaseUrl(req)}/verify-email?${params.toString()}`;
  try {
    await sendVerificationEmail(user, link);
  } catch (err) {
    console.error("[auth/verify] failed to send verification email:", err);
    if (process.env.NODE_ENV === "development") {
      console.log(`[auth/verify] dev verification link for ${user.email}: ${link}`);
    }
  }
}
