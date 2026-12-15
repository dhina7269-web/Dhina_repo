import { authRouter } from "./auth/router";
import { enquiriesRouter } from "./enquiries/router";
import { productsRouter } from "./products/router";
import { systemRouter } from "./_core/systemRouter";
import { router } from "./_core/trpc";

export const appRouter = router({
  // All API routes live under /api/ (see server/_core/index.ts).
  system: systemRouter,
  auth: authRouter,
  enquiries: enquiriesRouter,
  products: productsRouter,
});

export type AppRouter = typeof appRouter;
