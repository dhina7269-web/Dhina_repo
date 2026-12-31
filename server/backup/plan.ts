/** Which backups to keep and which files to copy: the decisions, apart from the disk. */

const NAME = /^database\/oprl-(\d{4})-(\d{2})-(\d{2})-\d{4}\.dump$/;
export const isDump = (name: string) => NAME.test(name);

const DAILY = 14;
const WEEKLY = 8;
const MONTHLY = 12;

/** Database backups to delete: all but the newest of each of the last 14 days, 8 weeks and 12 months that have one. */
export function outdated(names: Iterable<string>): string[] {
  const all = [...names].filter(isDump).sort().reverse();
  const keep = new Set<string>();
  const newestOf = (period: (y: number, m: number, d: number) => string, count: number) => {
    const seen = new Set<string>();
    for (const n of all) {
      const [, y, m, d] = NAME.exec(n)!.map(Number);
      const p = period(y, m, d);
      if (seen.has(p)) continue;
      if (seen.size === count) break;
      seen.add(p);
      keep.add(n);
    }
  };
  newestOf((y, m, d) => `${y}-${m}-${d}`, DAILY);
  // Weeks from Monday; day 0 (1 January 1970) was a Thursday.
  newestOf((y, m, d) => String(Math.floor((Date.UTC(y, m - 1, d) / 86_400_000 + 3) / 7)), WEEKLY);
  newestOf((y, m) => `${y}-${m}`, MONTHLY);
  return all.filter(n => !keep.has(n));
}

const GRACE_DAYS = 30;

/**
 * Uploaded files never change, so only new ones are copied. One deleted on
 * the website stays in the backup for another 30 days. `gone` remembers since
 * when each has been missing.
 */
export function filePlan(source: Map<string, number>, kept: Map<string, number>, gone: Record<string, string>, today: string) {
  const copy = [...source].filter(([n, size]) => kept.get(n) !== size).map(([n]) => n);
  const nowGone: Record<string, string> = {};
  const remove: string[] = [];
  for (const n of kept.keys()) {
    if (source.has(n)) continue;
    const since = gone[n] ?? today;
    // An empty upload folder looks like a lost disk, not like a clean-up: then nothing is removed.
    const folder = n.slice(0, n.lastIndexOf("/") + 1);
    if ([...source.keys()].some(s => s.startsWith(folder)) && Date.parse(today) - Date.parse(since) >= GRACE_DAYS * 86_400_000) remove.push(n);
    else nowGone[n] = since;
  }
  return { copy, remove, gone: nowGone };
}

export type Attempt = { ok: boolean | null; startedAt: Date };
/** After a failure: once more an hour later, three times a day at most. */
export function isDue(todays: Attempt[], hour: number, from: number, now = Date.now()): boolean {
  if (hour < from || todays.some(a => a.ok)) return false;
  if (todays.length >= 3) return false;
  return todays.every(a => now - a.startedAt.getTime() >= 60 * 60_000);
}
