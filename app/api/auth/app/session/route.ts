import { NextRequest, NextResponse } from "next/server";
import { setSessionCookie } from "@/lib/auth/session";
import { handleApiError } from "@/lib/errors/app-error";
import { AppSignInService } from "@/lib/services/app-sign-in.service";
import { readJson } from "@/lib/utils/read-json";
import { getClientIp } from "@/lib/utils/request-ip";
import { appSessionSchema } from "@/lib/validations/app-sign-in.schema";

/**
 * POST /api/auth/app/session
 * Forgaya changes the code that the browser brought for a sign-in of its own. The answer
 * is the same as that of /api/auth/login.
 */
export async function POST(req: NextRequest) {
  try {
    const proof = appSessionSchema.parse(await readJson(req));
    const { sessionToken, user } = await AppSignInService.signIn({
      ...proof,
      ip: getClientIp(req),
      userAgent: req.headers.get("user-agent") || undefined,
    });
    await setSessionCookie(sessionToken);
    return NextResponse.json({ success: true, data: { user } });
  } catch (error) {
    return handleApiError(error);
  }
}
