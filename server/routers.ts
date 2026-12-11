import { authRouter } from "./auth/router";
import { systemRouter } from "./_core/systemRouter";
import { router } from "./_core/trpc";

export const appRouter = router({
  // All API routes live under /api/ (see server/_core/index.ts).
  system: systemRouter,
  auth: authRouter,
});

export type AppRouter = typeof appRouter;
