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
  `card-images.json` and remaps `photos.json`, then runs the Vite build and
  `scripts/prerender.mjs` so the static pages, bundle, sitemap and robots
  file all match the database. Product ids on the site stay positional, so
  hiding or deleting a product renumbers the products after it — their
  URLs change, as they always have on this static catalogue.
- Note: publish needs the dev dependencies installed (`pnpm install`) since
  it runs `vite build` on the server.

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
