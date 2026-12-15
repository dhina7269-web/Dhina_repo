import { useState } from "react";
import { trpc } from "@/lib/trpc";
import { useUi } from "./ui";

const fmtSize = (n: number) =>
  n >= 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;

/** Uploaded pictures on disk: which products/content use them, delete unused. */
export function Media() {
  const { toast, confirm } = useUi();
  const utils = trpc.useUtils();
  const [unusedOnly, setUnusedOnly] = useState(false);
  const [q, setQ] = useState("");
  const list = trpc.media.list.useQuery(undefined, { staleTime: 30_000 });
  const remove = trpc.media.remove.useMutation({
    onSuccess: () => {
      void utils.media.list.invalidate();
      toast("Image deleted.");
    },
    onError: e => toast(e.message, "error"),
  });

  const rows = (list.data ?? []).filter(f => {
    if (unusedOnly && f.usedBy > 0) return false;
    if (q && !f.name.toLowerCase().includes(q.toLowerCase())) return false;
    return true;
  });
  const unused = (list.data ?? []).filter(f => f.usedBy === 0).length;

  async function onDelete(name: string) {
    const ok = await confirm({
      title: `Delete ${name}?`,
      body: "Nothing references this image. This cannot be undone.",
      confirmLabel: "Delete image",
      danger: true,
    });
    if (ok) remove.mutate({ name });
  }

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Media library</h1>
          <p className="adm-muted">
            {list.data ? `${list.data.length} image${list.data.length === 1 ? "" : "s"} on the server · ${unused} unused` : "Loading…"}
          </p>
        </div>
      </div>

      <div className="adm-filters">
        <input
          className="adm-input adm-search"
          type="search"
          placeholder="Search file name"
          value={q}
          onChange={e => setQ(e.target.value)}
        />
        <label className="adm-check">
          <input type="checkbox" checked={unusedOnly} onChange={e => setUnusedOnly(e.target.checked)} />
          Unused only
        </label>
      </div>

      {list.isError && <p className="adm-error">{list.error.message}</p>}
      {list.data && rows.length === 0 && <div className="adm-card adm-empty"><h2>No images match</h2></div>}

      <div className="adm-media-grid">
        {rows.map(f => (
          <div key={f.name} className={`adm-media-cell${f.usedBy === 0 ? " is-unused" : ""}`}>
            <img src={`/images/${f.name}`} alt="" loading="lazy" onError={e => ((e.target as HTMLImageElement).style.display = "none")} />
            <div className="adm-media-meta">
              <span className="adm-media-name" title={f.name}>{f.name}</span>
              <span className="adm-muted adm-small">
                {fmtSize(f.size)} · {f.usedBy === 0 ? "unused" : `used by ${f.usedBy}`}
              </span>
            </div>
            {f.usedBy === 0 && (
              <button className="adm-btn adm-btn-sm adm-btn-ghost" type="button" disabled={remove.isPending} onClick={() => void onDelete(f.name)}>
                Delete
              </button>
            )}
          </div>
        ))}
      </div>
    </>
  );
}
