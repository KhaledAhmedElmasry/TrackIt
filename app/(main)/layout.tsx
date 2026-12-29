import { type ReactNode, Suspense } from "react";
import { FirstRunDialog } from "@/components/auth/first-run-dialog";
import { UnverifiedNotice } from "@/components/auth/unverified-notice";
import { SourceLink } from "@/components/brand/source-link";
import { Menu } from "@/components/layout/menu";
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
      <div className="flex min-h-dvh flex-col md:pl-[250px]">
        <Suspense fallback={<div className="h-[76px] md:h-[100px]" />}>
          <TopBar />
        </Suspense>
        <div className="flex max-w-[1600px] flex-1 flex-col gap-6 px-4 pt-1 pb-[calc(env(safe-area-inset-bottom,0px)+112px)] md:pr-10 md:pb-8 md:pl-0">
          <OfflineNotice />
          <UnverifiedNotice />
          <main className="min-w-0 flex-1">
            <Suspense fallback={<PageLoading />}>{children}</Suspense>
          </main>
          <footer className="pt-4 text-info text-sm">
            Movie and series data from TMDB. Not endorsed or certified by TMDB. <SourceLink />
          </footer>
        </div>
      </div>
    </SearchProvider>
  );
}
