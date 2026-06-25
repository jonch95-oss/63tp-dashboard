import { neon } from "@neondatabase/serverless";
import { drizzle } from "drizzle-orm/neon-http";
import * as schema from "./schema";

// Single shared Drizzle client over Neon's HTTP driver (fast cold starts on
// Vercel — no persistent socket). Reads DATABASE_URL lazily so that pure
// modules (parsers, utils) can be imported in tests without a DB configured.
let _db: ReturnType<typeof drizzle<typeof schema>> | null = null;

export function getDb() {
  if (_db) return _db;
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error(
      "DATABASE_URL is not set. Copy .env.example to .env.local and configure Neon.",
    );
  }
  const sql = neon(url);
  _db = drizzle(sql, { schema });
  return _db;
}

// Convenience proxy so callers can `import { db } from "@/db/client"` and use
// it like a normal Drizzle instance; the connection is created on first use.
export const db = new Proxy({} as ReturnType<typeof getDb>, {
  get(_target, prop) {
    const instance = getDb();
    // @ts-expect-error dynamic forward
    const value = instance[prop];
    return typeof value === "function" ? value.bind(instance) : value;
  },
});

export { schema };
