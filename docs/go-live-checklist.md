# Go-live checklist

Things to do before (and right after) putting the site on the live server.
Tick them off in order. Commands are run in the project folder on the server.

## 1. Fix first (known issues in the code)

- [ ] **The enquiry alert email address is public.** The published
      `settings.json` (shipped with the website) includes `alertTo`, the
      internal address that receives enquiry alerts. Remove `alertTo` from
      what gets published (it is only needed by the server), then publish once.
      See `getSettings` in `server/content/store.ts` and the publish step in
      `server/products/publish.ts`.
- [ ] **The site address is hard-coded as `https://www.orangeindia.co.in`.**
      If the live site uses a different domain, change it in all of these,
      or search engines will be pointed at the wrong site:
  - `scripts/prerender.mjs` (`const origin = …`, used for the sitemap and
    the prerendered pages' canonical links)
  - `client/src/lib/meta.ts` (canonical link and `og:url`, two places)
  - `client/public/robots.txt` (`Sitemap:` line)
  - `client/public/sitemap.xml` (rebuilt by `pnpm build`)

  (The `url` fields in `products.json` are the original catalogue source
  pages, not this site's address — leave them.)

## 2. Server and database

- [ ] Node.js (same major version as development) and `pnpm` installed.
- [ ] A PostgreSQL database and user created for the site.
- [ ] Install **all** dependencies, including dev ones — "Publish changes"
      rebuilds the site on the server and needs them:
      `pnpm install`
- [ ] Create `.env` from `.env.example` and fill it in (section 3).
      Never commit `.env`.
- [ ] Create the database tables / apply every migration, including
      `0010_sales-features` (quotes, customers, price history, announcement):
      `pnpm db:migrate`
- [ ] Do **not** copy the local development database to the live server —
      it contains test logins (e.g. `claude-check@example.test`), test
      activity entries and `admin@oprl.local`. Start live with a clean
      database and import products (`pnpm products:import`) or restore a
      deliberate export.

## 3. `.env` settings on the live server

| Setting | What to set |
| --- | --- |
| `DATABASE_URL` | The live PostgreSQL connection string. |
| `PORT` | Port the Node server listens on (nginx forwards to it). |
| `TRUST_PROXY` | `1` when behind nginx / a load balancer, so the visitor's real IP is used for sign-in limits and enquiry records. |
| `SITE_URL` | The real public address, e.g. `https://www.example.com` (the same domain as in section 1). **Required** — without it password-reset emails are not sent and alert emails have no admin link. |
| `SITE_TIMEZONE` | `Asia/Kolkata` (default) unless the business is elsewhere. |
| `UPLOAD_DIR` | A folder **outside** the website folder for uploaded CVs, e.g. `/var/oprl/uploads`. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | The mail account that sends alerts, reset links, quotations and the daily digest. For Gmail use an App Password. |
| `ALERT_TO` | Who receives new-enquiry alerts (comma-separated). Can be overridden in Site settings. |
| `ALERT_FROM` | The sender address (must be allowed by the SMTP account). |
| `DIGEST_HOUR` | Hour (0–23, site time) the daily follow-up email goes out. Default 9. |

## 4. Build and run

- [ ] Build: `pnpm build`
      (this first restores the catalogue from the newest publish in the
      database, so a deploy from git never undoes what was published).
- [ ] Start: `pnpm start` — run it under a process manager (pm2 or a
      systemd service) so it restarts after a crash or reboot.
- [ ] Put nginx (or similar) in front with **HTTPS** (e.g. Let's Encrypt),
      forwarding to `PORT`. Redirect `http://` to `https://`.
- [ ] Allow larger uploads in nginx for product pictures and CVs
      (e.g. `client_max_body_size 20m;`).

## 5. Admin accounts

- [ ] Create the real admin login on the live server:
      `pnpm admin:create --email you@company.com --name "Your Name" --role admin`
- [ ] Sign in, then turn on two-factor sign-in (Account page) for every admin.
- [ ] Create staff logins from Admin → Logins (role "Staff").
- [ ] Each person checks Account → Notifications (daily follow-up email on/off).

## 6. Check it works (on the live site)

- [ ] Admin → Site settings: phone, WhatsApp number, email, address are
      correct; Save; **Publish changes**.
- [ ] Send a test enquiry from the website form → it appears in Admin →
      Enquiries and the alert email arrives.
- [ ] "Forgot password?" on the sign-in page sends a working reset link.
- [ ] Create a test quotation, send it to your own email, check the email
      and the Print / PDF view; then delete it.
- [ ] Account → "Email me today's list now" delivers the follow-up digest.
- [ ] Dashboard → Email delivery shows no failures.
- [ ] Edit one product, Publish, and confirm the product page updates.
- [ ] Optional: set an announcement in Site settings, publish, check the bar
      shows on the site, then clear it.
- [ ] Open the site on a phone: pages, enquiry form, WhatsApp/call links.

## 7. Search engines

- [ ] The admin pages are already `noindex`; confirm `/admin` does not show
      up in search results.
- [ ] Submit the sitemap to Google Search Console once the domain is live.
- [ ] Dashboard → Catalogue health: work down "Live products with weak search
      text" (add SEO descriptions) and products without a picture or price.

## 8. Backups (set up before real enquiries arrive)

- [ ] Daily database backup, kept off the server, e.g. a cron job running
      `pg_dump "$DATABASE_URL" > oprl-$(date +%F).sql`.
- [ ] Back up the uploaded files too: `client/public/images/` (product
      pictures uploaded from the admin) and `UPLOAD_DIR` (CVs). These are not
      in git.
- [ ] Try restoring a backup once, so you know it works.

## 9. After each future deploy

- [ ] `git pull`
- [ ] `pnpm install`
- [ ] `pnpm db:migrate` (applies any new migration)
- [ ] `pnpm build`
- [ ] Restart the process (`pm2 restart …` / `systemctl restart …`).
