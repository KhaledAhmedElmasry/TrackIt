import { type ReactNode, Suspense } from "react";
import { FirstRunDialog } from "@/components/auth/first-run-dialog";
import { UnverifiedNotice } from "@/components/auth/unverified-notice";
import { SourceLink } from "@/components/brand/source-link";
import { Behind } from "@/components/layout/behind";
import { Menu } from "@/components/layout/menu";
import { PageMotion } from "@/components/layout/page-motion";
import { TopBar } from "@/components/layout/top-bar";
import { OfflineNotice } from "@/components/pwa/offline-context";
import { SearchProvider } from "@/components/search/search-context";
import { SaveProblem } from "@/components/tracking/save-problem";
import { PageLoading } from "@/components/ui/page";

/** Every page of the site itself: the menu, the search at the top, and the page. */
export default function MainLayout({ children }: { children: ReactNode }) {
  return (
    <SearchProvider>
      <FirstRunDialog />
      <SaveProblem />
      <Suspense>
        <Menu />
      </Suspense>
      <div className="relative isolate flex min-h-dvh flex-col overflow-x-clip md:pl-[250px]">
        <Behind />
        <Suspense fallback={<div className="h-[76px] md:h-[100px]" />}>
          <TopBar />
        </Suspense>
        <div className="flex max-w-[1600px] flex-1 flex-col gap-6 px-4 pt-1 pb-[calc(env(safe-area-inset-bottom,0px)+112px)] md:pr-10 md:pb-8 md:pl-0">
          <div className="peer flex flex-col gap-3 empty:hidden">
            <OfflineNotice />
            <UnverifiedNotice />
          </div>
          <div className="flex min-w-0 flex-1 flex-col peer-empty:[--beside-search:-70px]">
            <Suspense fallback={<PageLoading />}>
              <PageMotion>
                <Suspense fallback={<PageLoading />}>{children}</Suspense>
              </PageMotion>
            </Suspense>
          </div>
          <footer className="pt-6 text-info text-sm">
            Movie and series data from TMDB. Not endorsed or certified by TMDB. <SourceLink />
          </footer>
        </div>
      </div>
    </SearchProvider>
  );
}
