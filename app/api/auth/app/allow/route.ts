import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { handleApiError } from "@/lib/errors/app-error";
import { AppSignInService } from "@/lib/services/app-sign-in.service";
import { readJson } from "@/lib/utils/read-json";
import { appRequestSchema } from "@/lib/validations/app-sign-in.schema";

/**
 * POST /api/auth/app/allow
 * The viewer lets Forgaya use their account. Gives the address that takes them back to it.
 */
export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession();
    const request = appRequestSchema.parse(await readJson(req));
    const redirectTo = await AppSignInService.allow(user.id, request);
    return NextResponse.json({ success: true, data: { redirectTo } });
  } catch (error) {
    return handleApiError(error);
  }
}
