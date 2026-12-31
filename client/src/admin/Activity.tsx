import { useState } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";

type Entity = "product" | "enquiry" | "user" | "category" | "publish" | "content" | "system" | "quote" | "order";
type Action = "created" | "updated" | "deleted" | "status_changed" | "published" | "rollback" | "login" | "password_reset" | "backup";

const ACTION_LABEL: Record<Action, string> = {
  created: "Created",
  updated: "Updated",
  deleted: "Deleted",
  status_changed: "Status changed",
  published: "Published",
  rollback: "Rolled back",
  login: "Signed in",
  password_reset: "Password reset",
  backup: "Backup",
};

const ENTITY_LABEL: Record<Entity, string> = {
  product: "Product",
  enquiry: "Enquiry",
  user: "Login",
  category: "Category",
  publish: "Publish",
  content: "Content",
  system: "System",
  quote: "Quote",
  order: "Order",
};

/** Where an entry's subject can be opened, if it still has a page. */
function entityHref(type: string, id: number, action: string): string | null {
  if (action === "deleted" || !id) return null;
  if (type === "product") return `/admin/products/${id}`;
  if (type === "enquiry") return `/admin/enquiries/${id}`;
  if (type === "user") return "/admin/users";
  if (type === "category") return "/admin/categories";
  if (type === "content") return "/admin/content";
  if (type === "publish") return "/admin";
  if (type === "quote") return `/admin/quotes/${id}`;
  if (type === "order") return `/admin/orders/${id}`;
  return null;
}

const show = (v: unknown) => (v === null || v === undefined || v === "" ? "—" : typeof v === "object" ? JSON.stringify(v) : String(v));

function formatChanges(changes: unknown): string {
  if (!changes || typeof changes !== "object") return "";
  const parts: string[] = [];
  for (const [k, v] of Object.entries(changes as Record<string, unknown>)) {
    if (k === "bulk") {
      parts.push("bulk action");
    } else if (typeof v === "object" && v !== null && "from" in v && "to" in v) {
      parts.push(`${k}: ${show((v as { from: unknown }).from)} → ${show((v as { to: unknown }).to)}`);
    } else {
      parts.push(`${k}: ${show(v)}`);
    }
  }
  return parts.join(" · ");
}

const when = (d: Date | string) =>
  new Date(d).toLocaleString("en-IN", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" });

export default function ActivityPage() {
  const [entityType, setEntityType] = useState<Entity | "">("");
  const [userId, setUserId] = useState("");
  const [action, setAction] = useState<Action | "">("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const users = trpc.users.list.useQuery();
  const list = trpc.activity.list.useInfiniteQuery(
    {
      entityType: entityType || undefined,
      userId: userId ? Number(userId) : undefined,
      action: action || undefined,
      from: from || undefined,
      to: to || undefined,
    },
    {
      getNextPageParam: last => last.nextCursor,
      // Keep the current rows on screen while a new filter loads.
      placeholderData: prev => prev,
    }
  );

  const rows = list.data?.pages.flatMap(p => p.rows) ?? [];

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Activity</h1>
          <p className="adm-muted">Who changed what, and when.</p>
        </div>
      </div>

      <div className="adm-filters">
        <select className="adm-select" value={entityType} onChange={e => setEntityType(e.target.value as Entity | "")} aria-label="What changed">
          <option value="">Everything</option>
          {(Object.keys(ENTITY_LABEL) as Entity[]).map(k => (
            <option key={k} value={k}>{ENTITY_LABEL[k]}s</option>
          ))}
        </select>
        <select className="adm-select" value={userId} onChange={e => setUserId(e.target.value)} aria-label="Who">
          <option value="">Everyone</option>
          {users.data?.map(u => (
            <option key={u.id} value={u.id}>{u.name}</option>
          ))}
        </select>
        <select className="adm-select" value={action} onChange={e => setAction(e.target.value as Action | "")} aria-label="Action">
          <option value="">Any action</option>
          {(Object.keys(ACTION_LABEL) as Action[]).map(k => (
            <option key={k} value={k}>{ACTION_LABEL[k]}</option>
          ))}
        </select>
        <label className="adm-field adm-filter-date">
          <span>From</span>
          <input className="adm-input" type="date" value={from} onChange={e => setFrom(e.target.value)} />
        </label>
        <label className="adm-field adm-filter-date">
          <span>To</span>
          <input className="adm-input" type="date" value={to} onChange={e => setTo(e.target.value)} />
        </label>
        {(entityType || userId || action || from || to) && (
          <button
            className="adm-btn adm-btn-ghost"
            type="button"
            onClick={() => { setEntityType(""); setUserId(""); setAction(""); setFrom(""); setTo(""); }}
          >
            Clear filters
          </button>
        )}
      </div>

      {list.isError && <p className="adm-error">{list.error.message}</p>}
      {list.isLoading && <p className="adm-muted">Loading…</p>}
      {!list.isLoading && rows.length === 0 && (
        <div className="adm-card adm-empty">
          <h2>No activity {entityType || userId || action || from || to ? "matches these filters" : "yet"}</h2>
        </div>
      )}

      {rows.length > 0 && (
        <div className="adm-card" aria-busy={list.isFetching}>
          <div className="adm-users-table-wrap">
            <table className="adm-table adm-activity-table">
              <thead>
                <tr><th>When</th><th>Who</th><th>Action</th><th>What</th><th>Details</th></tr>
              </thead>
              <tbody>
                {rows.map(r => {
                  const href = entityHref(r.entityType, r.entityId, r.action);
                  const label = `${ENTITY_LABEL[r.entityType as Entity] ?? r.entityType}${r.entityId ? ` #${r.entityId}` : ""}`;
                  return (
                    <tr key={r.id}>
                      <td style={{ whiteSpace: "nowrap" }}>{when(r.createdAt)}</td>
                      <td>{r.userName || r.userEmail || `Login #${r.userId}`}</td>
                      <td>{ACTION_LABEL[r.action] || r.action}</td>
                      <td>{href ? <Link href={href}>{label}</Link> : label}</td>
                      <td className="adm-small">{formatChanges(r.changes)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {list.hasNextPage && (
            <p className="adm-more">
              <button className="adm-btn adm-btn-ghost" type="button" disabled={list.isFetchingNextPage} onClick={() => void list.fetchNextPage()}>
                {list.isFetchingNextPage ? "Loading…" : "Show older"}
              </button>
            </p>
          )}
        </div>
      )}
    </>
  );
}
