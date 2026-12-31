# Live pannumbodhu enna pannanum

Last update: 31 Dec 2026

Mela irundhu keezha, order-la pannunga. Mudicha step-la `[ ]`-a `[x]`-nu maathunga.

- **Mudhal thadava live podreengala?** → Part A
- **Already live-la iruku, pudhu code mattum podanuma?** → Part B

---

## Ippo pending: aduthu live podumbodhu idhai marakkaadheenga

Pudhu feature panna panna inga serthutte varuvom. Live-la pannadhum tick pannunga.

| ✓ | Feature | Live-la enna pannanum |
| --- | --- | --- |
| [ ] | Quote follow-up, GST quote, online accept, saved replies, fix list (31 Dec 2026) | `pnpm db:migrate` run pannunga (`0013`-la irundhu `0015` varai, ore command podhum). Illana Quotes, Products pages velai seiyaadhu. |
| [ ] | GST quote | Admin → Quotes → **GST and bank details**-la GSTIN, bank account, usual terms podunga. |
| [ ] | GST quote | Admin → Products → **Fix list** → HSN code. Oru category-ku motthamaa podalaam. Code-a accountant kitta confirm pannunga. |
| [ ] | Online accept | `.env`-la `SITE_URL` sariyaa irukanum. Illana quote mail-la link varaadhu, illa thappaana address-ku pogum. |
| [ ] | Saved replies | Admin → Enquiries → oru enquiry → **Edit saved replies**. 4 ready-made badhil iruku, ungaluku yetha maadhiri maathunga. |
| [ ] | Announcement bar | Ippo "merry christmas"-nu iruku. Site settings-la maathunga illa empty pannunga, apram Publish. |
| [ ] | WhatsApp number | Ippo landline number (8047643705) dhaan iruku. WhatsApp irukura mobile number podunga. |
| [ ] | Customer reply admin-laye paakuradhu (31 Dec 2026) | `pnpm install` run pannunga (mela irukura `pnpm db:migrate`-um venum). Gmail-na vera setting venaam: mail anuppura adhe account-a dhaan padikkum. Vera mail company-na `.env`-la `IMAP_HOST` podunga. |
| [ ] | Customer reply | Live-ku business-ku mattum oru thani Gmail account use pannunga. Unga computer-layum live-layum ore account irundha rendu edathulayum padikkum. |
| [ ] | Request tracking, mail code, status mail, brochure (31 Dec 2026) | `SITE_URL`, `LINK_SECRET`, `SMTP_...` `.env`-la irukanum. Illana code mail pogaadhu, tracking link varaadhu. |
| [ ] | Customer options | Admin → Site content → **Customer options** paarunga: mail code, tracking page, status mail, brochure ellaame ON-la iruku. Venaamnaa OFF pannitu **Publish**. |
| [ ] | Contact email | Site settings-la unmaiyaana email podunga. Customer-ku pora mail-layum brochure-layum adhu dhaan theriyum. |
| [ ] | Alert email | Dashboard-la "alert address illa"-nu vandhaa, Site settings-la illa `.env` `ALERT_TO`-la podunga. |
| [ ] | Website visitors / Analytics (31 Dec 2026) | `pnpm db:migrate` run pannunga (`0016`). Apram Admin → **Analytics**. Live-la pottadhula irundhu dhaan count aagum. |
| [ ] | Analytics | nginx pinnaadi irundha `.env`-la `TRUST_PROXY=1` kandippaa venum. Illana ella visitors-um ore aal-aa count aagalaam. |
| [ ] | Analytics | Live-la oru private window-la website-a thirandhu, Admin → Analytics → **Today**-la 1 visitor varudhaa paarunga. Admin sign-in panna browser count aagaadhu. |
| [ ] | Terms page | "Enquiry information" pakkathula "enquiries save aagaadhu"-nu pazhaya vari iruku, ippo adhu thappu. Sariyaana privacy vaarthai kudunga. |
| [ ] | Orders page (31 Dec 2026) | `pnpm db:migrate` (`0018`). Munnaadiye "Won" aana quotes-kku order thaanaa create aagum: Admin → **Orders**-la avaiyoda step-a (Delivered) um, vandha payment-um sari pannunga. |
| [ ] | Automatic backup (31 Dec 2026) | `pnpm db:migrate` (`0017`), apram Step 8 pannunga. |
| [ ] | Customer request cancel (31 Dec 2026) | `pnpm db:migrate` (`0019`). Illana Enquiries, request page velai seiyaadhu. Venaamnaa Admin → **Customer options**-la OFF pannunga. |
| [ ] | Product video (31 Dec 2026) | Database-la edhuvum venaam, `pnpm build` podhum. nginx illa Cloudflare-la `Content-Security-Policy` potturundha, `frame-src`-la `https://www.youtube-nocookie.com` serkanum. Live-la oru product video play aagudhaa paarunga. |
| [ ] | Gmail password | Chat-la share pannadhaala pazhaya app password-a delete pannitu, live-ku pudhusu create pannunga. |

---

## Part A: Mudhal thadava live podradhu

### Step 1: Server ready pannunga

- [ ] Oru server (VPS) venum. **Netlify mattum podhaadhu:** website theriyum, aana admin, enquiry form, quote link edhuvum velai seiyaadhu.
- [ ] Server-la Node.js 22, `pnpm`, PostgreSQL install pannunga.
- [ ] PostgreSQL-la pudhu, empty database onnu create pannunga.
- [ ] Unga computer-la irukura database-a live-ku copy pannaadheenga. Adhula test login, test data iruku.
- [ ] Code-a edunga (`git clone`), project folder-kulla poi:

```
pnpm install
```

### Step 2: `.env` file fill pannunga

`.env.example`-a copy panni `.env`-nu peyar vainga. `.env`-a yaarukum anuppaadheenga, git-la podaadheenga.

**Kandippaa venum**

| Peyar | Enna podanum |
| --- | --- |
| `DATABASE_URL` | Live database address |
| `PORT` | Server odura port, e.g. `3100` |
| `SITE_URL` | Unga website address, e.g. `https://www.example.com`. `localhost` podaadheenga. |
| `TRUST_PROXY` | `1` (nginx pinnaadi irundha) |
| `UPLOAD_DIR` | CV save aagura folder, website folder-ku **veliya**, e.g. `/var/oprl/uploads` |
| `LINK_SECRET` | Neelamaana random ezhuthu. Pinnaadi maathaadheenga: maathinaa pazhaya quote link ellaam odanjidum. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` | Mail anuppura account. Gmail-na `smtp.gmail.com`, `465`, App Password (normal password illa). |
| `ALERT_TO` | Pudhu enquiry mail yaaruku varanum |
| `ALERT_FROM` | Mail yaar peyar-la pogum |

**Venumna mattum**

| Peyar | Enna podanum |
| --- | --- |
| `DIGEST_HOUR` | Daily follow-up mail ethana maniku. Podalana kaalai 9. |
| `SITE_TIMEZONE` | Podalana `Asia/Kolkata`. |
| `IMAP_HOST`, `IMAP_PORT`, `IMAP_USER`, `IMAP_PASS` | Customer reply-a vera mailbox-la irundhu padikka. Podalana `SMTP_...` account-e use aagum. `IMAP_HOST=off` potta padikkaadhu. |
| `TWILIO_...`, `ALERT_SMS_TO` | SMS-ku. Paarunga: `docs/twilio.md`. India number-ku DLT registration thevai padalaam. |

`LINK_SECRET`-ku random ezhuthu edukka:

```
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### Step 3: Database ready pannunga

Table ellaam create aagum:

```
pnpm db:migrate
```

554 products-um ulla pogum:

```
pnpm products:import
```

> **Kavanam:** `products:import`-a **ore oru thadava** dhaan run pannanum. Marupadi run panna, admin-la neenga maathina products, categories ellaam azhinju pazhayadhu varum.

### Step 4: Build panni start pannunga

```
pnpm build
```

```
pnpm start
```

- [ ] `pm2` illa `systemd` moolama odavidunga. Appo dhaan server restart aanaalum site thaanaa odum.
- [ ] nginx munnaadi vechu HTTPS podunga (Let's Encrypt free). `http://` vandha `https://`-ku maathunga.
- [ ] nginx-la `client_max_body_size 20m;` podunga. Illana periya photo, CV upload aagaadhu.

### Step 5: Admin login create pannunga

```
pnpm admin:create --email you@company.com --name "Your Name" --role admin
```

- [ ] Sign in panni, Account page-la two-factor on pannunga.
- [ ] Staff-ku Admin → Logins-la thani login create pannunga.

### Step 6: Admin-la details podunga

- [ ] **Site settings:** phone, WhatsApp, email, address sariyaa-nu paarunga.
- [ ] Mela irukura **"Ippo pending"** list-a mudinga.
- [ ] Kadaisila **Publish changes** click pannunga. Adhu panna dhaan website-la maarum.

### Step 7: Velai seiyudha-nu paarunga

- [ ] Website form-la test enquiry anuppunga → Admin-la varanum, mail-um varanum.
- [ ] Unga sondha mail-ku test quote anuppunga → mail-la GSTIN, bank details, HSN sariyaa irukanum.
- [ ] Andha mail-la irukura link-a thirandhu accept pannunga → admin-la "Won" aaganum, ungaluku mail varanum.
- [ ] Vandha mail-ku vera account-la irundhu reply pannunga → 2 nimishathula admin-la andha enquiry-kulla varanum.
- [ ] Quote-oda Print / PDF paarunga.
- [ ] Sign-in page-la "Forgot password?" → mail varanum.
- [ ] Oru product maathi Publish pannunga → website-la maaranum.
- [ ] Phone-la website thirandhu paarunga: pages, form, call, WhatsApp.
- [ ] Dashboard → Email delivery-la "Failed" 0 irukanum.
- [ ] Test quote-a customer page-la accept panni, Admin → **Orders**-la "Dispatched" varaikkum maathi paarunga. Customer-kku mail varanum.
- [ ] Test order, test quote, test enquiry-a indha order-la delete pannunga (order irundhaa quote delete aagaadhu).

### Step 8: Backup (enquiry vara munnaadi pannunga)

Live-la dhinamum raathiri 2 manikku apram thaanaa backup edukkum: database, CV, customer anuppuna files, admin-la upload panna photos.

- [ ] Server-la PostgreSQL client tools irukanum (`pg_dump`, `pg_restore`). Database version-oda same illa adhukku mela irukanum. Paakka:

```
pg_dump --version
```

  Docker-la odunaa: ippo irukura `Dockerfile`-la `pg_dump` illa. Database version-ku yetha `postgresql-client` adhula serkanum, `BACKUP_DIR`-um container-ku veliya irukura volume-aa irukanum.

- [ ] `.env`-la `BACKUP_DIR` podunga, website folder-ku **veliya**, e.g. `/var/oprl/backups`.
- [ ] **Rendaavadhu edam kandippaa venum.** Illana server ponaa backup-um poidum. Cloudflare R2, Backblaze B2 illa Amazon S3-la oru **private** bucket create panni, `.env`-la `BACKUP_S3_ENDPOINT`, `BACKUP_S3_BUCKET`, `BACKUP_S3_KEY_ID`, `BACKUP_S3_SECRET` podunga. (Amazon-na endpoint-a empty-aa vidunga, `BACKUP_S3_REGION` podunga.)
- [ ] Server restart panni, Admin → **Backups** → **Back up now** click pannunga. "Saved"-nu varanum, "Second place"-la unga bucket peyar irukanum.
- [ ] Aduthha naal kaalaila "Automatic"-nu oru backup vandhuruka-nu paarunga.
- [ ] Oru thadava keezha irukura maadhiri restore panni paarunga (live database-la illa, oru test database-la).

Backup fail aanaa alert email varum, Dashboard-layum theriyum.

#### Backup-a thirumba kondu vara

**Idhu database-la ippo irukura ellaathaiyum backup-la irukuradhaala maathidum.** Mudhalla website server-a niruthunga.

1. Venum-na backup file-a edunga: `BACKUP_DIR/database/oprl-....dump` (illa Admin → Backups → Download, illa unga bucket-la irundhu).
2. Database-a thirumba kondu vaanga:

```
pg_restore --clean --if-exists --no-owner --single-transaction -d "$DATABASE_URL" oprl-2026-12-31-0200.dump
```

3. `files/uploads/`-la irukuradha `UPLOAD_DIR`-kum, `files/images/`-la irukuradha `client/public/images/`-kum copy pannunga.
4. `pnpm db:migrate`, `pnpm build` run panni, server start pannunga.

### Step 9: Google

- [ ] Google Search Console-la site-a add panni, `https://unga-site/sitemap.xml` submit pannunga.

---

## Part B: Pudhu code live podradhu (ovvoru thadavaiyum)

1. - [ ] Admin → **Backups** → **Back up now** click pannunga, "Saved"-nu varum varaikkum wait pannunga.
2. - [ ] Admin-la publish pannaadha changes irundha, mudhalla **Publish changes** click pannunga.
3. - [ ] Publish pannumbodhu server-la maarina catalogue files-a reset pannunga. Illana `git pull` nikkum. Publish pannadhu database-la safe-aa iruku; step 7 adha thirumba kondu varum.

```
git checkout -- client/src/data
```

4. - [ ] Pudhu code edunga:

```
git pull
```

5. - [ ] Packages:

```
pnpm install
```

6. - [ ] Database update:

```
pnpm db:migrate
```

7. - [ ] Build:

```
pnpm build
```

8. - [ ] Server restart pannunga (`pm2 restart ...` illa `systemctl restart ...`).
9. - [ ] Mela **"Ippo pending"** list-la irukuradha mudichu tick pannunga.
10. - [ ] Website, admin rendum thirandhu paarunga.

---

## Prachanai vandha

| Enna aachu | Enna paakanum |
| --- | --- |
| Backup "Failed" | Admin → Backups-la kaaranam irukum. "pg_dump was not found"-na PostgreSQL client install pannunga. "server version mismatch"-na pudhu version client venum. |
| Quotes / Products page error | `pnpm db:migrate` run panneengala? |
| Mail pogala | `.env`-la `SMTP_...` sariyaa? Dashboard → Email delivery paarunga. |
| Customer reply admin-la varala | Dashboard → Email delivery-la error iruka paarunga. Gmail-la Spam folder-layum paarunga: Inbox-a mattum dhaan padikkum. |
| Quote mail-la link illa, illa thappaana address | `SITE_URL` sariyaa? Maathina apram server restart. |
| Pazhaya quote link velai seiyala | `LINK_SECRET` maathiteengala? |
| Admin-la maathinadhu website-la varala | **Publish changes** click panneengala? |
| `.env` maathinaalum maarala | Server restart pannunga. `SITE_URL` maathina `pnpm build`-um pannunga. |
| Photo upload aagala | nginx `client_max_body_size` paarunga. |
| Admin password / two-factor maranthuten | `pnpm admin:create --email you@company.com --reset` (illa `--reset-2fa`) |
