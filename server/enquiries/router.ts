import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { adminProcedure, protectedProcedure, router } from "../_core/trpc";
import {
  bulkDeleteEnquiries,
  bulkUpdateEnquiries,
  countByStatus,
  countNew,
  deleteEnquiry,
  findDuplicateEnquiries,
  getEnquiry,
  listEnquiries,
  listEnquiryReplies,
  markEnquirySeen,
  setCustomerEmail,
  updateEnquiry,
} from "./store";
import { KIND_LABEL, mailConfigured, sendEnquiryConfirmation, sendMail } from "./notify";
import { statusToken } from "./status";
import { currentStep, mailStatusChanges } from "./statusMail";
import { logActivity } from "../activity/store";

const kind = z.enum(["quote", "contact", "job"]);
const status = z.enum(["new", "contacted", "closed", "spam"]);
const area = z.enum(["sales", "jobs"]);
/** Everything the list can be narrowed by, except the status tab itself. */
const filterInput = z.object({
  area: area.optional(),
  kind: kind.optional(),
  q: z.string().max(200).optional(),
  // -1 means "unassigned"
  assignedTo: z.number().int().min(-1).optional(),
  followUp: z.boolean().optional(),
  unverified: z.boolean().optional(),
});
const idInput = z.object({ id: z.number().int().positive() });

/**
 * What staff see of an enquiry: never the visitor's IP or the stored file
 * name on disk, and the assignee as a display name.
 */
function forStaff<
  T extends { fileName: string | null; assignedToName: string | null; assignedToEmail: string | null; ip?: unknown; fileKey?: unknown },
>(e: T) {
  const { ip: _ip, fileKey: _fileKey, assignedToName, assignedToEmail: _email, ...rest } = e;
  return { ...rest, assigneeName: assignedToName || null, hasFile: Boolean(e.fileName) };
}

export const enquiriesRouter = router({
  list: protectedProcedure
    .input(
      filterInput.extend({
        status: status.optional(),
        page: z.number().int().min(1).max(10_000).default(1),
      })
    )
    .query(async ({ input }) => {
      const pageSize = 25;
      const { rows, total } = await listEnquiries(input, input.page, pageSize);
      return { rows: rows.map(forStaff), total, page: input.page, pageSize };
    }),

  counts: protectedProcedure.input(filterInput).query(({ input }) => countByStatus(input)),

  /** New enquiries and new job applications, for the menu. */
  badges: protectedProcedure.query(() => countNew()),

  get: protectedProcedure.input(idInput).query(async ({ input }) => {
    const e = await getEnquiry(input.id);
    if (!e) throw new TRPCError({ code: "NOT_FOUND", message: "Enquiry not found." });
    return forStaff(e);
  }),

  /** Earlier enquiries from the same email or phone — repeat-customer flag. */
  duplicates: protectedProcedure.input(idInput).query(async ({ input }) => {
    const e = await getEnquiry(input.id);
    if (!e) throw new TRPCError({ code: "NOT_FOUND", message: "Enquiry not found." });
    return findDuplicateEnquiries(e);
  }),

  /** Replies already emailed to this enquiry's visitor. */
  replies: protectedProcedure.input(idInput).query(({ input }) => listEnquiryReplies(input.id)),

  /**
   * Email the visitor from the admin panel. The body is kept in email_log so
   * the thread shows on the enquiry; a "new" enquiry becomes "contacted".
   */
  reply: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        subject: z.string().max(300).optional(),
        body: z.string().min(1).max(5000),
      })
    )
    .mutation(async ({ ctx, input }) => {
      if (!mailConfigured()) {
        throw new TRPCError({
          code: "PRECONDITION_FAILED",
          message: "Email is not set up on the server (SMTP_HOST is empty), so replies cannot be sent.",
        });
      }
      const e = await getEnquiry(input.id);
      if (!e) throw new TRPCError({ code: "NOT_FOUND", message: "Enquiry not found." });
      if (!e.email) {
        throw new TRPCError({ code: "BAD_REQUEST", message: "This enquiry has no email address — call or WhatsApp them instead." });
      }
      const about = e.product || e.position || KIND_LABEL[e.kind].toLowerCase();
      const subject = input.subject?.trim() || `Re: your ${about} enquiry – OPRL Biosciences`;
      const site = (process.env.SITE_URL || "").replace(/\/$/, "");
      const text = [
        input.body.trim(),
        "",
        "--",
        "OPRL Biosciences",
        site || undefined,
      ]
        .filter(Boolean)
        .join("\n");
      const sent = await sendMail({
        to: e.email,
        subject,
        text,
        kind: "enquiry_reply",
        enquiryId: e.id,
        userId: ctx.user.id,
        keepBody: true,
      });
      if (!sent) {
        throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The email could not be sent — check the server log for the SMTP error." });
      }
      if (e.status === "new") await updateEnquiry(e.id, { status: "contacted" }, ctx.user.id);
      await logActivity({
        action: "updated",
        entityType: "enquiry",
        entityId: e.id,
        userId: ctx.user.id,
        changes: { replySentTo: e.email, subject },
      });
      return { success: true } as const;
    }),

  /** The step this customer sees, and their private tracking page (a path on the website). */
  tracking: protectedProcedure.input(idInput).query(async ({ input }) => {
    const step = await currentStep(input.id);
    return step && { step, path: `/request/${statusToken(input.id)}` };
  }),

  /** Correct the customer's address. The new one is not proven yet. */
  setEmail: protectedProcedure
    .input(idInput.extend({ email: z.string().trim().toLowerCase().max(320).email() }))
    .mutation(async ({ ctx, input }) => {
      const e = await setCustomerEmail(input.id, { email: input.email, emailVerified: null }, ctx.user.id);
      if (!e) throw new TRPCError({ code: "NOT_FOUND", message: "Enquiry not found." });
      return forStaff(e);
    }),

  /** Staff checked the address themselves, so the customer is not asked for a code again. */
  confirmEmail: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const e = await setCustomerEmail(input.id, { emailVerified: true }, ctx.user.id);
    if (!e) throw new TRPCError({ code: "NOT_FOUND", message: "Enquiry not found." });
    return forStaff(e);
  }),

  /** The confirmation email once more, with the tracking link. */
  resendConfirmation: protectedProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const e = await getEnquiry(input.id);
    if (!e || e.kind === "job" || !e.email) throw new TRPCError({ code: "BAD_REQUEST", message: "This enquiry has no customer email address." });
    if (!mailConfigured()) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Email is not set up on the server (SMTP_HOST is empty)." });
    if (!(await sendEnquiryConfirmation(e))) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "The email could not be sent. Try again in a few minutes, or send the link on WhatsApp." });
    await logActivity({ action: "updated", entityType: "enquiry", entityId: e.id, userId: ctx.user.id, changes: { confirmationSentTo: e.email } });
    return { to: e.email };
  }),

  /** Opening an enquiry marks it as read; its status is left alone. */
  markSeen: protectedProcedure.input(idInput).mutation(async ({ input }) => {
    await markEnquirySeen(input.id);
    return { success: true } as const;
  }),

  update: protectedProcedure
    .input(
      z.object({
        id: z.number().int().positive(),
        status: status.optional(),
        notes: z.string().max(5000).optional(),
        assignedTo: z.number().int().positive().nullable().optional(),
        followUpDate: z.string().datetime().nullable().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { id, followUpDate, ...rest } = input;
      const patch: Parameters<typeof updateEnquiry>[1] = { ...rest };
      if (followUpDate !== undefined) patch.followUpDate = followUpDate ? new Date(followUpDate) : null;
      const before = new Map([[id, patch.status ? await currentStep(id) : null]]);
      const e = await updateEnquiry(id, patch, ctx.user.id);
      if (!e) throw new TRPCError({ code: "NOT_FOUND", message: "Enquiry not found." });
      // The customer hears about it by email; the panel does not wait for that.
      void mailStatusChanges(before);
      return forStaff(e);
    }),

  bulkUpdate: protectedProcedure
    .input(
      z.object({
        ids: z.array(z.number().int().positive()).min(1).max(100),
        status: status.optional(),
        assignedTo: z.number().int().positive().nullable().optional(),
        followUpDate: z.string().datetime().nullable().optional(),
        /** Also email each customer about the new status. */
        emailCustomers: z.boolean().optional(),
      })
    )
    .mutation(async ({ ctx, input }) => {
      const { ids, followUpDate, emailCustomers, ...rest } = input;
      const patch: Parameters<typeof bulkUpdateEnquiries>[1] = { ...rest };
      if (followUpDate !== undefined) patch.followUpDate = followUpDate ? new Date(followUpDate) : null;
      const before = new Map<number, Awaited<ReturnType<typeof currentStep>>>();
      if (emailCustomers && patch.status) for (const id of ids) before.set(id, await currentStep(id));
      const result = await bulkUpdateEnquiries(ids, patch, ctx.user.id);
      void mailStatusChanges(before);
      return result;
    }),

  // Deleting is permanent (and removes the CV), so only admins may do it.
  delete: adminProcedure.input(idInput).mutation(async ({ ctx, input }) => {
    const n = await deleteEnquiry(input.id, ctx.user.id);
    if (!n) throw new TRPCError({ code: "NOT_FOUND", message: "Enquiry not found." });
    return { success: true } as const;
  }),

  bulkDelete: adminProcedure
    .input(z.object({ ids: z.array(z.number().int().positive()).min(1).max(100) }))
    .mutation(async ({ ctx, input }) => bulkDeleteEnquiries(input.ids, ctx.user.id)),
});
