import type { Metadata } from "next";
import { AuthPage } from "@/components/auth/auth-page";
import { LonePage } from "@/components/layout/lone-page";
import { ButtonLink } from "@/components/ui/button";

export const metadata: Metadata = { title: "No page here" };

export default function NotFound() {
  return (
    <LonePage>
      <main>
        <AuthPage
          title="There is no page at this address"
          text="It may be typed wrong, or the page is gone. Your lists are not touched."
        >
          <div className="flex flex-col gap-3">
            <ButtonLink isWide href="/">
              Open Home
            </ButtonLink>
            <ButtonLink isWide look="second" href="/search">
              Find a title
            </ButtonLink>
          </div>
        </AuthPage>
      </main>
    </LonePage>
  );
}
