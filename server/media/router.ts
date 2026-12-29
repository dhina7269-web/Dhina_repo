import { TRPCError } from "@trpc/server";
import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import { logActivity } from "../activity/store";
import { deleteMedia, listMedia } from "./store";

export const mediaRouter = router({
  list: protectedProcedure.query(() => listMedia()),

  /** Only images that nothing uses (live site and rollbacks included) can be deleted. */
  remove: protectedProcedure
    .input(z.object({ name: z.string().min(1).max(255) }))
    .mutation(async ({ ctx, input }) => {
      const r = await deleteMedia(input.name, ctx.user.role === "admin");
      if (r === "not_found") throw new TRPCError({ code: "NOT_FOUND", message: "Image not found." });
      if (r === "in_use") throw new TRPCError({ code: "BAD_REQUEST", message: "Image is used by products or content." });
      if (r === "on_site") {
        throw new TRPCError({
          code: "BAD_REQUEST",
          message: "The live site or a rollback copy still uses this image. It is removed automatically once no longer needed.",
        });
      }
      if (r === "protected") throw new TRPCError({ code: "FORBIDDEN", message: "Only an admin can delete pictures that came with the website." });
      await logActivity({ action: "deleted", entityType: "content", entityId: 0, userId: ctx.user.id, changes: { image: input.name } });
      return { success: true } as const;
    }),
});
