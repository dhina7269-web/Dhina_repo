import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import { countByStatus, getEnquiry, listEnquiries, updateEnquiry } from "./store";

const kind = z.enum(["quote", "contact", "job"]);
const status = z.enum(["new", "contacted", "closed", "spam"]);

/** Staff never need the visitor's IP or the stored file name on disk. */
const forStaff = <T extends { ip: unknown; fileKey: unknown }>({ ip: _ip, fileKey, ...rest }: T) => ({
  ...rest,
  hasFile: Boolean(fileKey),
});

export const enquiriesRouter = router({
  list: protectedProcedure
    .input(
      z.object({
        kind: kind.optional(),
        status: status.optional(),
        q: z.string().max(200).optional(),
        page: z.number().int().min(1).max(10_000).default(1),
      })
    )
    .query(async ({ input }) => {
      const pageSize = 25;
      const { rows, total } = await listEnquiries(input, input.page, pageSize);
      return { rows: rows.map(forStaff), total, page: input.page, pageSize };
    }),

  counts: protectedProcedure.query(() => countByStatus()),

  get: protectedProcedure.input(z.object({ id: z.number().int().positive() })).query(async ({ input }) => {
    const e = await getEnquiry(input.id);
    if (!e) throw new TRPCError({ code: "NOT_FOUND", message: "Enquiry not found." });
    return forStaff(e);
  }),

  update: protectedProcedure
    .input(z.object({ id: z.number().int().positive(), status: status.optional(), notes: z.string().max(5000).optional() }))
    .mutation(async ({ input }) => {
      const { id, ...patch } = input;
      const e = await updateEnquiry(id, patch);
      if (!e) throw new TRPCError({ code: "NOT_FOUND", message: "Enquiry not found." });
      return forStaff(e);
    }),
});
