import { expect, it } from "vitest";
import { cn } from "@/lib/utils/cn";

it("cn puts class names together and drops the empty ones", () => {
  expect(cn("base-class", false && "hidden", true && "active", undefined, null, "extra")).toBe("base-class active extra");
});
