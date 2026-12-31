"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoMark } from "@/components/brand/logo";
import { SearchBar } from "@/components/search/search-bar";
import { BRAND } from "@/lib/brand";

/** Nothing is searched on these. */
const WITHOUT_SEARCH = ["/notifications", "/profile"];

/**
 * The search, where a title can be looked for: over the page in a wide window, and across
 * it in a smaller one. A phone shows a title's page without it.
 */
export function TopBar() {
  const pathname = usePathname();
  if (WITHOUT_SEARCH.includes(pathname)) return <div className="h-4 shrink-0 pt-safe md:h-[30px]" />;

  const isTitle = pathname.startsWith("/title/");
  return (
    <div className={`pointer-events-none sticky top-0 z-20 pt-safe ${isTitle ? "max-md:hidden" : ""}`}>
      <div className="flex max-w-page items-center justify-end gap-3 px-4 pt-4 pb-3 *:pointer-events-auto md:pt-[30px] md:pr-10 md:pb-[22px] md:pl-0">
        <Link href="/" aria-label={BRAND.name} className="-mx-1 flex size-11 shrink-0 items-center justify-center rounded-item md:hidden">
          <LogoMark size={36} />
        </Link>
        <SearchBar />
      </div>
    </div>
  );
}
