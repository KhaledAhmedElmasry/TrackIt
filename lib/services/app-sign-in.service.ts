/**
 * Signing in to Forgaya through the Website
 *
 * The viewer agrees in their own browser. That sends Forgaya a code, which it changes for
 * a sign-in of its own. The code goes through the browser, so it is only good once, for
 * two minutes, and together with the secret that only Forgaya knows (PKCE, RFC 7636).
 */

import { createHash } from "crypto";
import { ObjectId } from "mongodb";
import { createSession } from "../auth/session";
import { getDb } from "../db/mongodb";
import { ForbiddenError } from "../errors/app-error";
import type { AppSignInDocument, UserDocument } from "../models/types";
import { generateRandomToken, hashToken } from "../security/crypto";
import type { AppRequest } from "../validations/app-sign-in.schema";

const CODE_TTL_MS = 2 * 60 * 1000;

const collection = async () => (await getDb()).collection<AppSignInDocument>("app_sign_ins");

/** Where the browser has to go back to, with the answer for Forgaya. */
export function answerAddress({ redirect_uri, state }: AppRequest, answer: Record<string, string>): string {
  return `${redirect_uri}?${new URLSearchParams({ ...answer, state })}`;
}

export class AppSignInService {
  /** The viewer agreed. Gives the address on their computer that takes the code to Forgaya. */
  static async allow(userId: string, request: AppRequest): Promise<string> {
    const code = generateRandomToken(32);
    const now = Date.now();
    await (await collection()).insertOne({
      codeHash: hashToken(code),
      userId: new ObjectId(userId),
      redirectUri: request.redirect_uri,
      codeChallenge: request.code_challenge,
      expiresAt: new Date(now + CODE_TTL_MS),
      createdAt: new Date(now),
    });
    return answerAddress(request, { code });
  }

  /** Changes a code for a sign-in. Whatever comes of it, the code is used up. */
  static async signIn(params: {
    code: string;
    codeVerifier: string;
    redirectUri: string;
    userAgent?: string;
    ip?: string;
  }): Promise<{ sessionToken: string; user: { id: string; email: string; isVerified: boolean } }> {
    const { code, codeVerifier, redirectUri, userAgent, ip } = params;
    const kept = await (await collection()).findOneAndDelete({ codeHash: hashToken(code) });
    const challenge = createHash("sha256").update(codeVerifier).digest("base64url");
    const isGood =
      kept !== null &&
      kept.expiresAt.getTime() > Date.now() &&
      kept.codeChallenge === challenge &&
      kept.redirectUri === redirectUri;

    const user = isGood
      ? await (await getDb())
          .collection<UserDocument>("users")
          .findOne({ _id: kept.userId }, { projection: { email: 1, isVerified: 1 } })
      : null;
    if (!user) throw new ForbiddenError("This sign-in is too old. Please start again in Forgaya.");

    return {
      sessionToken: await createSession(user._id, userAgent, ip),
      user: { id: user._id.toHexString(), email: user.email, isVerified: user.isVerified },
    };
  }
}
