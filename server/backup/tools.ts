import { spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

/** PostgreSQL's own programs. PG_BIN names their folder when they are not on the PATH. */
function program(name: string): string {
  if (process.env.PG_BIN) return path.join(process.env.PG_BIN, name);
  if (process.platform === "win32") {
    const base = path.join(process.env.ProgramFiles || "C:\\Program Files", "PostgreSQL");
    const versions = fs.existsSync(base) ? fs.readdirSync(base).sort((a, b) => Number(b) - Number(a)) : [];
    for (const v of versions) {
      const file = path.join(base, v, "bin", `${name}.exe`);
      if (fs.existsSync(file)) return file;
    }
  }
  return name;
}

/** The connection as environment variables, so the password is never on a command line others can read. */
export function pgEnv(url: string): Record<string, string> {
  const u = new URL(url);
  const env: Record<string, string> = {
    PGHOST: u.hostname.replace(/^\[|\]$/g, ""),
    PGPORT: u.port || "5432",
    PGUSER: decodeURIComponent(u.username),
    PGPASSWORD: decodeURIComponent(u.password),
    PGDATABASE: decodeURIComponent(u.pathname.slice(1)),
  };
  const ssl = u.searchParams.get("sslmode");
  if (ssl) env.PGSSLMODE = ssl;
  return env;
}

function run(name: string, args: string[], env: Record<string, string> = {}): Promise<string> {
  return new Promise((resolve, reject) => {
    const child = spawn(program(name), args, { windowsHide: true, env: { ...process.env, ...env } });
    const out: Buffer[] = [];
    let err = "";
    child.stdout.on("data", d => out.push(d));
    child.stderr.on("data", d => (err = (err + d).slice(-2000)));
    child.on("error", (e: NodeJS.ErrnoException) =>
      reject(e.code === "ENOENT" ? new Error(`${name} was not found. Install the PostgreSQL client tools, or set PG_BIN to their folder.`) : e)
    );
    child.on("close", code => (code === 0 ? resolve(Buffer.concat(out).toString("utf8")) : reject(new Error(`${name}: ${err.trim().slice(0, 500) || `exit ${code}`}`))));
  });
}

const database = () => {
  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");
  return pgEnv(process.env.DATABASE_URL);
};

/** The whole database into `file`, then read back to see that it is complete. */
export async function dumpDatabase(file: string): Promise<void> {
  await run("pg_dump", ["--format=custom", "--no-owner", "--no-privileges", "--file", file], database());
  const contents = await run("pg_restore", ["--list", file]);
  for (const table of ["enquiries", "products", "quotes", "orders"])
    if (!new RegExp(`TABLE DATA \\S+ ${table} `).test(contents)) throw new Error(`The backup file is not complete: ${table} is missing.`);
}

/** The whole database as SQL text. */
export const sqlDump = () => run("pg_dump", ["--no-owner", "--no-privileges"], database());
