import { DatabaseBackup, Download } from "lucide-react";
import { trpc, type RouterOutputs } from "@/lib/trpc";
import { useUi } from "./ui";

type Overview = RouterOutputs["backups"]["overview"];
type Row = Overview["recent"][number];

const when = (d: Date | string) => new Date(d).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short" });
const size = (n: number) => (n < 1024 * 1024 ? `${Math.max(1, Math.round(n / 1024))} KB` : `${(n / 1024 / 1024).toFixed(1)} MB`);
const clock = (h: number) => `${h % 12 || 12} ${h < 12 ? "am" : "pm"}`;

function State({ b }: { b: Row }) {
  if (b.ok === null) return <span className="adm-status s-contacted">Running</span>;
  if (!b.ok) return <span className="adm-status s-bad">Failed</span>;
  return b.awayOk === false ? <span className="adm-status s-new">Second copy failed</span> : <span className="adm-status s-closed">Saved</span>;
}

/** Admin → Backups: what is saved, where, and how to get it back. */
export function Backups() {
  const utils = trpc.useUtils();
  const { toast } = useUi();
  const q = trpc.backups.overview.useQuery(undefined, { refetchInterval: r => (r.state.data?.running ? 2000 : 60_000) });
  const run = trpc.backups.runNow.useMutation({
    onSuccess: () => toast("Backup started. It is listed below when it is done."),
    onError: e => toast(e.message, "error"),
    onSettled: () => utils.backups.overview.invalidate(),
  });
  if (q.isError) return <p className="adm-error">The backups could not be loaded.</p>;
  if (!q.data) return <p className="adm-muted">Loading…</p>;
  const d = q.data;
  const newest = d.recent.find(b => b.ok !== null);
  const busy = d.running || run.isPending;
  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Backups</h1>
          <p className="adm-muted">The whole database, CVs, customers' files and uploaded photos.</p>
        </div>
        <button type="button" className="adm-btn" disabled={busy} onClick={() => run.mutate()}>
          <DatabaseBackup size={17} aria-hidden="true" /> {busy ? "Backing up…" : "Back up now"}
        </button>
      </div>

      {newest?.error && <p className="adm-banner" role="alert">The last backup had a problem: {newest.error}</p>}
      {d.second.error && <p className="adm-banner" role="alert">{d.second.error}</p>}
      {!d.second.label && !d.second.error && (
        <p className="adm-banner">Backups are only on this server. If the server breaks, they are lost with it. Set up a second place (<code>BACKUP_S3_…</code> in <code>.env</code>), or download one regularly.</p>
      )}

      <section className="adm-card">
        <h2>Now</h2>
        <dl className="adm-dl">
          <dt>Last good backup</dt>
          <dd>{d.lastOk ? `${when(d.lastOk.finishedAt!)} · ${size(d.lastOk.bytes ?? 0)} and ${d.lastOk.files ?? 0} uploaded file${d.lastOk.files === 1 ? "" : "s"}` : "None yet"}</dd>
          <dt>By itself</dt>
          <dd>{d.automatic ? `Every night after ${clock(d.hour)}` : "Off on this computer. It is on by itself on the live server."}</dd>
          <dt>On this server</dt>
          <dd style={{ overflowWrap: "anywhere" }}>{d.folder}</dd>
          <dt>Second place</dt>
          <dd>{d.second.label ?? "Not set up"}</dd>
          <dt>Kept</dt>
          <dd>One for each of 14 days, 8 weeks and 12 months. Older ones are removed.</dd>
        </dl>
      </section>

      <section className="adm-card">
        <h2>Backups made</h2>
        {d.recent.length ? (
          <div style={{ overflowX: "auto" }}>
            <table className="adm-table">
              <thead><tr><th>Date</th><th>Result</th><th>Started by</th><th className="adm-num">Database</th><th className="adm-num">Files</th><th /></tr></thead>
              <tbody>
                {d.recent.map(b => (
                  <tr key={b.id}>
                    <td style={{ whiteSpace: "nowrap" }}>{when(b.startedAt)}</td>
                    <td><State b={b} /></td>
                    <td>{b.userId === null ? "Automatic" : b.userName ?? "Former login"}</td>
                    <td className="adm-num">{b.bytes === null ? "–" : size(b.bytes)}</td>
                    <td className="adm-num">{b.files ?? "–"}</td>
                    <td className="adm-num">
                      {b.onDisk && <a href={`/api/admin/backups/${b.file}`} download style={{ display: "inline-flex", alignItems: "center", gap: 6 }}><Download size={15} aria-hidden="true" />Download</a>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <p className="adm-muted">No backup has been made yet.</p>
        )}
        <p className="adm-muted adm-small" style={{ marginTop: 14 }}>
          A download holds the database only, with your customers' details in it: keep it somewhere safe. Uploaded files are in the folder “files” of each place.
        </p>
      </section>

      <section className="adm-card">
        <h2>Getting a backup back</h2>
        <p>This replaces everything in the database, so it is done on the server and not from here. The steps are in GO-LIVE.md under “Backup-a thirumba kondu vara”.</p>
      </section>
    </>
  );
}
