import { NextRequest, NextResponse, connection } from "next/server";
import { refuseWithoutCronSecret } from "@/lib/auth/cron-secret";
import { hasBackupStore, saveBackupWhenDue } from "@/lib/backup/backup-store";

export const maxDuration = 300;

/**
 * GET /api/cron/backup
 * Called every day (vercel.json). Saves an encrypted backup when the last one is a week old.
 */
export async function GET(req: NextRequest) {
  await connection();
  const refusal = refuseWithoutCronSecret(req);
  if (refusal) return refusal;

  if (!hasBackupStore()) {
    console.error("Backup failed: the project is not connected to a private Blob storage. See SETUP.md, step 6.");
    return NextResponse.json({ success: false, error: "No storage is connected" }, { status: 503 });
  }
  try {
    return NextResponse.json({ success: true, data: await saveBackupWhenDue() });
  } catch (error) {
    console.error("Backup failed:", error);
    return NextResponse.json({ success: false, error: "The backup was not saved" }, { status: 500 });
  }
}
