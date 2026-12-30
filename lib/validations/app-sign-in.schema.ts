/**
 * Zod Schemas for Signing in to Forgaya through the Website
 *
 * The page that Forgaya opens in the browser has the names of OAuth 2 (RFC 6749 and 7636).
 */

import { z } from "zod";

/** Forgaya listens on the viewer's own computer, on a port that is free (RFC 8252, 7.3). */
const redirectUri = z.string().refine(
  (address) => {
    const port = Number(/^http:\/\/127\.0\.0\.1:(\d{4,5})\/signed-in$/.exec(address)?.[1]);
    return port >= 1024 && port <= 65535;
  },
  { message: "This is not the address of Forgaya on this computer" }
);

export const appRequestSchema = z.object({
  response_type: z.literal("code"),
  client_id: z.literal("forgaya"),
  redirect_uri: redirectUri,
  state: z.string().regex(/^[\w-]{16,200}$/),
  // SHA-256 in base64url
  code_challenge: z.string().regex(/^[\w-]{43}$/),
  code_challenge_method: z.literal("S256"),
});

export type AppRequest = z.infer<typeof appRequestSchema>;

export const appSessionSchema = z.object({
  code: z.string().min(1).max(200),
  codeVerifier: z.string().regex(/^[\w.~-]{43,128}$/),
  redirectUri,
});
