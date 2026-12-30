import { NextRequest, NextResponse } from "next/server";
import { renewSession, requireSession } from "@/lib/auth/session";
import { handleApiError } from "@/lib/errors/app-error";
import { checkInPassing } from "@/lib/services/check-in-passing";
import { SyncService } from "@/lib/services/sync.service";
import { readJson } from "@/lib/utils/read-json";
import { syncSchema } from "@/lib/validations/sync.schema";

/**
 * GET /api/sync
 * Everything that Forgaya has to know about the account, in one answer.
 */
export async function GET() {
  try {
    const session = await requireSession();
    await renewSession(session);
    checkInPassing(session);

    const data = await SyncService.getAccount(session.user);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}

/**
 * POST /api/sync
 * Saves what was watched in Forgaya and where the viewer stopped.
 */
export async function POST(req: NextRequest) {
  try {
    const session = await requireSession();
    await renewSession(session);

    const { changes } = syncSchema.parse(await readJson(req));

    const data = await SyncService.applyChanges(session.user.id, changes);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleApiError(error);
  }
}
