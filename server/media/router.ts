import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import { deleteMedia, listMedia } from "./store";

export const mediaRouter = router({
  list: protectedProcedure.query(() => listMedia()),

  /** Only uploaded, unreferenced images can be deleted. */
  remove: protectedProcedure
    .input(z.object({ name: z.string().min(1).max(255) }))
    .mutation(async ({ input }) => {
      const r = await deleteMedia(input.name);
      if (r === "not_found") throw new TRPCError({ code: "NOT_FOUND", message: "Image not found." });
      if (r === "in_use") throw new TRPCError({ code: "BAD_REQUEST", message: "Image is used by products or content." });
      if (r === "protected") throw new TRPCError({ code: "FORBIDDEN", message: "Catalogue images can't be deleted here." });
      return { success: true } as const;
    }),
});
