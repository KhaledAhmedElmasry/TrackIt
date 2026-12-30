import { vi } from "vitest";
import "@testing-library/jest-dom/vitest";

/**
 * Setup file for Vitest test runs.
 * Extends expect with DOM matchers (e.g. toBeInTheDocument) from @testing-library/jest-dom.
 */


/** Route handlers are called without a server here, so nothing runs after their answer. */
vi.mock("next/server", async (original) => ({
  ...(await original<typeof import("next/server")>()),
  after: () => {},
}));
