import { useState, type FormEvent } from "react";
import { ArrowRight } from "lucide-react";
import { orCall } from "@/lib/settings";
import "./ContactForm.css";

export function ContactForm({ job = false }: { job?: boolean }) {
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = e.currentTarget;
    if ((f.elements.namedItem("website") as HTMLInputElement)?.value) {
      setMessage("Submission not accepted.");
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
      const pos = document.querySelector(".job-card h2")?.textContent;
      if (pos) fd.set("position", pos);
    } else {
      const product = new URLSearchParams(window.location.search).get(
        "product"
      );
      if (product) fd.set("product", product);
    }
    fd.set("pageUrl", window.location.pathname + window.location.search);
    setSending(true);
    setMessage("");
    try {
      const r = await fetch("/api/enquiries", { method: "POST", body: fd });
      const data = await r.json().catch(() => ({}));
      if (r.ok && data.ok) {
        f.reset();
        setMessage(
          job
            ? "Thank you. Your application has been sent."
            : "Thank you. Your enquiry has been sent. We will get back to you soon."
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
    <form
      className="enquiry-form"
      onSubmit={submit}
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
          <label>
            <span className="field-label">Describe your requirements</span>
            <textarea
              name="description"
              rows={5}
              required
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
  );
}
