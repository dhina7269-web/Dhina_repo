import { authRouter } from "./auth/router";
import { enquiriesRouter } from "./enquiries/router";
import { analyticsRouter } from "./analytics/router";
import { backupsRouter } from "./backup/router";
import { ordersRouter } from "./orders/router";
import { activityRouter } from "./activity/router";
import { categoriesRouter } from "./categories/router";
import { contentRouter } from "./content/router";
import { mediaRouter } from "./media/router";
import { dashboardRouter } from "./dashboard/router";
import { productsRouter } from "./products/router";
import { quotesRouter } from "./quotes/router";
import { customersRouter } from "./customers/router";
import { usersRouter } from "./users/router";
import { systemRouter } from "./_core/systemRouter";
import { router } from "./_core/trpc";

export const appRouter = router({
  // All API routes live under /api/ (see server/_core/index.ts).
  system: systemRouter,
  auth: authRouter,
  enquiries: enquiriesRouter,
  products: productsRouter,
  users: usersRouter,
  dashboard: dashboardRouter,
  activity: activityRouter,
  analytics: analyticsRouter,
  backups: backupsRouter,
  orders: ordersRouter,
  categories: categoriesRouter,
  content: contentRouter,
  media: mediaRouter,
  quotes: quotesRouter,
  customers: customersRouter,
});

export type AppRouter = typeof appRouter;
