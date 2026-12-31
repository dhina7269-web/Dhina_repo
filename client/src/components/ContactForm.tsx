import { useRef, useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { quoteList, useQuoteList } from "@/lib/quoteList";
import { visitRequest } from "@/lib/visits";
import { orCall } from "@/lib/settings";
import { EmailCode } from "./EmailCode";
import { ProductPicker, type ProductPickerHandle } from "./ProductPicker";
import "./ContactForm.css";

export function ContactForm({ job = false, positions = [] }: { job?: boolean; positions?: string[] }) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  const [verify, setVerify] = useState<{ ticket: string; email: string } | null>(null);
  const picker = useRef<ProductPickerHandle>(null);
  const products = useQuoteList();
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    if ((f.elements.namedItem("website") as HTMLInputElement)?.value) {
      setMessage("Submission not accepted.");
      return;
    }
    const chosen = job ? "" : picker.current?.addChosen();
    if (chosen) {
      setMessage(`${chosen} is now on your list. Enter its quantity, then send your enquiry.`);
      return;
    }
    if (!f.checkValidity()) {
      f.reportValidity();
      return;
    }
    if (sending) return;
    const fd = new FormData(f);
    fd.set("form", job ? "job" : "enquiry");
    fd.set("message", String(fd.get(job ? "cover" : "description") || ""));
    fd.delete("cover");
    fd.delete("description");
    if (job) {
      if (!fd.get("position") && positions[0]) fd.set("position", positions[0]);
    } else if (products.length) {
      fd.set("product", products[0].name);
      fd.set(
        "items",
        JSON.stringify(
          products.map(i => ({
            name: i.name,
            quantity: i.quantity.trim(),
            ...(i.sku ? { sku: i.sku } : {}),
          }))
        )
      );
    }
    fd.set("pageUrl", window.location.pathname + window.location.search);
    setSending(true);
    setMessage("");
    setVerify(null);
    try {
      const r = await fetch("/api/enquiries", { method: "POST", body: fd });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.ok) {
        f.reset();
        if (typeof data.verify === "string") setVerify({ ticket: data.verify, email: String(fd.get("email") || "").trim().toLowerCase() });
        if (!job) {
          visitRequest(products.map(i => i.path));
          quoteList.clear();
        }
        setMessage(
          job
            ? "Thank you. Your application has been sent."
            : `Thank you. Your enquiry has been sent. We will get back to you soon.${data.reference ? ` Your reference is ${data.reference}.` : ""}`
        );
      } else
        setMessage(
          data.message ||
            `Your message could not be sent. Please try again${orCall}.`
        );
    } catch {
      setMessage(
        `Your message could not be sent. Please check your connection and try again${orCall && `,${orCall}`}.`
      );
    } finally {
      setSending(false);
    }
  }
  return (
    <>
    <form
      className="enquiry-form"
      onSubmit={submit}
      noValidate
      id={job ? "application" : "enquiry"}
    >
      <label className="honeypot" aria-hidden="true">
        Leave blank
        <input name="website" tabIndex={-1} autoComplete="off" />
      </label>
      <div className="form-row">
        <label>
          <span className="field-label">Full name</span>
          <input name="name" required placeholder="Your name" />
        </label>
        <label>
          <span className="field-label">Mobile number</span>
          <input name="phone" required type="tel" placeholder="+91" />
        </label>
      </div>
      <label>
        <span className="field-label">Email address</span>
        <input
          name="email"
          required
          type="email"
          placeholder="name@organisation.com"
        />
      </label>
      {job ? (
        <>
          {positions.length > 1 && (
            <label>
              <span className="field-label">Job you are applying for</span>
              <select name="position" required defaultValue="">
                <option value="" disabled>Choose a job</option>
                {positions.map(p => <option key={p}>{p}</option>)}
              </select>
            </label>
          )}
          <label>
            <span className="field-label">Covering letter</span>
            <textarea
              name="cover"
              rows={4}
              required
              placeholder="Tell us briefly why you are applying"
            />
          </label>
          <label>
            <span className="field-label">Attach your resume</span>
            <input
              type="file"
              name="resume"
              required
              accept=".jpg,.jpeg,.bmp,.gif,.png,.txt,.doc,.docx,.pdf,.xls,.odt,.xlsx"
            />
          </label>
        </>
      ) : (
        <>
          <ProductPicker ref={picker} />
          <label>
            <span className="field-label">
              {products.length ? "Describe your requirements (optional)" : "Describe your requirements"}
            </span>
            <textarea
              name="description"
              rows={5}
              required={!products.length}
              placeholder="Product, specifications, application and quantity"
            />
          </label>
        </>
      )}
      <button
        className="button"
        type="submit"
        disabled={sending}
        aria-busy={sending}
      >
        {job ? "Submit application" : "Send enquiry"}
        <ArrowRight size={16} />
      </button>
      {message && (
        <p className="form-message" role="status">
          {message}
        </p>
      )}
    </form>
    {verify && <EmailCode key={verify.ticket} {...verify} />}
    </>
  );
}
