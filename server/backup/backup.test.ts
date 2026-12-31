import fs from "node:fs/promises";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { folderPlace, s3Place, secondPlace } from "./places";
import { filePlan, isDue, isDump, outdated } from "./plan";
import { pgEnv } from "./tools";

const name = (d: string, t = "0200") => `database/oprl-${d}-${t}.dump`;

describe("which backups are kept", () => {
  it("keeps 14 days, 8 weeks and 12 months", () => {
    const all: string[] = [];
    for (let i = 0; i < 500; i++) all.push(name(new Date(Date.UTC(2026, 11, 31) - i * 86_400_000).toISOString().slice(0, 10)));
    const kept = all.filter(n => !outdated(all).includes(n));
    expect(kept.slice(0, 14)).toEqual(all.slice(0, 14));
    expect(kept.length).toBeGreaterThanOrEqual(14 + 6 + 10);
    expect(kept.length).toBeLessThanOrEqual(34);
    expect(kept).toContain(name("2026-01-31"));
    expect(kept).not.toContain(name("2025-12-31"));
    // Cleaning up again changes nothing.
    expect(outdated(kept)).toEqual([]);
  });
  it("keeps the newest of one day, and never touches other files", () => {
    expect(outdated([name("2026-12-31", "0200"), name("2026-12-31", "1530"), "database/notes.txt"])).toEqual([name("2026-12-31", "0200")]);
    // Old ones stay when nothing newer was made.
    expect(outdated([name("2020-01-01")])).toEqual([]);
  });
  it("only knows its own file names", () => {
    expect(isDump(name("2026-12-31"))).toBe(true);
    for (const n of ["database/../../.env", "database/oprl-2026-12-31-0200.dump.part", "database/x.dump"]) expect(isDump(n)).toBe(false);
  });
});

describe("uploaded files", () => {
  const m = (...n: string[]) => new Map(n.map(x => [`files/uploads/${x}`, 10]));
  it("copies what is new or not complete", () => {
    const kept = new Map([["files/uploads/a", 10], ["files/uploads/b", 3]]);
    expect(filePlan(m("a", "b", "c"), kept, {}, "2026-12-31").copy).toEqual(["files/uploads/b", "files/uploads/c"]);
  });
  it("keeps a deleted file for 30 days", () => {
    const first = filePlan(m("a"), m("a", "old"), {}, "2026-12-01");
    expect(first).toMatchObject({ remove: [], gone: { "files/uploads/old": "2026-12-01" } });
    expect(filePlan(m("a"), m("a", "old"), first.gone, "2026-12-30").remove).toEqual([]);
    expect(filePlan(m("a"), m("a", "old"), first.gone, "2026-12-31").remove).toEqual(["files/uploads/old"]);
    // Back again: forgotten.
    expect(filePlan(m("a", "old"), m("a", "old"), first.gone, "2026-12-31").gone).toEqual({});
  });
  it("removes nothing when the upload folder is suddenly empty", () => {
    const images = new Map([["files/images/x", 1]]);
    expect(filePlan(images, new Map([...images, ...m("a")]), { "files/uploads/a": "2026-01-01" }, "2026-12-31").remove).toEqual([]);
  });
});

describe("when it runs", () => {
  const now = Date.now();
  const ago = (min: number, ok = false) => ({ ok, startedAt: new Date(now - min * 60_000) });
  it("runs once a night and tries again after a failure", () => {
    expect(isDue([], 1, 2, now)).toBe(false);
    expect(isDue([], 9, 2, now)).toBe(true);
    expect(isDue([ago(300, true)], 9, 2, now)).toBe(false);
    expect(isDue([ago(30)], 9, 2, now)).toBe(false);
    expect(isDue([ago(70)], 9, 2, now)).toBe(true);
    expect(isDue([ago(300), ago(200), ago(100)], 9, 2, now)).toBe(false);
  });
});

it("keeps the database password off the command line", () => {
  expect(pgEnv("postgresql://us%40er:p%2Fw@db.example:5433/oprl?sslmode=require")).toEqual({
    PGHOST: "db.example", PGPORT: "5433", PGUSER: "us@er", PGPASSWORD: "p/w", PGDATABASE: "oprl", PGSSLMODE: "require",
  });
});

describe("places", () => {
  let dir = "";
  const objects = new Map<string, Buffer>();
  let server: http.Server;
  beforeAll(async () => {
    dir = await fs.mkdtemp(path.join(os.tmpdir(), "oprl-backup-"));
    await fs.writeFile(path.join(dir, "source.bin"), Buffer.alloc(70_000, 7));
    // Just enough of S3 to hold files.
    server = http.createServer((req, res) => {
      const url = new URL(req.url!, "http://x");
      const key = decodeURIComponent(url.pathname.replace(/^\/bucket\/?/, ""));
      const parts: Buffer[] = [];
      req.on("data", d => parts.push(d)).on("end", () => {
        if (req.method === "PUT") objects.set(key, Buffer.concat(parts));
        if (req.method === "DELETE") objects.delete(key);
        if (req.method !== "GET") return void res.writeHead(req.method === "DELETE" ? 204 : 200).end();
        const hits = [...objects].filter(([k]) => k.startsWith(url.searchParams.get("prefix") ?? ""));
        res.setHeader("Content-Type", "application/xml");
        res.end(`<?xml version="1.0"?><ListBucketResult><IsTruncated>false</IsTruncated>${hits.map(([k, v]) => `<Contents><Key>${k}</Key><Size>${v.length}</Size></Contents>`).join("")}</ListBucketResult>`);
      });
    });
    await new Promise<void>(r => server.listen(0, "127.0.0.1", r));
  });
  afterAll(async () => {
    server.close();
    await fs.rm(dir, { recursive: true, force: true });
  });
  it.each(["folder", "s3"])("a %s holds, lists and removes files", async kind => {
    const place =
      kind === "folder"
        ? folderPlace(path.join(dir, "kept"))
        : s3Place({ endpoint: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, region: "auto", bucket: "bucket", keyId: "k", secret: "s", prefix: "oprl/" });
    expect((await place.list("files")).size).toBe(0);
    await place.put("files/uploads/a.pdf", path.join(dir, "source.bin"));
    await place.put(name("2026-12-31"), path.join(dir, "source.bin"));
    expect([...(await place.list("files"))]).toEqual([["files/uploads/a.pdf", 70_000]]);
    expect([...(await place.list("database"))]).toEqual([[name("2026-12-31"), 70_000]]);
    await place.remove("files/uploads/a.pdf");
    expect((await place.list("files")).size).toBe(0);
  });
  it("says what is missing from the settings", () => {
    expect(secondPlace({} as NodeJS.ProcessEnv)).toBeNull();
    expect(() => secondPlace({ BACKUP_S3_BUCKET: "b" } as unknown as NodeJS.ProcessEnv)).toThrow("BACKUP_S3_KEY_ID");
  });
});
