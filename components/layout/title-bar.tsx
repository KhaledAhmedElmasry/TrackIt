"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Icon } from "@/components/ui/icon";

/** At the top of a title's page: the way back, and on a phone the search too. */
export function TitleBar() {
  const router = useRouter();
  const goBack = () => {
    // Opened from a link outside the site, so there is nothing to go back to
    if (window.history.length > 1) router.back();
    else router.push("/");
  };
  return (
    <div className="flex items-center justify-between">
      <button
        type="button"
        onClick={goBack}
        className="-ml-1 flex min-h-11 items-center gap-1.5 pr-3 font-bold text-main transition-colors hover:text-text"
      >
        <Icon name="back" size={20} />
        Back
      </button>
      <Link href="/search" aria-label="Search" className="-mr-2.5 flex size-11 items-center justify-center md:hidden">
        <Icon name="search" />
      </Link>
    </div>
  );
}
