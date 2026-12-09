import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/ui";
import { AccountsScreen } from "./AccountsScreen";

export const metadata: Metadata = { title: "Day's accounts" };

export default function Page() {
  // It starts on today, which is not known when the page is built.
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <AccountsScreen />
    </Suspense>
  );
}
