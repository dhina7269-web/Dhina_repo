# Admin backend plan (option C)

Decisions so far:
- Hosting: decide later. Everything is built and tested on this computer first.
- Admin login: email and password, one login per staff member.
- Enquiry alerts: an email alert, and every enquiry also listed in the admin panel.
- IndiaMART leads: later, as phase 2.

## How it will work

```
Visitor ──> Website (same design, same content)
              │  quote / contact / job form
              ▼
           Server (Node.js) ──> PostgreSQL database
              │                    ├─ enquiries
              │                    ├─ products, categories, photos
              │                    └─ admin users
              ▼
           Admin panel (/admin, login required)
              ├─ Enquiries: list, search, mark handled, export to Excel
              ├─ Products: add, edit, hide or remove, upload photos
              └─ "Publish changes": rebuilds the product pages
```

Product pages stay pre-built HTML, so the site stays fast and keeps its
Google ranking. When a product is changed, "Publish changes" rebuilds the
pages from the database in a few seconds.

## Phase 1a: foundation
1. Replace the starter template's sign-in (it only works on the Manus
   platform) with an email and password login. Passwords are stored hashed.
   Includes a login rate limit and secure session cookies.
2. Database tables: admin users, enquiries, job applications (with the CV
   file), products, product photos, categories.
3. Command to create the first admin account.
4. A local PostgreSQL database on this computer for testing.

## Phase 1b: enquiries
1. Quote, contact and job forms send to the server, where they are checked
   and saved. The hidden spam field the forms already have stays.
2. Job applications: the CV file is stored safely, with a size limit and
   only the file types the form already accepts.
3. An email alert to your sales address, sent through an email account
   you choose.
4. Admin panel, Enquiries screen: newest first, search, filter by type,
   mark as new, contacted or closed, add notes, export to Excel.
5. The thank-you messages on the forms stay as they are now. Only the
   sending is new.

## Phase 1c: products — implemented

- `pnpm products:import` loads all 554 products and 46 categories from
  `client/src/data/products.json` into Postgres (`--force` re-imports,
  `--verify` diffs the database export against the file field by field).
- Admin panel → Products: search, category and visibility filters,
  pagination; add, edit, hide or remove products; edit price, unit, specs,
  description, additional information, YouTube IDs, brochure and source
  links. `extraTables` are kept but not editable in the form.
- Product pictures: upload (auto-resized to WebP, max 1000px), reorder and
  choose the main picture. Uploads land in `client/public/images/`.
- "Publish changes" (admin role) rewrites `products.json`,
  `card-images.json`, `legacy-redirects.json` and remaps `photos.json`,
  then runs the Vite build and `scripts/prerender.mjs` so the static
  pages, bundle, sitemap, robots file and `_redirects` all match the
  database.
- Product URLs are stable slugs (`/products/<slug>`), generated once and
  never changed by renames, reorders, hides or deletes. Every URL change
  a publish causes is added to `legacy-redirects.json`, which produces
  Netlify `_redirects` 301s, redirect stub pages for other static hosts,
  an Express 301 middleware when the app runs as a server, and a
  client-side redirect in the SPA. Products hidden or deleted keep no
  redirect — their old URLs correctly return 404.
- Note: publish needs the dev dependencies installed (`pnpm install`) since
  it runs `vite build` on the server.

## Admin backlog items — implemented so far

- **Staff management** (Users screen, admin role): add logins with a
  generated temporary password, change roles, activate/deactivate (which
  signs the user out everywhere), reset passwords. Self-demotion and
  self-deactivation are blocked.
- **Forgot password**: `/admin/forgot` emails a single-use reset link
  (1 hour expiry, hashed token in `password_resets`); `/admin/reset`
  sets the new password and kills all sessions. Rate-limited, and always
  shows the same confirmation so emails can't be enumerated.
- **Dashboard** (`/admin`): enquiries today / this week / unanswered over
  24h, top requested products, catalogue health (live, hidden, missing
  photos, missing price), unpublished-changes count, last publish, and
  the publish history table.
- **Publish history + rollback**: every publish writes a `publishes` row
  (running → success / failed / rollback) with a jsonb snapshot of the
  four catalogue files. The dashboard diffs the current database export
  against the newest snapshot to show "N unpublished changes". Rollback
  restores the files from a snapshot and rebuilds; snapshots are pruned
  after the newest 15 publishes.
- **Activity log**: every product, enquiry status change, user update,
  category change, login, password reset, and publish/rollback is recorded
  in an `activity_log` table with who, what, and when. View it under
  Admin → Activity with filters by entity type and user.
- **Category management** (Admin → Categories, admin role): add, edit,
  delete (only if no products), and reorder categories. Changes affect
  the site after publish.
- **Enquiry assignment + follow-ups**: assign enquiries to staff, set
  follow-up dates, filter by assignee or overdue follow-ups, bulk
  update/delete selected enquiries. WhatsApp link on phone numbers.
  All changes are logged to the activity log.

## Review fixes (admin panel hardening)

- **Publishing is a background job.** "Publish changes" returns at once;
  the panel polls `products.publishState` and shows progress. The site is
  built into `dist/.build-<id>` and swapped in for `dist/public` only when
  the build succeeds, so the live site never goes blank. On failure the
  catalogue files are put back and the live site is untouched. A publish
  cut short by a server restart is marked failed at the next start.
- **Rollback** restores the site files only; the products in the database
  are not changed, so later edits show as unpublished changes again.
- **Published data and git.** `pnpm build` first runs
  `pnpm catalogue:restore`, which writes the catalogue files from the newest
  publish in the database, so a deploy from git cannot undo what was
  published. It also prerenders the static pages now.
- **Orphan pictures**: after each successful publish, uploaded pictures
  that no product or kept snapshot uses are deleted once a day old.
- **Security**: reset links use `SITE_URL` only (required in production;
  localhost allowed in development); forgot-password answers immediately
  for every email; deleting enquiries is admin-only and removes the CV
  file; the activity log is admin-only; staff see only names in the
  logins list.
- **Enquiries**: opening one marks it read (`seenAt`), shown separately
  from its status; unread ones are highlighted and counted on the dashboard.
- **Products**: sort (site order, recently edited, name, price), filters for
  products without a picture or price, bulk hide/show/move, several
  pictures per upload, a warning before leaving with unsaved changes, and a
  check that stops two people overwriting each other's edits.
- **Activity log**: records which product fields changed, one entry per
  item for bulk actions, links to the item, "Show older" paging; a logging
  failure no longer turns a successful save into an error.
- **Dashboard**: "today" uses `SITE_TIMEZONE` (default Asia/Kolkata); every
  tile links to the matching filtered list; the unpublished-changes count
  is cached until a product, category or publish changes.

## Enhancements (admin panel)

- **Email health**: every send attempt (enquiry alerts, password resets,
  staff replies) is recorded in `email_log`; the dashboard warns when the
  most recent sends failed, so broken SMTP is visible.
- **Duplicate product**: a "Duplicate" button on the product editor copies
  every field into a new hidden product with its own slug, as a starting
  point for a similar item.
- **Product SEO fields**: optional page title and meta description per
  product (Admin → product → "Search listing"). They flow into
  `products.json` at publish and are used for the prerendered page's
  `<title>`/meta tags and the SPA fallback; empty means auto-generated.
- **Duplicate enquiry detection**: the enquiry page lists earlier
  enquiries with the same email (case-insensitive) or phone (last 10
  digits), so repeat customers are spotted before replying twice.
- **Reply by email**: staff can email the visitor from the enquiry page.
  The subject defaults to a "Re: your … enquiry" line, the body is stored
  in `email_log` and shown as a reply thread on the enquiry, and a still-"new"
  enquiry is marked "Contacted" automatically.

## Site content screens (admin panel → Content)

Site content moved from committed JSON files into database tables, edited
in the admin panel, and exported to the same JSON files at publish (so
rollback and publish history cover content too). Until a type is edited its
committed file is used; the first time the admin opens a screen its rows
are seeded from that file, so the panel always shows what is live.

- **Site settings** (`/admin/content/settings`, admins edit): phone,
  display phone, WhatsApp, email, address lines, and the enquiry-alert
  recipient (overrides `ALERT_TO`). Feeds `settings.json`, the footer and
  the Contact page; the alert recipient is read live by the mailer.
- **Home page** (`/admin/content/home`): hero carousel slides (image
  upload, headline, italic ending, subtitle, dark/light text, focus
  point), the featured-products shelf (ordered product picks), and the
  three section image slots.
- **Photo gallery** (`/admin/content/gallery`): the Photos page rows —
  product, one of its images, optional price text, show/hide, order.
- **Job openings** (`/admin/content/jobs`): Careers page vacancies with
  bullet points, open/hidden toggle, ordering.
- **Customer reviews** (`/admin/content/reviews`): name, place, date,
  rating, product, text, optional reply, show/hide, ordering.

Content images upload through `POST /api/admin/content/image` (same
WebP pipeline as product images) and are protected from orphan cleanup.

## Product power tools

- **URL slug editing**: the product form has a slug field
  (`products.slug`, validated lowercase/dashes, unique). Changing it is
  safe — `buildLegacyRedirects` already maps the old `/products/<old>`
  URL to the new one at publish.
- **Bulk price update**: select products → enter a percent (+10 / -5) →
  `products.bulkPrice`. Prices are parsed from the display text and
  re-formatted with Indian digit grouping; products without a readable
  price are skipped and counted. Each change is logged.
- **CSV export/import**: `GET /api/admin/products.csv` downloads the whole
  catalogue (opens in Excel); `POST /api/admin/products/import` applies an
  edited file. Rows match by id → slug → exact name; **empty cells mean
  "unchanged"**, so partial updates are safe. Complex fields (specs,
  description, images…) travel as JSON in their cell for a lossless round
  trip. Every applied row is activity-logged (`via: csv-import`).
- **Media library** (`/admin/media`): every image on the server with a
  usage count (products + hero/section slots). Unused *uploaded* images
  can be deleted from the panel; imported catalogue photos are protected.
- **Preview before publish**: the Preview button on a product opens
  `/products/<slug>?preview=<id>` — the public page renders the
  unpublished database version (staff session required; a banner marks it
  as a preview).

## Security & accounts (admin panel → Account)

- **Signed-in devices**: every session for the account (browser/OS guess,
  IP, last activity) with per-device sign-out, "sign out other devices"
  and "sign out everywhere".
- **Two-factor (TOTP)**: optional authenticator-app second step. Setup
  shows a QR code + manual key; the account is only protected once a code
  verifies. Sign-in becomes password → 6-digit code via a 5-minute
  `login_tickets` row (max 5 attempts). Any staff account can enable it.
  Wrong codes are also limited per login (5 per 15 minutes, across all
  tickets), so knowing the password is not enough to guess a code.
  **Lost phone:** an admin can turn off another login's two-factor under
  Users. If the only admin loses theirs, run on the server:
  `pnpm admin:create --email them@company.com --reset-2fa`.
- **Orders** (`server/orders`, Admin → Orders): accepting a quote (online or
  “Mark won”) makes its order in the same transaction. Steps: confirmed,
  packed, dispatched, delivered, or cancelled; each can email the customer.
  Payments are entered by hand. Customers see the step and tracking on their
  request page, and also the balance on the quotation’s own page.
- **Backups** (`server/backup`, Admin → Backups): every night on the live
  server, the database (`pg_dump`) and all uploaded files go to `BACKUP_DIR`
  and to a second place (S3-compatible storage or `BACKUP_COPY_DIR`). Kept:
  14 days, 8 weeks, 12 months. Needs the PostgreSQL client tools. Restore
  steps are in GO-LIVE.md. `GET /api/admin/backup` still downloads the
  current database as .sql.

## Polish (dashboard, activity, mobile)

- **Dashboard extras**: a 14-day enquiry bar chart (site time zone, spam
  excluded, zero-filled) and an email-delivery card (sent/failed last 7
  days, last successful send).
- **Activity filters**: filter by action type and a from/to date range
  (calendar dates in the site's time zone). New entity types (content,
  system) and the backup action are labelled.
- **Mobile admin**: the top navigation becomes a horizontally scrollable
  strip on small screens instead of wrapping into rows; filters, bulk bar,
  forms and tables already collapse.

## Phase 1d: go live (needs hosting chosen)
1. Choose hosting: a server that runs Node.js and PostgreSQL (for example, a
   small VPS in Mumbai).
2. Set up the domain, HTTPS, automatic database backups and restart on
   crash.
3. Point the domain to the new site. The IndiaMART listing keeps running
   alongside it.

## Phase 2: later
- IndiaMART leads pulled into the same Enquiries screen (needs the
  IndiaMART CRM key).

## What I need from you, when we get there
- The email address that should receive enquiry alerts.
- The email account to send alerts from (Gmail or Zoho), with an app
  password. You enter this yourself on the server; I never type it.
- The names and emails of staff who need admin logins.

## Running it on this computer

The database is PostgreSQL. On this computer it is the local PostgreSQL 18
install (the `postgresql-x64-18` service); any PostgreSQL server works.

1. Create the database and a login (once, as the `postgres` user):
   `psql -U postgres -c "CREATE USER oprl WITH PASSWORD 'choose-a-password';"`
   `psql -U postgres -c "CREATE DATABASE oprl OWNER oprl;"`
2. Put the connection string in `.env`:
   `DATABASE_URL=postgres://oprl:choose-a-password@127.0.0.1:5432/oprl`
3. Create or update the tables: `pnpm db:migrate`
4. Import the catalogue (first time): `pnpm products:import`
5. Create a staff login:
   `pnpm admin:create --email you@company.com --name "Your Name"`
   (asks for the password; add `--role staff` for non-admin staff,
   `--reset` to set a new password for an existing login)
6. Start the site and API, then open http://localhost:3100/admin
   - PowerShell: `$env:NODE_ENV="development"; npx tsx watch server/_core/index.ts`
   - Git Bash / macOS / Linux: `pnpm dev`

`.env` holds the local database password and is not committed;
`.env.example` lists the settings.

## Enquiries (phase 1b)

- The Contact form and the Careers form send to `POST /api/enquiries`.
  A Contact form opened from a product ("Get best quote") is saved as a
  quote request with the product name.
- CVs: only the file types the form lists, up to 5 MB, saved with a random
  name in `UPLOAD_DIR` and downloadable only by signed-in staff.
- Spam: the hidden form field, plus at most 8 messages per hour from one
  connection.
- Admin panel → Enquiries: filter by status and type, search, open an
  enquiry, set New / Contacted / Closed / Spam, add notes, download the CV,
  and Export to Excel (CSV).
- Email alerts: fill in the SMTP settings in `.env` (see `.env.example`).
  Each alert contains the details, the CV as an attachment, and a link to
  the enquiry; replying to it answers the visitor.

## Sales features

- **Quotations** (Admin → Quotes, or "Create quote" on an enquiry): pick
  products from the catalogue (price and unit filled in, editable), set
  quantity, discount and GST, validity and terms. Totals are worked out the
  same way everywhere (`shared/quote.ts`). Email it as a formatted quote
  (logged on the enquiry; a new enquiry becomes "contacted"), print or save
  as PDF, or share the summary on WhatsApp. A sent quote is frozen; "Copy as
  new version" makes a revised draft. Mark won or lost (closes the enquiry).
  Numbers look like `Q-2026-0042`.
- **Customers** (Admin → Customers): built from enquiries, grouped by email
  (or the last 10 phone digits when there is no email). Shows enquiries,
  open ones, quotes and value won. Each enquiry shows "2nd of 3 enquiries
  from this customer".
- **Daily follow-up digest**: at `DIGEST_HOUR` (default 9, site time) each
  login gets its overdue and due-today follow-ups by email; admins also get
  unassigned ones. Turn it off, or send a copy now, under Account.
- **WhatsApp follow-up**: the WhatsApp link on an enquiry opens with a
  ready-written opening line.
- **Price history**: every price or unit change (editor, bulk price,
  spreadsheet import) is kept; see "Price history" in the product editor.
- **Availability**: in stock / made to order / discontinued badge on the
  product page (also a CSV column).
- **Before publishing**: the dashboard lists which products will change and
  what about them (old → new price).
- **Dashboard**: quote tiles (drafts, awaiting reply, sent and won in 30
  days), where enquiries come from (website vs IndiaMART), and products with
  weak search text (no SEO description and a short description).
- **Announcement bar**: Content → Settings; shown across the top of the
  site after publishing; visitors can close it.
