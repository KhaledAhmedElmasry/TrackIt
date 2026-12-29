import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth/session";
import { TrackingService } from "@/lib/services/tracking.service";
import { handleApiError } from "@/lib/errors/app-error";

/**
 * GET /api/tracking/home
 * Home screen summary: in-progress series, upcoming episodes and list counts.
 */
export async function GET() {
  try {
    const session = await requireSession();

    const summary = await TrackingService.getHomeSummary(session.user.id);
    return NextResponse.json({ success: true, data: summary });
  } catch (error) {
    return handleApiError(error);
  }
}
