import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import { logActivities } from "../activity/store";
import { deleteMedia, listMedia, type MediaDeletion } from "./store";

const WHY_KEPT: Record<Exclude<MediaDeletion, "deleted">, string> = {
  not_found: "already deleted",
  in_use: "used by a product or a page",
  on_site: "still on the live site or in a rollback copy",
  protected: "came with the website, so only an admin can delete it",
};

export const mediaRouter = router({
  list: protectedProcedure.query(() => listMedia()),

  /** Only images that nothing uses (live site and rollbacks included) can be deleted; the others are kept and reported. */
  remove: protectedProcedure
    .input(z.object({ names: z.array(z.string().min(1).max(255)).min(1).max(5000) }))
    .mutation(async ({ ctx, input }) => {
      const results = [...(await deleteMedia(input.names, ctx.user.role === "admin"))];
      const deleted = results.filter(([, r]) => r === "deleted").map(([name]) => name);
      await logActivities(deleted.map(image => ({ action: "deleted", entityType: "content", entityId: 0, userId: ctx.user.id, changes: { image } })));
      const kept = results.flatMap(([name, r]) => (r === "deleted" ? [] : [{ name, reason: WHY_KEPT[r] }]));
      return { deleted: deleted.length, kept };
    }),
});
