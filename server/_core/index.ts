import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import { createServer } from "http";
import { createExpressMiddleware } from "@trpc/server/adapters/express";
import { publicPlatformScript } from "./publicConfig";
import { appRouter } from "../routers";
import { createContext } from "./context";
import { enquiryRoutes } from "../enquiries/http";
import { quoteRoutes } from "../quotes/http";
import { emailCodeRoutes } from "../enquiries/emailCodeHttp";
import { startEmailRetries } from "../enquiries/retry";
import { visitRoutes } from "../analytics/http";
import { startVisitCleanup } from "../analytics/store";
import { productImageRoutes } from "../products/http";
import { contentImageRoutes } from "../content/http";
import { backupRoutes } from "../backup/http";
import { startBackupScheduler } from "../backup/run";
import { projectRoot } from "../products/paths";
import { markInterruptedPublishes } from "../products/publish";
import { startDigestScheduler } from "../followups/digest";
import { startInboxReader } from "../inbox/sync";
import { siteUrl } from "./siteUrl";
import { serveStatic, setupVite } from "./vite";

async function startServer() {
  // A publish cut short by a restart is recorded as failed, not left "running".
  if (process.env.DATABASE_URL) {
    await markInterruptedPublishes().catch(err => console.error("[Publish] Start-up check failed:", err.message));
  }
  // Daily follow-up digest emails (no-op without DATABASE_URL or SMTP).
  startDigestScheduler();
  // Customers' email replies (no-op without a mailbox to read).
  startInboxReader();
  // Enquiry emails that failed are sent again (live server only).
  startEmailRetries();
  // Nightly backup (live server, or where BACKUP_DIR is set).
  startBackupScheduler();
  // Website visits older than a year are removed.
  startVisitCleanup();
  const app = express();
  const server = createServer(app);
  app.disable("x-powered-by");
  // Behind a reverse proxy (nginx, a load balancer) set TRUST_PROXY=1 so the
  // visitor's real IP is used for sign-in limits and enquiry records.
  if (process.env.TRUST_PROXY) app.set("trust proxy", Number(process.env.TRUST_PROXY) || process.env.TRUST_PROXY);
  app.use((_req, res, next) => {
    res.setHeader("X-Content-Type-Options", "nosniff");
    res.setHeader("Referrer-Policy", "strict-origin-when-cross-origin");
    next();
  });
  // API bodies are small JSON; file uploads get their own handler.
  app.use(express.json({ limit: "1mb" }));
  app.use(express.urlencoded({ limit: "1mb", extended: true }));
  // Keep the admin panel out of search engines.
  app.use("/admin", (_req, res, next) => {
    res.setHeader("X-Robots-Tag", "noindex, nofollow");
    res.setHeader("X-Frame-Options", "DENY");
    next();
  });
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  // Website forms (with CV upload) and staff file downloads.
  app.use(enquiryRoutes);
  app.use(quoteRoutes);
  // Emailed codes: confirming an address, and the Track your request page.
  app.use(emailCodeRoutes);
  // Website visits, for Admin → Analytics.
  app.use(visitRoutes);
  // Staff product photo uploads.
  app.use(productImageRoutes);
  app.use(contentImageRoutes);
  // Backup downloads for admins.
  app.use(backupRoutes);
  // tRPC API
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext,
    })
  );
  // Product URLs that changed at the last publish 301 to their slug.
  // The map is rewritten by "Publish changes"; reload it when it changes.
  const redirectsFile = path.join(projectRoot(), "client", "src", "data", "legacy-redirects.json");
  let redirectsCache: { mtimeMs: number; map: Record<string, string> } | null = null;
  app.use((req, res, next) => {
    if (req.method !== "GET" && req.method !== "HEAD") return next();
    try {
      const { mtimeMs } = fs.statSync(redirectsFile);
      if (!redirectsCache || redirectsCache.mtimeMs !== mtimeMs) {
        redirectsCache = { mtimeMs, map: JSON.parse(fs.readFileSync(redirectsFile, "utf8")) };
      }
      const to = redirectsCache.map[req.path];
      if (to) {
        const mark = req.originalUrl.indexOf("?");
        res.redirect(301, mark < 0 ? to : to + req.originalUrl.slice(mark));
        return;
      }
    } catch {
      // No redirects file yet.
    }
    next();
  });
  // development mode uses Vite, production mode uses static files
  if (process.env.NODE_ENV === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  const port = Number(process.env.PORT || "3000");
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error("Invalid PORT");
  server.on("error", error => { console.error("Server failed:", error.message); process.exit(1); });
  server.listen(port, "0.0.0.0", () => {
    console.log(`Server listening on port ${port}`);
    if (process.env.NODE_ENV === "production" && !siteUrl()) {
      console.warn("[Mail] SITE_URL is not set: emails go out without the Check progress and quotation links.");
    }
    // A full address, so terminals show it as a clickable link.
    if (process.env.NODE_ENV !== "production") {
      console.log(`  Website: http://localhost:${port}/`);
      console.log(`  Admin:   http://localhost:${port}/admin`);
    }
  });
}

startServer().catch(error => { console.error(error); process.exit(1); });
