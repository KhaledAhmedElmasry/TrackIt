import type { ReactNode } from "react";
import Link from "next/link";
import { Logo } from "@/components/brand/logo";

/** A page without the menu: only the logo and one card. For signing in, and for what went wrong. */
export function LonePage({ children }: { children: ReactNode }) {
  return (
    <div className="isolate mx-auto flex min-h-dvh w-full max-w-[448px] flex-col justify-center gap-8 px-4 py-10">
      <div aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 ground" />
      <Link href="/" className="flex min-h-11 items-center self-center rounded-item">
        <Logo />
      </Link>
      {children}
    </div>
  );
}
