import { list, put } from "@vercel/blob";
import { getDb } from "../db/mongodb";
import { packBackup } from "./backup-file";

const FOLDER = "backups/";
const KEPT_DAYS = 90;
/** A little under a week, because Vercel starts a job at any minute of its hour. */
const DUE_AFTER = 6.5 * 24 * 60 * 60 * 1000;

/** Whether the project is connected to a storage. Vercel sets one of these then. */
export function hasBackupStore(): boolean {
  return Boolean(process.env.BLOB_STORE_ID || process.env.BLOB_READ_WRITE_TOKEN);
}

async function isDue(): Promise<boolean> {
  // The storage deletes old files, so there are never more than fit in one answer
  const { blobs } = await list({ prefix: FOLDER });
  return blobs.every(({ uploadedAt }) => Date.now() - uploadedAt.getTime() > DUE_AFTER);
}

/** Saves a backup when the last one is a week old. A day that failed is made up for on the next. */
export async function saveBackupWhenDue(): Promise<{ saved: false } | { saved: true; name: string; bytes: number }> {
  if (!(await isDue())) return { saved: false };

  const db = await getDb();
  // Never let an empty or a wrong database look like a good backup
  if ((await db.collection("users").countDocuments({}, { limit: 1 })) === 0) {
    throw new Error("The database has no accounts, so no backup was saved");
  }
  const file = await packBackup(db, process.env.MASTER_ENCRYPTION_KEY);
  const [day, time] = new Date().toISOString().split("T");
  const name = `${FOLDER}trackema-${day}-${time.slice(0, 5).replace(":", "")}.backup`;
  await put(name, file, { access: "private", ttlDays: KEPT_DAYS, contentType: "application/octet-stream" });
  return { saved: true, name, bytes: file.length };
}
