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
    <div className="beside-search flex items-center justify-between max-md:pt-4">
      <button
        type="button"
        onClick={goBack}
        className="glass flex min-h-11 items-center gap-1.5 rounded-full pr-5 pl-3 font-bold transition-[scale,color] duration-[140ms] hover:text-main active:scale-96"
      >
        <Icon name="back" size={20} />
        Back
      </button>
      <Link href="/search" aria-label="Search" className="glass flex size-11 items-center justify-center rounded-full md:hidden">
        <Icon name="search" />
      </Link>
    </div>
  );
}
