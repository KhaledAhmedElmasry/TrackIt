import { type ReactNode, Suspense } from "react";
import { FirstRunDialog } from "@/components/auth/first-run-dialog";
import { UnverifiedNotice } from "@/components/auth/unverified-notice";
import { SourceLink } from "@/components/brand/source-link";
import { Behind } from "@/components/layout/behind";
import { Menu } from "@/components/layout/menu";
import { PageMotion } from "@/components/layout/page-motion";
import { OfflineNotice } from "@/components/pwa/offline-context";
import { SearchProvider } from "@/components/search/search-context";
import { SaveProblem } from "@/components/tracking/save-problem";
import { PageLoading } from "@/components/ui/page";

/** Every page of the site itself: the menu with the search, and the page. */
export default function MainLayout({ children }: { children: ReactNode }) {
  return (
    <SearchProvider>
      <div className="isolate">
        <FirstRunDialog />
        <SaveProblem />
        <Behind />
        <div className="relative flex min-h-dvh flex-col overflow-x-clip md:pl-[270px]">
          <div className="flex max-w-page flex-1 flex-col gap-5 px-4 pb-[calc(env(safe-area-inset-bottom,0px)+112px)] md:pt-5 md:pr-5 md:pb-8 md:pl-0">
            <Suspense>
              <Menu />
            </Suspense>
            <div className="flex flex-col gap-3 empty:hidden">
              <OfflineNotice />
              <UnverifiedNotice />
            </div>
            <div className="flex min-w-0 flex-1 flex-col">
              <Suspense fallback={<PageLoading />}>
                <PageMotion>
                  <Suspense fallback={<PageLoading />}>{children}</Suspense>
                </PageMotion>
              </Suspense>
            </div>
            <footer className="pt-6 quiet text-sm">
              Movie and series data from TMDB. Not endorsed or certified by TMDB. <SourceLink />
            </footer>
          </div>
        </div>
      </div>
    </SearchProvider>
  );
}
