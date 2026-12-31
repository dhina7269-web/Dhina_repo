import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { MAILED_STEPS, type CustomerOptions, type MailedStep } from "@shared/customerOptions";
import { useUi } from "./ui";

/** When each step is reached, in the words of the admin panel. */
const WHEN: Record<MailedStep, string> = {
  "In progress": "you mark the enquiry Contacted",
  "Quotation sent": "you email a quote",
  "Order confirmed": "you mark a quote as Won",
  Closed: "you mark the enquiry Closed",
  Cancelled: "the customer cancels the request",
};

/** Admin → Site content → Customer options. */
export function CustomerOptionsPage() {
  const utils = trpc.useUtils();
  const { toast } = useUi();
  const me = trpc.auth.me.useQuery();
  const locked = me.data?.role !== "admin";
  const q = trpc.content.customerOptions.get.useQuery();
  const [form, setForm] = useState<CustomerOptions | null>(null);
  useEffect(() => {
    if (q.data) setForm(f => f ?? q.data);
  }, [q.data]);
  const save = trpc.content.customerOptions.update.useMutation({
    onSuccess: saved => {
      const site = q.data && (q.data.trackPage !== saved.trackPage || q.data.brochure !== saved.brochure);
      utils.content.customerOptions.get.setData(undefined, saved);
      toast(site ? "Saved. Publish changes to update the website pages." : "Saved.");
    },
    onError: e => toast(e.message, "error"),
  });

  if (q.isError) return <p className="adm-error">{q.error.message}</p>;
  if (!form) return <p className="adm-muted">Loading…</p>;

  const box = (label: string, on: boolean, change: (on: boolean) => void, hint: ReactNode) => (
    <div className="adm-option">
      <label className="adm-check">
        <input type="checkbox" checked={on} disabled={locked} onChange={e => change(e.target.checked)} />
        {label}
      </label>
      <p className="adm-hint">{hint}</p>
    </div>
  );
  const dirty = JSON.stringify(form) !== JSON.stringify(q.data);

  return (
    <>
      <Link href="/admin/content" className="adm-back">← Site content</Link>
      <div className="adm-head">
        <div>
          <h1>Customer options</h1>
          <p className="adm-muted">What customers can use and which emails they get.</p>
        </div>
        {locked && me.data && <span className="adm-muted adm-small">Only admins can change these.</span>}
      </div>
      <form
        className="adm-card"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate(form);
        }}
      >
        <h2>After a quote request</h2>
        {box("Ask new customers to confirm their email", form.emailCode, emailCode => setForm({ ...form, emailCode }),
          "They get a 6-digit code by email. The enquiry is saved either way. Off: nobody is asked, and new enquiries get no “Email not verified” label. Works as soon as you save.")}

        <h2 className="adm-sub">Emails when a request moves on</h2>
        {MAILED_STEPS.map(step => (
          <div key={step}>
            {box(step, form.statusMails.includes(step),
              on => setForm({ ...form, statusMails: MAILED_STEPS.filter(s => (s === step ? on : form.statusMails.includes(s))) }),
              `Sent when ${WHEN[step]}. Works as soon as you save.`)}
          </div>
        ))}

        <h2 className="adm-sub">On the website</h2>
        {box("“Track your request” page", form.trackPage, trackPage => setForm({ ...form, trackPage }),
          "Off: finding a request stops as soon as you save; the links to the page go after Publish changes. The private links already in customers' emails keep working.")}
        {box("Customers can cancel their request", form.cancel, cancel => setForm({ ...form, cancel }),
          "A “Cancel this request” button on the customer's request page, until the order is confirmed. They choose a reason, and you see it on the enquiry. Works as soon as you save.")}
        {box("Product brochures", form.brochure, brochure => setForm({ ...form, brochure }),
          "The brochure button on product pages. Changes after Publish changes. For your own PDF on one product, use Brochure link on that product.")}

        {!locked && (
          <button className="adm-btn" type="submit" disabled={save.isPending || !dirty}>
            {save.isPending ? "Saving…" : "Save options"}
          </button>
        )}
      </form>
    </>
  );
}
