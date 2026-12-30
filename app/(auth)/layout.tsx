import { type ReactNode, Suspense } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { OfflineNotice } from "@/components/pwa/offline-context";
import { PageLoading } from "@/components/ui/page";

/** Signing in and what belongs to it: only the logo and the page. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="isolate mx-auto flex min-h-dvh w-full max-w-[448px] flex-col justify-center gap-8 px-4 py-10">
      <div aria-hidden="true" className="glow pointer-events-none fixed inset-0 -z-10" />
      <Link href="/" className="self-center rounded-item">
        <Logo />
      </Link>
      <OfflineNotice />
      <main>
        <Suspense fallback={<PageLoading />}>{children}</Suspense>
      </main>
    </div>
  );
}
