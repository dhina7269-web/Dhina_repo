/**
 * Create a staff login, or reset an existing one's password.
 *
 *   pnpm admin:create --email you@company.com --name "Your Name" [--role admin|staff]
 *       Asks for the password twice (typing is hidden).
 *   pnpm admin:create --email you@company.com --name "Your Name" --generate
 *       Makes a random temporary password and prints it once.
 *   pnpm admin:create --email you@company.com --reset [--generate]
 *       Sets a new password and signs that user out everywhere.
 *   pnpm admin:create --email you@company.com --reset-2fa
 *       Turns off two-factor (e.g. a lost phone) and signs that user out
 *       everywhere; they sign in with just the password and set it up again.
 */
import "dotenv/config";
import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { users } from "../drizzle/schema";
import { hashPassword, passwordProblem } from "../server/auth/password";
import { endAllSessions } from "../server/auth/session";
import { createUser, getUserByEmail, requireDb } from "../server/db";
import { logActivity } from "../server/activity/store";

function arg(name: string): string | undefined {
  const i = process.argv.indexOf(`--${name}`);
  return i > -1 ? process.argv[i + 1] : undefined;
}
const flag = (name: string) => process.argv.includes(`--${name}`);

function askHidden(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const stdin = process.stdin;
    if (!stdin.isTTY) return reject(new Error("No terminal to type a password in; use --generate."));
    process.stdout.write(prompt);
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding("utf8");
    let value = "";
    const onData = (ch: string) => {
      for (const c of ch) {
        if (c === "\r" || c === "\n") {
          stdin.setRawMode(false);
          stdin.pause();
          stdin.off("data", onData);
          process.stdout.write("\n");
          return resolve(value);
        }
        if (c === "\u0003") process.exit(130);
        if (c === "\u007f" || c === "\b") value = value.slice(0, -1);
        else value += c;
      }
    };
    stdin.on("data", onData);
  });
}

async function choosePassword(): Promise<{ password: string; generated: boolean }> {
  if (flag("generate")) {
    // 16 random characters with letters and digits, always meeting the rules.
    return { password: randomBytes(12).toString("base64url") + "a7", generated: true };
  }
  for (;;) {
    const a = await askHidden("Password: ");
    const problem = passwordProblem(a);
    if (problem) { console.log(problem); continue; }
    const b = await askHidden("Repeat password: ");
    if (a !== b) { console.log("The passwords do not match."); continue; }
    return { password: a, generated: false };
  }
}

async function main() {
  const email = arg("email")?.trim().toLowerCase();
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error("Give a valid --email.");
  const existing = await getUserByEmail(email);

  if (flag("reset-2fa")) {
    if (!existing) throw new Error(`No login exists for ${email}.`);
    const db = await requireDb();
    await db.update(users).set({ totpEnabled: false, totpSecret: null, smsTwoFactor: false }).where(eq(users.id, existing.id));
    await endAllSessions(existing.id);
    await logActivity({ action: "updated", entityType: "user", entityId: existing.id, userId: existing.id, changes: { twoFactor: "disabled from the server" } });
    console.log(`Two-factor turned off for ${email}. They can sign in with their password.`);
    return;
  }

  if (flag("reset")) {
    if (!existing) throw new Error(`No login exists for ${email}.`);
    const { password, generated } = await choosePassword();
    const db = await requireDb();
    await db.update(users).set({ passwordHash: await hashPassword(password), active: true }).where(eq(users.id, existing.id));
    await endAllSessions(existing.id);
    console.log(`Password reset for ${email}.`);
    if (generated) console.log(`Temporary password (shown once): ${password}`);
    return;
  }

  if (existing) throw new Error(`A login for ${email} already exists. Use --reset to set a new password.`);
  const name = arg("name")?.trim();
  if (!name) throw new Error('Give --name "Full Name".');
  const role = (arg("role") ?? "admin") as "admin" | "staff";
  if (role !== "admin" && role !== "staff") throw new Error("--role must be admin or staff.");
  const { password, generated } = await choosePassword();
  await createUser({ email, name, role, passwordHash: await hashPassword(password) });
  console.log(`Created ${role} login for ${name} <${email}>.`);
  if (generated) console.log(`Temporary password (shown once): ${password}`);
}

main()
  .then(() => process.exit(0))
  .catch(err => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
