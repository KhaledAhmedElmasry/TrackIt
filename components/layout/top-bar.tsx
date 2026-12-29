"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogoMark } from "@/components/brand/logo";
import { SearchBar } from "@/components/search/search-bar";
import { BRAND } from "@/lib/brand";

/** The search at the top of every page. A phone shows a title's page without it. */
export function TopBar() {
  const isTitle = usePathname().startsWith("/title/");
  return (
    <div className={`sticky top-0 z-20 bg-background pt-safe ${isTitle ? "max-md:hidden" : ""}`}>
      <div className="flex max-w-[1600px] items-center gap-3 px-4 pt-4 pb-3 md:pt-[30px] md:pr-10 md:pb-[22px] md:pl-0">
        <Link href="/" aria-label={BRAND.name} className="rounded-item md:hidden">
          <LogoMark size={42} />
        </Link>
        <SearchBar />
      </div>
    </div>
  );
}
