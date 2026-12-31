import fs from "node:fs/promises";
import { Router, type Request, type Response, type NextFunction } from "express";
import multer from "multer";
import { z } from "zod";
import { createLimiter } from "../auth/rateLimit";
import { clientIp, requireStaff } from "../auth/session";
import { enquiriesCsv } from "./csv";
import { allowedExtension, cleanFileName, filePath, MAX_FILE_BYTES, newFileKey } from "./files";
import { getCustomerOptions } from "../content/store";
import { mailConfigured, sendEnquiryAlert, sendEnquiryConfirmation } from "./notify";
import { CANCEL_REASONS, cancelReasonText, enquiryRef, quoteMessage, type QuoteItem } from "@shared/enquiry";
import { cancelRequest } from "./cancel";
import { findRequest, publicStatus, statusToken, tokenId } from "./status";
import { sendEnquirySmsAlert } from "../sms/alerts";
import { codeFor, maySendCode, newTicket } from "./emailCode";
import { emailKnown, exportEnquiries, getEnquiry, insertEnquiry, receivedFile } from "./store";

/** 8 form submissions per IP per hour. */
const submitLimit = createLimiter(8, 60 * 60_000);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_BYTES, files: 1, fields: 20, fieldSize: 20_000 },
});

const text = (max: number) => z.string().trim().max(max);
const formSchema = z.object({
  form: z.enum(["enquiry", "job"]),
  name: text(160).min(1),
  phone: text(40).min(5).regex(/^[0-9+()\-.\s]+$/),
  email: text(320).toLowerCase().email(),
  message: text(5000),
  product: text(300).optional(),
  // From the quote panel: JSON list of { name, quantity, sku? }.
  items: z.string().max(20_000).optional(),
  position: text(200).optional(),
  pageUrl: text(500).optional(),
  website: z.string().optional(), // honeypot: real visitors never fill this
});

const itemsSchema = z
  .array(z.object({ name: text(300).min(1), quantity: text(60).min(1), sku: text(120).optional() }))
  .min(1)
  .max(25);

/** The quote panel's product list, or null when absent or malformed. */
function parseItems(raw: string | undefined): QuoteItem[] | null {
  if (!raw) return null;
  try {
    const r = itemsSchema.safeParse(JSON.parse(raw));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

const FAIL = { ok: false, message: "Your message could not be sent. Please check the form and try again." };

export const enquiryRoutes = Router();

enquiryRoutes.post(
  "/api/enquiries",
  (req: Request, res: Response, next: NextFunction) => {
    const ip = clientIp(req);
    if (submitLimit.blockedFor(ip) > 0) {
      res.status(429).json({ ok: false, message: "Too many messages from this connection. Please try again later or call us." });
      return;
    }
    upload.single("resume")(req, res, err => {
      if (err) {
        const tooBig = err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE";
        res.status(400).json({ ok: false, message: tooBig ? "The attached file is too large (maximum 5 MB)." : FAIL.message });
        return;
      }
      next();
    });
  },
  async (req: Request, res: Response) => {
    const parsed = formSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json(FAIL);
      return;
    }
    const f = parsed.data;
    const items = f.form === "enquiry" ? parseItems(f.items) : null;
    if ((f.items && !items) || (!items && !f.message)) {
      res.status(400).json(FAIL);
      return;
    }
    const ip = clientIp(req);
    submitLimit.fail(ip);
    // Bots that fill the hidden field get a normal-looking reply and nothing is stored.
    if (f.website) {
      res.json({ ok: true });
      return;
    }

    let fileKey: string | undefined;
    const file = req.file;
    if (f.form === "job") {
      if (!file) {
        res.status(400).json({ ok: false, message: "Please attach your resume." });
        return;
      }
      const ext = allowedExtension(file.originalname);
      if (!ext || file.size === 0) {
        res.status(400).json({ ok: false, message: "This file type is not allowed." });
        return;
      }
      fileKey = newFileKey(ext);
      await fs.writeFile(filePath(fileKey)!, file.buffer, { flag: "wx" });
    }

    try {
      // A new address gets a code in its confirmation email. Never a reason to lose the enquiry.
      const known = f.form === "enquiry" && (await emailKnown(f.email));
      const wanted = f.form === "enquiry" && !known && (await getCustomerOptions()).emailCode;
      const ask = wanted && mailConfigured() && maySendCode(f.email, ip);
      const saved = await insertEnquiry({
        kind: f.form === "job" ? "job" : items || f.product ? "quote" : "contact",
        name: f.name,
        email: f.email,
        phone: f.phone,
        emailVerified: known ? true : wanted ? false : null,
        product: f.form === "enquiry" ? items?.[0]?.name || f.product || null : null,
        position: f.form === "job" ? f.position || null : null,
        message: items ? quoteMessage(items, f.message) : f.message,
        fileKey: fileKey ?? null,
        fileName: file && fileKey ? cleanFileName(file.originalname) : null,
        fileType: file && fileKey ? file.mimetype.slice(0, 120) : null,
        fileSize: file && fileKey ? file.size : null,
        pageUrl: f.pageUrl || null,
        ip,
        userAgent: (req.headers["user-agent"] || "").slice(0, 255),
      });
      const ticket = ask ? newTicket("enquiry", f.email, saved.id) : undefined;
      res.json({
        ok: true,
        verify: ticket,
        reference: enquiryRef(saved.id, saved.createdAt),
        status: saved.kind === "job" ? undefined : `/request/${statusToken(saved.id)}`,
        confirmation: saved.kind !== "job" && Boolean(saved.email) && mailConfigured(),
      });
      void sendEnquiryAlert(saved);
      void sendEnquiryConfirmation(saved, ticket && codeFor(ticket));
      void sendEnquirySmsAlert(saved);
    } catch (error) {
      console.error("[Enquiries] Could not save:", (error as Error).message);
      if (fileKey) await fs.rm(filePath(fileKey)!, { force: true });
      res.status(500).json({ ok: false, message: "Your message could not be sent right now. Please try again or call us." });
    }
  }
);

/** 60 status checks per IP per 10 minutes. */
const statusLimit = createLimiter(60, 10 * 60_000);

/** A visitor's own request, from the private link in their confirmation. */
enquiryRoutes.get("/api/request-status/:token", async (req: Request, res: Response) => {
  const ip = clientIp(req);
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("X-Robots-Tag", "noindex");
  if (statusLimit.blockedFor(ip) > 0) {
    res.status(429).json({ ok: false });
    return;
  }
  statusLimit.fail(ip);
  const id = tokenId(String(req.params.token));
  const status = id ? await publicStatus(id).catch(() => null) : null;
  if (!status) {
    res.status(404).json({ ok: false });
    return;
  }
  res.json({ ok: true, ...status });
});

/** 10 cancellations per IP per 10 minutes. */
const cancelLimit = createLimiter(10, 10 * 60_000);
const cancelSchema = z
  .object({ reason: z.enum(CANCEL_REASONS), details: text(500).default("") })
  .transform(c => cancelReasonText(c.reason, c.details))
  .pipe(z.string().min(1).max(600));

/** The customer calls their request off. Whoever has the private link may do it. */
enquiryRoutes.post("/api/request-status/:token/cancel", async (req: Request, res: Response) => {
  const ip = clientIp(req);
  res.setHeader("Cache-Control", "no-store");
  if (cancelLimit.blockedFor(ip) > 0) {
    res.status(429).json({ ok: false, message: "Too many tries. Please wait a few minutes or call us." });
    return;
  }
  cancelLimit.fail(ip);
  const id = tokenId(String(req.params.token));
  const reason = cancelSchema.safeParse(req.body);
  if (!id) {
    res.status(404).json({ ok: false, message: "We could not find this request." });
    return;
  }
  if (!reason.success) {
    res.status(400).json({ ok: false, message: "Please tell us the reason." });
    return;
  }
  try {
    if (!(await cancelRequest(id, reason.data))) {
      res.status(409).json({ ok: false, message: "This request can no longer be cancelled here. Please call us." });
      return;
    }
    res.json({ ok: true, ...(await publicStatus(id)) });
  } catch (error) {
    console.error("[Enquiries] Could not cancel a request:", (error as Error).message);
    if (!res.headersSent) res.status(500).json({ ok: false, message: "Your request could not be cancelled right now. Please try again or call us." });
  }
});

export const TRACK_OFF = "Online tracking is switched off at the moment. Please call us.";

/** 10 wrong guesses per IP per 15 minutes. */
const findLimit = createLimiter(10, 15 * 60_000);
const findSchema = z.object({ reference: text(40).min(1), email: text(320).email() });

/** The "Track your request" page: reference + email → the private link. */
enquiryRoutes.post("/api/request-status/find", async (req: Request, res: Response) => {
  const ip = clientIp(req);
  res.setHeader("Cache-Control", "no-store");
  if (findLimit.blockedFor(ip) > 0) {
    res.status(429).json({ ok: false, message: "Too many tries. Please wait 15 minutes and try again." });
    return;
  }
  const input = findSchema.safeParse(req.body);
  let status: string | null = null;
  try {
    if (!(await getCustomerOptions()).trackPage) {
      res.status(403).json({ ok: false, message: TRACK_OFF });
      return;
    }
    if (input.success) status = await findRequest(input.data.reference, input.data.email);
  } catch (error) {
    console.error("[Enquiries] Could not look up a request:", (error as Error).message);
    res.status(500).json({ ok: false });
    return;
  }
  if (!status) {
    // One answer for every mismatch, so it does not tell which part was wrong.
    findLimit.fail(ip);
    res.status(404).json({ ok: false, message: "No request matches this reference and email. Check both and try again." });
    return;
  }
  res.json({ ok: true, status });
});

enquiryRoutes.get("/api/admin/enquiries/:id/file", requireStaff, async (req: Request, res: Response) => {
  const e = await getEnquiry(Number(req.params.id));
  const p = e?.fileKey ? filePath(e.fileKey) : null;
  if (!e || !p) {
    res.status(404).send("Not found.");
    return;
  }
  // Always a download, never shown inline, so an uploaded file cannot run in the admin's browser.
  res.download(p, e.fileName || "file", { headers: { "Content-Type": "application/octet-stream", "X-Content-Type-Options": "nosniff" } }, err => {
    if (err && !res.headersSent) res.status(404).send("Not found.");
  });
});

/** A file a customer attached to an email: the nth one of that email. */
enquiryRoutes.get("/api/admin/enquiry-emails/:id/files/:n", requireStaff, async (req: Request, res: Response) => {
  const [id, n] = [Number(req.params.id), Number(req.params.n)];
  const f = Number.isSafeInteger(id) && id > 0 && id < 2 ** 31 && Number.isSafeInteger(n) && n >= 0 ? await receivedFile(id, n) : undefined;
  const p = f && filePath(f.key);
  if (!p) {
    res.status(404).send("Not found.");
    return;
  }
  res.download(p, f.name, { headers: { "Content-Type": "application/octet-stream", "X-Content-Type-Options": "nosniff" } }, err => {
    if (err && !res.headersSent) res.status(404).send("Not found.");
  });
});

const exportQuery = z.object({
  area: z.enum(["sales", "jobs"]).optional(),
  kind: z.enum(["quote", "contact", "job"]).optional(),
  status: z.enum(["new", "contacted", "closed", "spam"]).optional(),
  q: z.string().max(200).optional(),
  // "unassigned" or a login id
  assignedTo: z.string().regex(/^(unassigned|[1-9][0-9]{0,8})$/).optional(),
  followUp: z.enum(["true"]).optional(),
  replied: z.enum(["true"]).optional(),
  unverified: z.enum(["true"]).optional(),
  cancelled: z.enum(["true"]).optional(),
});

enquiryRoutes.get("/api/admin/enquiries.csv", requireStaff, async (req: Request, res: Response) => {
  const q = exportQuery.safeParse(req.query);
  if (!q.success) {
    res.status(400).send("Bad filter.");
    return;
  }
  const filter = {
    area: q.data.area,
    kind: q.data.kind,
    status: q.data.status,
    q: q.data.q,
    assignedTo: q.data.assignedTo === "unassigned" ? -1 : q.data.assignedTo ? Number(q.data.assignedTo) : undefined,
    followUp: q.data.followUp === "true" ? true : undefined,
    replied: q.data.replied === "true" ? true : undefined,
    unverified: q.data.unverified === "true" ? true : undefined,
    cancelled: q.data.cancelled === "true" ? true : undefined,
  };
  const rows = await exportEnquiries(filter);
  const day = new Date().toISOString().slice(0, 10);
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${q.data.area === "jobs" ? "job-applications" : "enquiries"}-${day}.csv"`);
  res.send(enquiriesCsv(rows));
});

