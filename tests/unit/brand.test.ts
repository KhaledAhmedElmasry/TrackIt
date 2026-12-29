// @vitest-environment node
import { globSync, readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import manifest from "@/app/manifest";
import { BRAND } from "@/lib/brand";
import { EmailService } from "@/lib/services/email.service";
import { envSchema } from "@/lib/validations/env.schema";

/** Screens that are not rebuilt yet. Only take names away from here. */
const STILL_OLD: string[] = [
  "app/(auth)/login/page.tsx",
  "app/(auth)/signup/page.tsx",
  "app/(auth)/verify-email/page.tsx",
  "app/api/notifications/test-push/route.ts",
];
// The name in a comment is about the code, not for visitors
const withoutComments = (source: string) => source.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm, "");

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

describe("The name of the site", () => {
  it("is written in one place", () => {
    const files = globSync("{app,components,lib}/**/*.{ts,tsx}")
      .map((file) => file.replaceAll("\\", "/"))
      .filter((file) => file !== "lib/brand.ts");
    const found = files.filter((file) => /TrackIt|Trackema/.test(withoutComments(readFileSync(file, "utf8"))));
    expect(found.sort()).toEqual([...STILL_OLD].sort());
  });

  it("is in the installed app", () => {
    expect(manifest()).toMatchObject({ name: BRAND.name, short_name: BRAND.name, description: BRAND.description });
  });

  it("is who the emails come from", async () => {
    vi.stubEnv("BREVO_API_KEY", "a-made-up-key");
    vi.stubEnv("BREVO_SENDER_EMAIL", "sender@example.com");
    vi.stubEnv("BREVO_SENDER_NAME", "");
    vi.stubEnv("APP_URL", "https://example.com");
    const send = vi.spyOn(globalThis, "fetch").mockResolvedValue(new Response("{}"));

    await EmailService.sendVerificationEmail("viewer@example.com", "token-1");
    await EmailService.sendPasswordResetEmail("viewer@example.com", "token-2");

    const mails = send.mock.calls.map(([, options]) => JSON.parse(String(options!.body)));
    expect(mails.map(({ subject }) => subject)).toEqual([
      `Confirm your email for ${BRAND.name}`,
      `Reset your ${BRAND.name} password`,
    ]);
    for (const [at, address] of ["/verify-email?token=token-1", "/reset-password?token=token-2"].entries()) {
      const { sender, htmlContent, textContent } = mails[at];
      expect(sender.name).toBe(BRAND.name);
      expect(htmlContent).toContain(`href="https://example.com${address}"`);
      expect(textContent).toContain(`https://example.com${address}`);
      expect(htmlContent).toContain(BRAND.name);
      expect(textContent).toContain("30 minutes");
    }
  });

  it("is the default sender name", () => {
    expect(envSchema.shape.BREVO_SENDER_NAME.parse(undefined)).toBe(BRAND.name);
  });
});
