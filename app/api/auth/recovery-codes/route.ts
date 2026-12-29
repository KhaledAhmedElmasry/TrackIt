import { NextRequest, NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { isDatabaseUnreachable } from "@/lib/db/mongodb";
import { handleApiError, ServiceUnavailableError, ValidationError } from "@/lib/errors/app-error";
import { AuthService } from "@/lib/services/auth.service";
import { newRecoveryCodesSchema } from "@/lib/validations/auth.schema";

/**
 * POST /api/auth/recovery-codes
 * Makes ten new recovery codes and ends the old ones. They are shown only this once.
 */
export async function POST(req: NextRequest) {
  try {
    const { user } = await requireSession();

    const body = await req.json().catch(() => {
      throw new ValidationError("The request is not valid JSON");
    });
    const { password } = newRecoveryCodesSchema.parse(body);

    const recoveryCodes = await AuthService.replaceRecoveryCodes(user.id, password);
    return NextResponse.json(
      { success: true, data: { recoveryCodes } },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleApiError(isDatabaseUnreachable(error) ? new ServiceUnavailableError() : error);
  }
}
