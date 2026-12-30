/**
 * Puts a backup back into the database that .env.local names.
 *
 *   npm run restore -- trackema-2027-01-03-0312.backup
 *
 * It refuses a database that has accounts already. With --replace the backup takes their place.
 */

import { readFileSync } from "node:fs";
import { parseArgs } from "node:util";
import { openBackup, restoreBackup } from "../lib/backup/backup-file.ts";
import { getDb, getMongoClientPromise } from "../lib/db/mongodb.ts";

const { values, positionals } = parseArgs({ allowPositionals: true, options: { replace: { type: "boolean" } } });

try {
  if (positionals.length !== 1) throw new Error("Name the file of the backup");
  const contents = openBackup(readFileSync(positionals[0]), process.env.MASTER_ENCRYPTION_KEY);
  const db = await getDb();
  const counts = await restoreBackup(db, contents, values);
  console.log(`Restored into "${db.databaseName}":`, counts);
  await (await getMongoClientPromise()).close();
} catch (error) {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
}
