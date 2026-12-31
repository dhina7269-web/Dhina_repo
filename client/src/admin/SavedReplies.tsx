import { useState, type FormEvent } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { useUi } from "./ui";

type Fill = { name: string; product: string };
const fillIn = (body: string, fill: Fill) => body.replace(/\{(name|product)\}/g, (_, key: keyof Fill) => fill[key]);

/** Above the reply box of an enquiry: start from a saved reply, or save what is written. */
export function ReplyPicker({ fill, text, onPick }: { fill: Fill; text: string; onPick: (body: string) => void }) {
  const { confirm } = useUi();
  const list = trpc.enquiries.templates.list.useQuery();
  return (
    <div className="adm-reply-pick">
      <select
        className="adm-select"
        value=""
        aria-label="Use a saved reply"
        onChange={async e => {
          const t = list.data?.find(x => x.id === Number(e.target.value));
          if (!t) return;
          const next = fillIn(t.body, fill);
          const untouched = !text.trim() || list.data!.some(x => fillIn(x.body, fill) === text);
          if (untouched || (await confirm({ title: "Replace what you wrote?", body: `“${t.title}” takes the place of the text in the box.`, confirmLabel: "Replace" }))) onPick(next);
        }}
      >
        <option value="">Use a saved reply…</option>
        {list.data?.map(t => <option key={t.id} value={t.id}>{t.title}</option>)}
      </select>
      <Link href="/admin/enquiries/replies" className="adm-small">Edit saved replies</Link>
    </div>
  );
}

type Draft = { id?: number; title: string; body: string };

/** The list of saved replies, to add, change and delete. */
export function SavedReplies() {
  const { toast, confirm } = useUi();
  const utils = trpc.useUtils();
  const list = trpc.enquiries.templates.list.useQuery();
  const [draft, setDraft] = useState<Draft | null>(null);
  const done = (text: string) => {
    void utils.enquiries.templates.list.invalidate();
    setDraft(null);
    toast(text);
  };
  const save = trpc.enquiries.templates.save.useMutation({ onSuccess: () => done("Reply saved."), onError: e => toast(e.message, "error") });
  const remove = trpc.enquiries.templates.remove.useMutation({ onSuccess: () => done("Reply deleted."), onError: e => toast(e.message, "error") });

  const editor = draft && (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        save.mutate(draft);
      }}
    >
      <label className="adm-field">
        <span>Name</span>
        <input className="adm-input" required autoFocus maxLength={120} value={draft.title} onChange={e => setDraft({ ...draft, title: e.target.value })} />
      </label>
      <label className="adm-field">
        <span>Reply</span>
        <textarea className="adm-textarea" required rows={9} maxLength={5000} value={draft.body} onChange={e => setDraft({ ...draft, body: e.target.value })} />
        <small className="adm-hint">{"{name}"} becomes the customer's name and {"{product}"} the product they asked about.</small>
      </label>
      <div className="adm-form-actions">
        <button className="adm-btn" type="submit" disabled={save.isPending}>{save.isPending ? "Saving…" : "Save reply"}</button>
        <button className="adm-btn adm-btn-ghost" type="button" onClick={() => setDraft(null)}>Cancel</button>
        {draft.id && (
          <button
            className="adm-btn adm-btn-danger adm-push"
            type="button"
            disabled={remove.isPending}
            onClick={async () => {
              if (await confirm({ title: `Delete “${draft.title}”?`, body: "Emails already sent are not affected.", confirmLabel: "Delete", danger: true })) remove.mutate({ id: draft.id! });
            }}
          >
            Delete
          </button>
        )}
      </div>
    </form>
  );

  return (
    <>
      <Link href="/admin/enquiries" className="adm-back">← All enquiries</Link>
      <div className="adm-head">
        <div>
          <h1>Saved replies</h1>
          <p className="adm-muted">Answers you send often. Pick one above the reply box on an enquiry, then change it as needed.</p>
        </div>
        <div className="adm-head-actions">
          <button className="adm-btn" type="button" disabled={Boolean(draft && !draft.id)} onClick={() => setDraft({ title: "", body: "Dear {name},\n\n\n\nRegards,\nOPRL Biosciences" })}>New reply</button>
        </div>
      </div>
      {list.isError && <p className="adm-error">{list.error.message}</p>}
      {draft && !draft.id && <section className="adm-card">{editor}</section>}
      {list.data?.length === 0 && !draft && <section className="adm-card adm-empty"><h2>No saved replies yet</h2></section>}
      {list.data?.map(t => (
        <section key={t.id} className="adm-card">
          {draft?.id === t.id ? editor : (
            <>
              <div className="adm-card-head">
                <h2>{t.title}</h2>
                <button className="adm-btn adm-btn-sm adm-btn-ghost" type="button" onClick={() => setDraft({ id: t.id, title: t.title, body: t.body })}>Edit</button>
              </div>
              <p className="adm-message">{t.body}</p>
            </>
          )}
        </section>
      ))}
    </>
  );
}
