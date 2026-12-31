"use client";

import "./globals.css";
import { LonePage } from "@/components/layout/lone-page";
import { PageProblem, type PageProblemProps } from "@/components/ui/page-problem";
import { BRAND } from "@/lib/brand";

/** When even the frame around every page broke, so it brings its own. */
export default function GlobalError(props: PageProblemProps) {
  return (
    <html lang="en">
      <body className="font-sans">
        <title>{BRAND.name}</title>
        <LonePage>
          <main>
            <PageProblem {...props} />
          </main>
        </LonePage>
      </body>
    </html>
  );
}
