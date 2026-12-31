import { type ReactNode, Suspense } from "react";
import { LonePage } from "@/components/layout/lone-page";
import { OfflineNotice } from "@/components/pwa/offline-context";
import { PageLoading } from "@/components/ui/page";

/** Signing in and what belongs to it. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <LonePage>
      <OfflineNotice />
      <main>
        <Suspense fallback={<PageLoading />}>{children}</Suspense>
      </main>
    </LonePage>
  );
}
