import { jsxLocPlugin } from "@builder.io/vite-plugin-jsx-loc";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { defineConfig, loadEnv, type Plugin, type ViteDevServer } from "vite";
import { buildHomeCatalogue } from "./client/src/lib/homeCatalogue";
import { HOME_CATALOGUE, SITE_DATA_NAMES, saveBuildInfo, siteDataUrl, writeSiteData } from "./server/products/siteData";
import { siteOriginFrom } from "./shared/siteOrigin";
import { publicPlatformScript } from "./server/_core/publicConfig";

// =============================================================================
// Manus Debug Collector - Vite Plugin
// Writes browser logs directly to files, trimmed when exceeding size limit
// =============================================================================

const PROJECT_ROOT = import.meta.dirname;
/** Paths the dev server must not watch: outside the project, or not source. */
function notOurSource(file: string) {
  const rel = path.relative(PROJECT_ROOT, path.resolve(file));
  return rel.startsWith("..") || path.isAbsolute(rel) || /^(dist|uploads|docs|\.(?!env)[^\\/]*)([\\/]|$)/.test(rel);
}

const LOG_DIR = path.join(PROJECT_ROOT, ".manus-logs");
const MAX_LOG_SIZE_BYTES = 1 * 1024 * 1024; // 1MB per log file
const TRIM_TARGET_BYTES = Math.floor(MAX_LOG_SIZE_BYTES * 0.6); // Trim to 60% to avoid constant re-trimming

type LogSource = "browserConsole" | "networkRequests" | "sessionReplay";

function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) {
    fs.mkdirSync(LOG_DIR, { recursive: true });
  }
}

function trimLogFile(logPath: string, maxSize: number) {
  try {
    if (!fs.existsSync(logPath) || fs.statSync(logPath).size <= maxSize) {
      return;
    }

    const lines = fs.readFileSync(logPath, "utf-8").split("\n");
    const keptLines: string[] = [];
    let keptBytes = 0;

    // Keep newest lines (from end) that fit within 60% of maxSize
    const targetSize = TRIM_TARGET_BYTES;
    for (let i = lines.length - 1; i >= 0; i--) {
      const lineBytes = Buffer.byteLength(`${lines[i]}\n`, "utf-8");
      if (keptBytes + lineBytes > targetSize) break;
      keptLines.unshift(lines[i]);
      keptBytes += lineBytes;
    }

    fs.writeFileSync(logPath, keptLines.join("\n"), "utf-8");
  } catch {
    /* ignore trim errors */
  }
}

function writeToLogFile(source: LogSource, entries: unknown[]) {
  if (entries.length === 0) return;

  ensureLogDir();
  const logPath = path.join(LOG_DIR, `${source}.log`);

  // Format entries with timestamps
  const lines = entries.map((entry) => {
    const ts = new Date().toISOString();
    return `[${ts}] ${JSON.stringify(entry)}`;
  });

  // Append to log file
  fs.appendFileSync(logPath, `${lines.join("\n")}\n`, "utf-8");

  // Trim if exceeds max size
  trimLogFile(logPath, MAX_LOG_SIZE_BYTES);
}

/**
 * Vite plugin to collect browser debug logs
 * - POST /__manus__/logs: Browser sends logs, written directly to files
 * - Files: browserConsole.log, networkRequests.log, sessionReplay.log
 * - Auto-trimmed when exceeding 1MB (keeps newest entries)
 */
function vitePluginManusDebugCollector(): Plugin {
  return {
    name: "manus-debug-collector",

    transformIndexHtml(html) {
      if (process.env.NODE_ENV === "production") {
        return html;
      }
      return {
        html,
        tags: [
          {
            tag: "script",
            attrs: {
              src: "/__manus__/debug-collector.js",
            },
            injectTo: "head",
          },
        ],
      };
    },

    configureServer(server: ViteDevServer) {
      // POST /__manus__/logs: Browser sends logs (written directly to files)
      server.middlewares.use("/__manus__/logs", (req, res, next) => {
        if (req.method !== "POST") {
          return next();
        }

        const handlePayload = (payload: any) => {
          // Write logs directly to files
          if (payload.consoleLogs?.length > 0) {
            writeToLogFile("browserConsole", payload.consoleLogs);
          }
          if (payload.networkRequests?.length > 0) {
            writeToLogFile("networkRequests", payload.networkRequests);
          }
          if (payload.sessionEvents?.length > 0) {
            writeToLogFile("sessionReplay", payload.sessionEvents);
          }

          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ success: true }));
        };

        const reqBody = (req as { body?: unknown }).body;
        if (reqBody && typeof reqBody === "object") {
          try {
            handlePayload(reqBody);
          } catch (e) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: false, error: String(e) }));
          }
          return;
        }

        let body = "";
        req.on("data", (chunk) => {
          body += chunk.toString();
        });

        req.on("end", () => {
          try {
            const payload = JSON.parse(body);
            handlePayload(payload);
          } catch (e) {
            res.writeHead(400, { "Content-Type": "application/json" });
            res.end(JSON.stringify({ success: false, error: String(e) }));
          }
        });
      });
    },
  };
}

// Static development and static publishing use the same public-value whitelist
// as Express. Runtime-only secrets never enter the browser bundle. Express keeps
// serving this path dynamically when the application server is selected.
function vitePluginPublicPlatformConfig(): Plugin {
  return {
    name: "manus-public-platform-config",
    configureServer(server) {
      server.middlewares.use("/api/platform/config.js", (_req, res) => {
        res.setHeader("Content-Type", "application/javascript");
        res.setHeader("Cache-Control", "no-store");
        res.end(publicPlatformScript());
      });
    },
    generateBundle() {
      this.emitFile({ type: "asset", fileName: "api/platform/config.js", source: publicPlatformScript() });
    },
  };
}

/** "virtual:home-catalogue": what the home page shows of the catalogue (see lib/homeCatalogue.ts). */
function vitePluginHomeCatalogue(): Plugin {
  const id = "virtual:home-catalogue";
  const data = (name: string) => path.join(PROJECT_ROOT, "client", "src", "data", name);
  return {
    name: "home-catalogue",
    resolveId: source => (source === id ? `\0${id}` : undefined),
    load(loaded) {
      if (loaded !== `\0${id}`) return;
      const read = (name: string) => {
        this.addWatchFile(data(name));
        return JSON.parse(fs.readFileSync(data(name), "utf8"));
      };
      return `export default ${JSON.stringify(buildHomeCatalogue(read("products.json"), read("home-featured.json"), read("home-content.json").mobile?.featured))}`;
    },
  };
}

/**
 * Builds only: what the admin panel publishes stays out of the bundle, in
 * /site-data/*.js, so publishing does not need a new build (see siteData.ts).
 */
function vitePluginSiteData(): Plugin {
  const names = SITE_DATA_NAMES.join("|");
  const dataFile = new RegExp(`[\\\\/]data[\\\\/](${names})\\.json$`);
  let out = "";
  return {
    name: "site-data",
    apply: "build",
    enforce: "pre",
    configResolved(config) {
      out = path.resolve(config.root, config.build.outDir);
    },
    resolveId(source) {
      const name = source === "virtual:home-catalogue" ? HOME_CATALOGUE : dataFile.exec(source)?.[1];
      return name ? { id: siteDataUrl(name), external: "absolute" } : undefined;
    },
    closeBundle(error) {
      if (error) return;
      writeSiteData(PROJECT_ROOT, out);
      saveBuildInfo(PROJECT_ROOT, out, siteUrl);
    },
  };
}

const plugins = [vitePluginSiteData(), vitePluginPublicPlatformConfig(), vitePluginHomeCatalogue(), react(), tailwindcss(), jsxLocPlugin(), vitePluginManusDebugCollector()];

// The site's public address (SITE_URL in .env), baked into the pages for canonical links.
const siteUrl = process.env.SITE_URL ?? loadEnv("production", import.meta.dirname, "SITE_URL").SITE_URL;
const siteOrigin = siteOriginFrom(siteUrl);

export default defineConfig({
  plugins,
  define: { __SITE_ORIGIN__: JSON.stringify(siteOrigin) },
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "client", "src"),
      "@shared": path.resolve(import.meta.dirname, "shared"),
      "@assets": path.resolve(import.meta.dirname, "attached_assets"),
    },
  },
  envDir: path.resolve(import.meta.dirname),
  root: path.resolve(import.meta.dirname, "client"),
  publicDir: path.resolve(import.meta.dirname, "client", "public"),
  build: {
    outDir: path.resolve(import.meta.dirname, "dist/public"),
    emptyOutDir: true,
  },
  server: {
    host: true,
    // Watch the project's own source only. Watching everything (built files,
    // even neighbouring projects) reloaded pages for no reason, and on Windows
    // it locks the folders, so "Publish changes" could not swap the site in.
    watch: { ignored: [notOurSource] },
    allowedHosts: [
      ".manuspre.computer",
      ".manus.computer",
      ".manus-asia.computer",
      ".manuscomputer.ai",
      ".manusvm.computer",
      "localhost",
      "127.0.0.1",
    ],
    fs: {
      strict: true,
      // Setting deny replaces Vite's defaults, so they are repeated here first. Then dotfiles, and the
      // browser debug logs: they can hold request data of the people testing the Preview.
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/.*", "**/.manus-logs/**"],
    },
  },
});
