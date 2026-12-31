/**
 * The backup of the database in one file, and the way back.
 *
 * A file holds what can not be made again: accounts, their lists and their notifications.
 * Sign-ins, codes and the copies of TMDB's answers stay out. They end by themselves, and a
 * sign-in must not come back to life.
 *
 * It is one line of MongoDB's Extended JSON for each document, packed with gzip and closed
 * with AES-256-GCM. A wrong key, a changed byte or a missing end is noticed before anything
 * is written.
 *
 * Imports have their endings here, because Node runs scripts/restore-backup.ts as it is.
 */

import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import { createGzip, gunzipSync } from "node:zlib";
import { Readable } from "node:stream";
import { BSON, type Db, type Document } from "mongodb";
import { BRAND } from "../brand.ts";
import { ensureIndexes } from "../db/init-indexes.ts";

const COLLECTIONS = ["users", "tracked_items", "notifications"] as const;
type Name = (typeof COLLECTIONS)[number];

export type BackupContents = Record<Name, Document[]>;
export type BackupCounts = Record<Name, number>;

/** Every file starts with this. The last sign is the version of the shape, and it never follows the name of the site. */
const START = Buffer.from("WATCHLIST-BACKUP-1");
const IV_LENGTH = 12;
const TAG_LENGTH = 16;
const FEW = 1000;

function keyOf(hex: string | undefined): Buffer {
  if (!hex || !/^[0-9a-f]{64}$/i.test(hex)) throw new Error("MASTER_ENCRYPTION_KEY has to be 64 hexadecimal characters");
  return Buffer.from(hex, "hex");
}

async function* linesOf(db: Db) {
  for (const name of COLLECTIONS) {
    for await (const document of db.collection(name).find()) {
      yield `${BSON.EJSON.stringify([name, document], { relaxed: false })}\n`;
    }
  }
}

export async function packBackup(db: Db, keyHex: string | undefined): Promise<Buffer> {
  const key = keyOf(keyHex);
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv("aes-256-gcm", key, iv).setAAD(START);
  const parts: Buffer[] = [START, iv];
  for await (const part of Readable.from(linesOf(db)).compose(createGzip())) parts.push(cipher.update(part));
  parts.push(cipher.final(), cipher.getAuthTag());
  return Buffer.concat(parts);
}

export function openBackup(file: Buffer, keyHex: string | undefined): BackupContents {
  const from = START.length + IV_LENGTH;
  if (file.length < from + TAG_LENGTH || !file.subarray(0, START.length).equals(START)) {
    throw new Error(`This file is not a backup of ${BRAND.name}`);
  }
  const decipher = createDecipheriv("aes-256-gcm", keyOf(keyHex), file.subarray(START.length, from))
    .setAAD(START)
    .setAuthTag(file.subarray(-TAG_LENGTH));
  let packed: Buffer;
  try {
    packed = Buffer.concat([decipher.update(file.subarray(from, -TAG_LENGTH)), decipher.final()]);
  } catch {
    throw new Error("The file is damaged, or MASTER_ENCRYPTION_KEY is not the key it was made with");
  }

  const contents: BackupContents = { users: [], tracked_items: [], notifications: [] };
  for (const line of gunzipSync(packed).toString("utf8").split("\n")) {
    if (!line) continue;
    const [name, document] = BSON.EJSON.parse(line, { relaxed: false }) as [Name, Document];
    contents[name].push(document);
  }
  return contents;
}

/**
 * Puts a backup into the database. Everything is written beside the old collections first, and
 * takes their place only when all of it is there.
 */
export async function restoreBackup(db: Db, contents: BackupContents, { replace = false } = {}): Promise<BackupCounts> {
  if (!replace && (await db.collection("users").countDocuments({}, { limit: 1 })) > 0) {
    throw new Error("The database has accounts already. Add --replace to put the backup in their place");
  }

  const beside = (name: Name) => `restore_${name}`;
  for (const name of COLLECTIONS) {
    await db.collection(beside(name)).drop();
    await db.createCollection(beside(name));
    for (let from = 0; from < contents[name].length; from += FEW) {
      await db.collection(beside(name)).insertMany(contents[name].slice(from, from + FEW));
    }
  }
  for (const name of COLLECTIONS) await db.renameCollection(beside(name), name, { dropTarget: true });
  await ensureIndexes(db);

  return Object.fromEntries(COLLECTIONS.map((name) => [name, contents[name].length])) as BackupCounts;
}
