import { createReadStream } from "node:fs";
import fs from "node:fs/promises";
import path from "node:path";
import { DeleteObjectCommand, ListObjectsV2Command, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";

/** Somewhere backups are kept. Names use "/" and never start with one. */
export type Place = {
  label: string;
  /** Name → size in bytes. */
  list(folder: string): Promise<Map<string, number>>;
  put(name: string, file: string): Promise<void>;
  remove(name: string): Promise<void>;
};

export function folderPlace(root: string): Place {
  return {
    label: root,
    async list(folder) {
      const found = new Map<string, number>();
      const walk = async (rel: string) => {
        const entries = await fs.readdir(path.join(root, rel), { withFileTypes: true }).catch((e: NodeJS.ErrnoException) => {
          if (e.code === "ENOENT") return [];
          throw e;
        });
        for (const e of entries) {
          const name = `${rel}/${e.name}`;
          if (e.isDirectory()) await walk(name);
          else if (e.isFile() && !e.name.endsWith(".part")) found.set(name, (await fs.stat(path.join(root, name))).size);
        }
      };
      await walk(folder);
      return found;
    },
    async put(name, file) {
      const to = path.join(root, name);
      await fs.mkdir(path.dirname(to), { recursive: true, mode: 0o700 });
      // Under another name until it is complete: a copy cut short is never taken for a backup.
      await fs.copyFile(file, `${to}.part`);
      await fs.chmod(`${to}.part`, 0o600);
      await fs.rename(`${to}.part`, to);
    },
    remove: name => fs.rm(path.join(root, name), { force: true }),
  };
}

export type S3Settings = { endpoint?: string; region: string; bucket: string; keyId: string; secret: string; prefix: string };

/** Any S3-compatible storage: Amazon S3, Cloudflare R2, Backblaze B2, Wasabi. */
export function s3Place(s: S3Settings): Place {
  const client = new S3Client({
    region: s.region,
    endpoint: s.endpoint,
    forcePathStyle: Boolean(s.endpoint),
    credentials: { accessKeyId: s.keyId, secretAccessKey: s.secret },
    // Not every S3-compatible service knows the newer checksums.
    requestChecksumCalculation: "WHEN_REQUIRED",
    responseChecksumValidation: "WHEN_REQUIRED",
  });
  const Bucket = s.bucket;
  return {
    label: `${s.bucket}${s.endpoint ? ` (${new URL(s.endpoint).hostname})` : " (Amazon S3)"}`,
    async list(folder) {
      const found = new Map<string, number>();
      let ContinuationToken: string | undefined;
      do {
        const r = await client.send(new ListObjectsV2Command({ Bucket, Prefix: `${s.prefix}${folder}/`, ContinuationToken }));
        for (const o of r.Contents ?? []) if (o.Key) found.set(o.Key.slice(s.prefix.length), o.Size ?? 0);
        ContinuationToken = r.IsTruncated ? r.NextContinuationToken : undefined;
      } while (ContinuationToken);
      return found;
    },
    async put(name, file) {
      const { size } = await fs.stat(file);
      await client.send(new PutObjectCommand({ Bucket, Key: s.prefix + name, Body: createReadStream(file), ContentLength: size }));
    },
    async remove(name) {
      await client.send(new DeleteObjectCommand({ Bucket, Key: s.prefix + name }));
    },
  };
}

export const backupDir = (env = process.env) => path.resolve(env.BACKUP_DIR || "backups");

/** The copy kept away from this server, or null when none is set up. */
export function secondPlace(env = process.env): Place | null {
  if (env.BACKUP_S3_BUCKET) {
    if (!env.BACKUP_S3_KEY_ID || !env.BACKUP_S3_SECRET) throw new Error("BACKUP_S3_BUCKET is set, but BACKUP_S3_KEY_ID or BACKUP_S3_SECRET is missing.");
    return s3Place({
      endpoint: env.BACKUP_S3_ENDPOINT || undefined,
      region: env.BACKUP_S3_REGION || (env.BACKUP_S3_ENDPOINT ? "auto" : "ap-south-1"),
      bucket: env.BACKUP_S3_BUCKET,
      keyId: env.BACKUP_S3_KEY_ID,
      secret: env.BACKUP_S3_SECRET,
      prefix: "oprl/",
    });
  }
  return env.BACKUP_COPY_DIR ? folderPlace(path.resolve(env.BACKUP_COPY_DIR)) : null;
}
