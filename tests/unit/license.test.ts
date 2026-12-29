import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { BRAND } from "@/lib/brand";
import lock from "../../package-lock.json";
import project from "../../package.json";

describe("The license", () => {
  it("is AGPL-3.0, named the same everywhere", () => {
    expect(readFileSync("LICENSE", "utf8")).toMatch(/^\s*GNU AFFERO GENERAL PUBLIC LICENSE\s+Version 3, 19 November 2007/);
    expect(project).toHaveProperty("license", "AGPL-3.0-only");
    expect(lock.packages[""]).toHaveProperty("license", "AGPL-3.0-only");
  });

  // Section 13: whoever uses the site has to be offered its code
  it("offers the code at the bottom of every page", () => {
    expect(BRAND.source).toMatch(/^https:\/\/github\.com\/KhaledAhmedElmasry\//);
    expect(readFileSync("app/(main)/layout.tsx", "utf8")).toContain("<SourceLink />");
  });
});
