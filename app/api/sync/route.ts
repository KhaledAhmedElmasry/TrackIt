import { NextRequest, NextResponse } from "next/server";
import { renewSession, requireSession } from "@/lib/auth/session";
import { isDatabaseUnreachable } from "@/lib/db/mongodb";
import { handleApiError, ServiceUnavailableError, ValidationError } from "@/lib/errors/app-error";
import { SyncService } from "@/lib/services/sync.service";
import { syncSchema } from "@/lib/validations/sync.schema";

function handleSyncError(error: unknown): NextResponse {
  return handleApiError(isDatabaseUnreachable(error) ? new ServiceUnavailableError() : error);
}

/**
 * GET /api/sync
 * Everything that Forgaya has to know about the account, in one answer.
 */
export async function GET() {
  try {
    const session = await requireSession();
    await renewSession(session);

    const data = await SyncService.getAccount(session.user);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleSyncError(error);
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

    const body = await req.json().catch(() => {
      throw new ValidationError("The request is not valid JSON");
    });
    const { changes } = syncSchema.parse(body);

    const data = await SyncService.applyChanges(session.user.id, changes);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    return handleSyncError(error);
  }
}
