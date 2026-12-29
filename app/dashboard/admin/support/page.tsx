import { Suspense } from "react";
import { redirect } from "next/navigation";
import { SupportCenter } from "@/components/support/SupportCenter";
import { SUPPORT_ENABLED } from "@/lib/support";

export default function AdminSupportPage() {
  if (!SUPPORT_ENABLED) redirect("/dashboard/admin");
  return (
    <Suspense fallback={<main className="page"><span className="skeleton h-12 w-full block rounded-lg" /></main>}>
      <SupportCenter role="admin" />
    </Suspense>
  );
}
