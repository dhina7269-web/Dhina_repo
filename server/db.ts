import { eq } from "drizzle-orm";
import { drizzle } from "drizzle-orm/postgres-js";
import postgres from "postgres";
import { InsertUser, users } from "../drizzle/schema";

function createDb(uri: string) {
  // Supabase needs TLS, and its transaction pooler (port 6543) does not
  // support prepared statements.
  const isSupabase = /supabase\.(co|com)/.test(uri);
  const viaPooler = /:6543\//.test(uri) || /pooler\.supabase/.test(uri);
  const client = postgres(uri, {
    ...(isSupabase ? { ssl: "require" as const } : {}),
    ...(viaPooler ? { prepare: false } : {}),
    max: 10,
    idle_timeout: 240,
    connect_timeout: 10,
  });
  return drizzle(client);
}

let _db: ReturnType<typeof createDb> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = createDb(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function requireDb() {
  const db = await getDb();
  if (!db) throw new Error("Database is not available (set DATABASE_URL)");
  return db;
}

export async function getUserByEmail(email: string) {
  const db = await requireDb();
  const rows = await db.select().from(users).where(eq(users.email, email.trim().toLowerCase())).limit(1);
  return rows[0];
}

export async function getUserById(id: number) {
  const db = await requireDb();
  const rows = await db.select().from(users).where(eq(users.id, id)).limit(1);
  return rows[0];
}

export async function createUser(user: InsertUser) {
  const db = await requireDb();
  await db.insert(users).values({ ...user, email: user.email.trim().toLowerCase() });
  return getUserByEmail(user.email);
}
