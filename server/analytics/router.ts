import { z } from "zod";
import { protectedProcedure, router } from "../_core/trpc";
import { analyticsReport, RANGES, type Range } from "./store";

export const analyticsRouter = router({
  report: protectedProcedure
    .input(z.object({ days: z.number().refine((n): n is Range => RANGES.some(r => r === n)) }))
    .query(({ input }) => analyticsReport(input.days)),
});
