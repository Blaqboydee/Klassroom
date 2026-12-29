"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { fetchSessionUser, dashboardFor } from "@/lib/session-client";

// /dashboard has no content of its own — send people to the dashboard for their role.
export default function DashboardRedirect() {
  const router = useRouter();
  useEffect(() => {
    fetchSessionUser().then((user) => router.replace(user ? dashboardFor(user.role) : "/login"));
  }, [router]);
  return null;
}
