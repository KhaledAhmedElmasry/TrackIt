import { expect, it } from "vitest";
import nextConfig from "@/next.config";

it("opens Home for a saved link to Picks, which is gone", async () => {
  expect(await nextConfig.redirects!()).toEqual([{ source: "/recommendations", destination: "/", permanent: false }]);
});
