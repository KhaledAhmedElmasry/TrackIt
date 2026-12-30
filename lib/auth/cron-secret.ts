import { timingSafeEqual } from "crypto";
import { NextResponse, type NextRequest } from "next/server";

function secretMatches(provided: string | null, expected: string): boolean {
  if (!provided) return false;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** What to answer when a call does not come from Vercel's schedule or the owner. Null when it does. */
export function refuseWithoutCronSecret(req: NextRequest): NextResponse | null {
  const expected = process.env.CRON_SECRET;
  if (!expected) {
    return NextResponse.json(
      { success: false, error: "CRON_SECRET environment variable is not configured" },
      { status: 500 }
    );
  }

  const authorization = req.headers.get("authorization");
  const bearer = authorization?.startsWith("Bearer ") ? authorization.slice(7) : null;
  if (secretMatches(bearer, expected) || secretMatches(req.headers.get("x-cron-secret"), expected)) return null;
  return NextResponse.json({ success: false, error: "Unauthorized: Invalid cron secret" }, { status: 401 });
}
