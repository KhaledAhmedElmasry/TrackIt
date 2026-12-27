/**
 * A real MongoDB for the integration tests.
 *
 * They run only when TEST_MONGODB_URI is set, and only against this computer, so
 * they can never reach the live database. Each run makes its own database and
 * removes it at the end.
 */

import { randomUUID } from "crypto";
import { getMongoClientPromise } from "@/lib/db/mongodb";

const uri = process.env.TEST_MONGODB_URI;

if (uri && !/^mongodb:\/\/(localhost|127\.0\.0\.1)(:\d+)?\//.test(uri)) {
  throw new Error("TEST_MONGODB_URI has to be a MongoDB on this computer, such as mongodb://localhost:27017/");
}

export const hasTestDatabase = Boolean(uri);

export function useTestDatabase(): void {
  process.env.MONGODB_URI = uri;
  process.env.MONGODB_DB_NAME = `trackit_test_${randomUUID().slice(0, 8)}`;
  global._mongoClientPromise = undefined;
}

export async function removeTestDatabase(): Promise<void> {
  const client = await getMongoClientPromise();
  await client.db(process.env.MONGODB_DB_NAME).dropDatabase();
  await client.close();
  global._mongoClientPromise = undefined;
}
