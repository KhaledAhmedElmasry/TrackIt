import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Behind } from "@/components/layout/behind";
import { PageMotion } from "@/components/layout/page-motion";
import { useBigPicture } from "@/lib/client/big-picture";

const place = vi.hoisted(() => ({ pathname: "/", router: { push: vi.fn() } }));
vi.mock("next/navigation", () => ({ usePathname: () => place.pathname, useRouter: () => place.router }));

afterEach(cleanup);

describe("The frame of every page", () => {
  it("shows the picture of the page that is open, and takes it away with the page", () => {
    const Page = ({ path }: { path: string | null }) => (useBigPicture(path), null);
    const { container, rerender } = render(<><Behind /><Page path="/one.jpg" /></>);
    const shown = () => container.querySelector("img")?.getAttribute("src") ?? null;
    expect(shown()).toContain("one.jpg");
    rerender(<><Behind /><Page path="/two.jpg" /></>);
    expect(shown()).toContain("two.jpg");
    rerender(<Behind />);
    expect(shown()).toBeNull();
  });

  describe("sliding", () => {
    const animate = vi.fn();
    const calm = (matches: boolean) => vi.stubGlobal("matchMedia", () => ({ matches }));
    const go = (...pathnames: string[]) => {
      HTMLElement.prototype.animate = animate;
      animate.mockClear();
      const page = <PageMotion>page</PageMotion>;
      [place.pathname] = pathnames;
      const { rerender } = render(page);
      for (const pathname of pathnames.slice(1)) {
        place.pathname = pathname;
        rerender(<PageMotion>{pathname}</PageMotion>);
      }
      return animate.mock.calls.map(([[from]]) => from.translate);
    };
    afterEach(() => vi.unstubAllGlobals());

    it("comes from the right for a later page, and from the left on the way back", () => {
      calm(false);
      expect(go("/", "/lists", "/coming-soon", "/title/tv/101", "/coming-soon", "/")).toEqual([
        "40px",
        "40px",
        "40px",
        "-40px",
        "-40px",
      ]);
    });

    it("stays still when the search opens or closes while the viewer types", () => {
      calm(false);
      expect(go("/", "/search", "/lists", "/search")).toEqual([]);
    });

    it("comes from the right for a title out of the search, and back from the left", () => {
      calm(false);
      expect(go("/search", "/title/tv/101", "/search")).toEqual(["40px", "-40px"]);
    });

    it("stays still for somebody who asked for less motion", () => {
      calm(true);
      expect(go("/", "/lists")).toEqual([]);
    });
  });
});
