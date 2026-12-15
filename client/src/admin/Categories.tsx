import { useEffect, useMemo, useState, type FormEvent } from "react";
import { trpc } from "@/lib/trpc";
import { useUi } from "./ui";

type CatForm = { name: string; page: string; description: string };
const EMPTY: CatForm = { name: "", page: "", description: "" };

export default function CategoriesPage() {
  const utils = trpc.useUtils();
  const { toast, confirm } = useUi();
  const list = trpc.categories.list.useQuery();
  const me = trpc.auth.me.useQuery();
  const isAdmin = me.data?.role === "admin";
  const refresh = () => {
    void utils.categories.list.invalidate();
    void utils.products.categories.invalidate();
  };
  const onError = (e: { message: string }) => toast(e.message, "error");
  const create = trpc.categories.create.useMutation({ onError });
  const update = trpc.categories.update.useMutation({ onError });
  const remove = trpc.categories.remove.useMutation({ onError });
  const reorder = trpc.categories.reorder.useMutation({ onError });

  const [editing, setEditing] = useState<number | null>(null);
  const [form, setForm] = useState<CatForm>(EMPTY);
  const [newForm, setNewForm] = useState<CatForm>(EMPTY);

  // The order on screen; saved with one click once it differs from the stored one.
  const [order, setOrder] = useState<number[]>([]);
  const savedOrder = useMemo(() => list.data?.map(c => c.id) ?? [], [list.data]);
  useEffect(() => setOrder(savedOrder), [savedOrder]);
  const orderChanged = order.join(",") !== savedOrder.join(",");
  const byId = new Map(list.data?.map(c => [c.id, c]) ?? []);
  const cats = order.map(id => byId.get(id)).filter(<T,>(c: T | undefined): c is T => Boolean(c));

  function move(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 0 || j >= order.length) return;
    const next = [...order];
    [next[i], next[j]] = [next[j], next[i]];
    setOrder(next);
  }

  function onEdit(c: { id: number; name: string; page: string | null; description: string | null }) {
    setEditing(c.id);
    setForm({ name: c.name, page: c.page || "", description: c.description || "" });
  }

  function onSave(e: FormEvent) {
    e.preventDefault();
    if (editing === null) return;
    update.mutate(
      { id: editing, ...form },
      {
        onSuccess: () => {
          setEditing(null);
          refresh();
          toast("Category saved.");
        },
      }
    );
  }

  function onNew(e: FormEvent) {
    e.preventDefault();
    create.mutate(newForm, {
      onSuccess: () => {
        setNewForm(EMPTY);
        refresh();
        toast("Category added.");
      },
    });
  }

  async function onDelete(c: { id: number; name: string }) {
    const ok = await confirm({
      title: `Delete “${c.name}”?`,
      body: "Only a category with no products can be deleted.",
      confirmLabel: "Delete",
      danger: true,
    });
    if (!ok) return;
    remove.mutate({ id: c.id }, { onSuccess: () => { refresh(); toast("Category deleted."); } });
  }

  if (list.isLoading) return <p className="adm-muted">Loading…</p>;
  if (list.error) return <p className="adm-error">{list.error.message}</p>;

  return (
    <>
      <div className="adm-head">
        <div>
          <h1>Categories</h1>
          <p className="adm-muted">The order here is the order on the site. Changes go live after Publish changes.</p>
        </div>
      </div>

      {isAdmin && (
        <form onSubmit={onNew} className="adm-card" style={{ marginBottom: 16 }}>
          <h2>Add category</h2>
          <div className="adm-form-grid">
            <label className="adm-field">
              <span>Name</span>
              <input className="adm-input" value={newForm.name} onChange={e => setNewForm({ ...newForm, name: e.target.value })} required maxLength={200} />
            </label>
            <label className="adm-field">
              <span>Page filename (optional)</span>
              <input className="adm-input" value={newForm.page} onChange={e => setNewForm({ ...newForm, page: e.target.value })} placeholder="e.g. elisa-kits.html" maxLength={255} />
            </label>
          </div>
          <label className="adm-field">
            <span>Description (optional)</span>
            <textarea className="adm-textarea" value={newForm.description} onChange={e => setNewForm({ ...newForm, description: e.target.value })} maxLength={5000} rows={2} />
          </label>
          <button className="adm-btn" type="submit" disabled={create.isPending || !newForm.name.trim()}>
            {create.isPending ? "Adding…" : "Add category"}
          </button>
        </form>
      )}

      <div className="adm-card">
        <div className="adm-head" style={{ marginBottom: 8 }}>
          <h2 style={{ margin: 0 }}>Categories ({cats.length})</h2>
          {isAdmin && orderChanged && (
            <div className="adm-head-actions">
              <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => setOrder(savedOrder)}>
                Undo order changes
              </button>
              <button
                className="adm-btn adm-btn-sm"
                type="button"
                disabled={reorder.isPending}
                onClick={() => reorder.mutate({ ids: order }, { onSuccess: () => { refresh(); toast("New order saved."); } })}
              >
                {reorder.isPending ? "Saving…" : "Save new order"}
              </button>
            </div>
          )}
        </div>
        {cats.length === 0 ? (
          <p className="adm-muted">No categories yet.</p>
        ) : (
          <div className="adm-users-table-wrap">
            <table className="adm-table">
              <thead>
                <tr><th>Order</th><th>Name</th><th>Page</th><th></th></tr>
              </thead>
              <tbody>
                {cats.map((c, i) => (
                  <tr key={c.id}>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {isAdmin ? (
                        <span className="adm-order-btns">
                          <button type="button" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${c.name} up`}>↑</button>
                          <button type="button" onClick={() => move(i, 1)} disabled={i === cats.length - 1} aria-label={`Move ${c.name} down`}>↓</button>
                        </span>
                      ) : (
                        i + 1
                      )}
                    </td>
                    {editing === c.id ? (
                      <td colSpan={3}>
                        <form onSubmit={onSave}>
                          <div className="adm-form-grid">
                            <label className="adm-field">
                              <span>Name</span>
                              <input className="adm-input" value={form.name} onChange={e => setForm({ ...form, name: e.target.value })} required maxLength={200} autoFocus />
                            </label>
                            <label className="adm-field">
                              <span>Page filename</span>
                              <input className="adm-input" value={form.page} onChange={e => setForm({ ...form, page: e.target.value })} placeholder="page.html" maxLength={255} />
                            </label>
                          </div>
                          <label className="adm-field">
                            <span>Description</span>
                            <textarea className="adm-textarea" rows={2} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} maxLength={5000} />
                          </label>
                          <button className="adm-btn adm-btn-sm" type="submit" disabled={update.isPending || !form.name.trim()}>
                            {update.isPending ? "Saving…" : "Save"}
                          </button>{" "}
                          <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => setEditing(null)}>Cancel</button>
                        </form>
                      </td>
                    ) : (
                      <>
                        <td>{c.name}</td>
                        <td>{c.page || <span className="adm-muted">—</span>}</td>
                        <td style={{ whiteSpace: "nowrap", textAlign: "right" }}>
                          {isAdmin && (
                            <>
                              <button className="adm-btn adm-btn-ghost adm-btn-sm" type="button" onClick={() => onEdit(c)}>Edit</button>{" "}
                              <button className="adm-btn adm-btn-danger adm-btn-sm" type="button" onClick={() => void onDelete(c)} disabled={remove.isPending}>Delete</button>
                            </>
                          )}
                        </td>
                      </>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
