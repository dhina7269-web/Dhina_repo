import { useEffect, useState, type FormEvent } from "react";
import { Link } from "wouter";
import { trpc } from "@/lib/trpc";
import { EMPTY_QUOTE_DETAILS, GSTIN_RE, IFSC_RE, type QuoteDetails } from "@shared/quote";
import { useLeaveGuard } from "./Products";
import { useUi } from "./ui";

/** GSTIN, bank account and usual terms: entered once, printed on every quotation. */
export function QuoteDetailsPage() {
  const { toast } = useUi();
  const utils = trpc.useUtils();
  const me = trpc.auth.me.useQuery();
  const isAdmin = me.data?.role === "admin";
  const q = trpc.quotes.details.useQuery();
  const [form, setForm] = useState<QuoteDetails | null>(null);
  useEffect(() => {
    if (q.data) setForm(f => f ?? q.data);
  }, [q.data]);
  const save = trpc.quotes.saveDetails.useMutation({
    onSuccess: d => {
      utils.quotes.details.setData(undefined, d);
      setForm(d);
      toast("Saved. Every quotation now shows these details.");
    },
    onError: e => toast(e.message, "error"),
  });
  const dirty = Boolean(form && q.data && JSON.stringify({ ...EMPTY_QUOTE_DETAILS, ...form }) !== JSON.stringify({ ...EMPTY_QUOTE_DETAILS, ...q.data }));
  useLeaveGuard(dirty);

  if (q.isError) return <p className="adm-error">{q.error.message}</p>;
  if (!form) return <p className="adm-muted">Loading…</p>;

  const field = (key: keyof QuoteDetails, label: string, max: number, extra: { hint?: string; pattern?: string; caps?: boolean; digits?: boolean } = {}) => (
    <label className="adm-field">
      <span>{label}</span>
      <input
        className="adm-input"
        value={form[key]}
        maxLength={max}
        disabled={!isAdmin}
        pattern={extra.pattern}
        title={extra.hint}
        inputMode={extra.digits ? "numeric" : undefined}
        autoComplete="off"
        onChange={e => {
          let v = e.target.value;
          if (extra.caps) v = v.toUpperCase().replace(/\s/g, "");
          if (extra.digits) v = v.replace(/\D/g, "");
          setForm({ ...form, [key]: v });
        }}
      />
      {extra.hint && <small className="adm-hint">{extra.hint}</small>}
    </label>
  );
  const source = (re: RegExp) => re.source.replace(/^\^|\$$/g, "");

  return (
    <>
      <Link href="/admin/quotes" className="adm-back">← All quotations</Link>
      <div className="adm-head">
        <div>
          <h1>GST and bank details</h1>
          <p className="adm-muted">
            Shown on every quotation: in the email, on the PDF and on the customer's page. Leave a field empty to leave it out.
            {!isAdmin && " Only admins can change these."}
          </p>
        </div>
      </div>
      <form
        className="adm-stack"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate(form);
        }}
      >
        <section className="adm-card">
          <h2>Tax</h2>
          <div className="adm-form-grid">
            {field("gstin", "Your GSTIN", 15, { hint: "15 letters and digits, e.g. 33ABCDE1234F1Z5", pattern: source(GSTIN_RE), caps: true })}
          </div>
          <p className="adm-muted adm-small">
            HSN codes belong to each product. Fill them in from the <Link href="/admin/products/fix?gap=hsn">fix list</Link>, a whole category at a time.
          </p>
        </section>
        <section className="adm-card">
          <h2>Bank account</h2>
          <p className="adm-muted adm-card-sub">Where customers pay. Shown once the account number is filled in.</p>
          <div className="adm-form-grid">
            {field("accountName", "Account name", 160)}
            {field("accountNumber", "Account number", 20, { digits: true, pattern: "\\d{6,20}" })}
            {field("bankName", "Bank", 120)}
            {field("branch", "Branch", 120)}
            {field("ifsc", "IFSC", 11, { hint: "11 characters, e.g. HDFC0001234", pattern: source(IFSC_RE), caps: true })}
          </div>
        </section>
        <section className="adm-card">
          <h2>Usual terms</h2>
          <label className="adm-field">
            <span>Filled in on each new quotation; you can still change them there</span>
            <textarea
              className="adm-textarea"
              rows={5}
              maxLength={5000}
              disabled={!isAdmin}
              value={form.terms}
              placeholder={"Delivery: 7–10 working days from order.\nPayment: 100% advance.\nFreight: extra at actuals."}
              onChange={e => setForm({ ...form, terms: e.target.value })}
            />
          </label>
        </section>
        {isAdmin && (
          <div className="adm-form-actions">
            <button className="adm-btn" type="submit" disabled={save.isPending || !dirty}>{save.isPending ? "Saving…" : dirty ? "Save" : "Saved"}</button>
          </div>
        )}
      </form>
    </>
  );
}
