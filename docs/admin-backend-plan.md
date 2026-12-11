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
           Server (Node.js) ──> MySQL database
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
4. A local MySQL database on this computer for testing.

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

## Phase 1c: products
1. Import all 554 products, exactly as they are now: no text, price or
   photo changes. A check confirms the imported data matches the current
   file field by field.
2. Admin panel, Products screen: search and filter; add, edit, hide or
   remove; prices, specs, description, category, brochure link; upload
   and reorder photos.
3. "Publish changes" rebuilds the site pages from the database.

## Phase 1d: go live (needs hosting chosen)
1. Choose hosting: a server that runs Node.js and MySQL (for example, a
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

## Running it on this computer (phase 1a)

Needs Docker Desktop running.

1. Start the test database (first time it is created automatically):
   `docker start oprl-mysql`
2. Create or update the tables: `npx drizzle-kit migrate` (reads `DATABASE_URL` from `.env`)
3. Create a staff login:
   `pnpm admin:create --email you@company.com --name "Your Name"`
   (asks for the password; add `--role staff` for non-admin staff,
   `--reset` to set a new password for an existing login)
4. Start the site and API, then open http://localhost:3100/admin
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
