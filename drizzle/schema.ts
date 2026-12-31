import { bigint, boolean, date, index, integer, jsonb, numeric, pgEnum, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";
import type { HomeContent, StoredHome } from "../shared/homeContent";
import type { QuoteDetails } from "../shared/quote";
import type { CustomerOptions, HideablePart } from "../shared/customerOptions";
import type { OrderStatus } from "../shared/order";

export const userRoleEnum = pgEnum("user_role", ["admin", "staff"]);
export const enquiryKindEnum = pgEnum("enquiry_kind", ["quote", "contact", "job"]);
export const enquirySourceEnum = pgEnum("enquiry_source", ["website", "indiamart"]);
export const enquiryStatusEnum = pgEnum("enquiry_status", ["new", "contacted", "closed", "spam"]);
export const activityActionEnum = pgEnum("activity_action", ["created", "updated", "deleted", "status_changed", "published", "rollback", "login", "password_reset", "backup"]);
export const activityEntityEnum = pgEnum("activity_entity", ["product", "enquiry", "user", "category", "publish", "content", "system", "quote", "order"]);
export const quoteStatusEnum = pgEnum("quote_status", ["draft", "sent", "accepted", "lost"]);

const createdAt = () => timestamp("createdAt", { withTimezone: true }).defaultNow().notNull();
const updatedAt = () =>
  timestamp("updatedAt", { withTimezone: true }).defaultNow().$onUpdate(() => new Date()).notNull();

export const users = pgTable("users", {
  id: serial("id").primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
  // admin: manage accounts; staff: handle enquiries and products
  role: userRoleEnum("role").default("staff").notNull(),
  active: boolean("active").default(true).notNull(),
  // Two-factor (TOTP): secret is set at setup, enabled once a code verifies.
  totpSecret: varchar("totpSecret", { length: 64 }),
  totpEnabled: boolean("totpEnabled").default(false).notNull(),
  // Mobile number (international form, verified by a texted code) and whether
  // sign-in may use a texted code as the second step.
  phone: varchar("phone", { length: 20 }),
  smsTwoFactor: boolean("smsTwoFactor").default(false).notNull(),
  // Daily email of this login's overdue follow-ups (admins also get unassigned ones).
  digestEmails: boolean("digestEmails").default(true).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
  lastSignedIn: timestamp("lastSignedIn", { withTimezone: true }),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const sessions = pgTable(
  "sessions",
  {
    id: serial("id").primaryKey(),
    tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
    userId: integer("userId").notNull(),
    createdAt: createdAt(),
    expiresAt: timestamp("expiresAt", { withTimezone: true }).notNull(),
    lastSeenAt: timestamp("lastSeenAt", { withTimezone: true }).defaultNow().notNull(),
    userAgent: varchar("userAgent", { length: 255 }),
    ip: varchar("ip", { length: 64 }),
  },
  table => [index("sessions_user_idx").on(table.userId)],
);

/**
 * Short-lived ticket created after the password check passes for an account
 * with two-factor on. The second step (auth.login2fa) trades it for a session.
 */
export const loginTickets = pgTable(
  "login_tickets",
  {
    id: serial("id").primaryKey(),
    tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
    userId: integer("userId").notNull(),
    attempts: integer("attempts").default(0).notNull(),
    // Texted sign-in code, hashed together with the ticket itself.
    smsCodeHash: varchar("smsCodeHash", { length: 64 }),
    smsSentAt: timestamp("smsSentAt", { withTimezone: true }),
    smsSends: integer("smsSends").default(0).notNull(),
    expiresAt: timestamp("expiresAt", { withTimezone: true }).notNull(),
    createdAt: createdAt(),
  },
  table => [index("login_tickets_user_idx").on(table.userId)],
);

/** A code texted to a new mobile number, to prove it belongs to the login. */
export const phoneChecks = pgTable("phone_checks", {
  id: serial("id").primaryKey(),
  userId: integer("userId").notNull().unique(),
  phone: varchar("phone", { length: 20 }).notNull(),
  codeHash: varchar("codeHash", { length: 64 }).notNull(),
  attempts: integer("attempts").default(0).notNull(),
  expiresAt: timestamp("expiresAt", { withTimezone: true }).notNull(),
  createdAt: createdAt(),
});

export const passwordResets = pgTable(
  "password_resets",
  {
    id: serial("id").primaryKey(),
    userId: integer("userId").notNull(),
    tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
    expiresAt: timestamp("expiresAt", { withTimezone: true }).notNull(),
    usedAt: timestamp("usedAt", { withTimezone: true }),
    createdAt: createdAt(),
  },
  table => [index("password_resets_userId_idx").on(table.userId)],
);

export const enquiries = pgTable(
  "enquiries",
  {
    id: serial("id").primaryKey(),
    kind: enquiryKindEnum("kind").notNull(),
    // "website" for forms on this site, "indiamart" for leads imported in Phase 2
    source: enquirySourceEnum("source").default("website").notNull(),
    externalId: varchar("externalId", { length: 64 }).unique(),
    name: varchar("name", { length: 160 }).notNull(),
    email: varchar("email", { length: 320 }),
    // The visitor typed the code emailed to them: true. Asked but not done yet: false.
    // Never asked (job applications, imported leads, before this existed): null.
    emailVerified: boolean("emailVerified"),
    phone: varchar("phone", { length: 40 }),
    company: varchar("company", { length: 200 }),
    product: varchar("product", { length: 300 }),
    position: varchar("position", { length: 200 }),
    message: text("message"),
    fileKey: varchar("fileKey", { length: 200 }),
    fileName: varchar("fileName", { length: 255 }),
    fileType: varchar("fileType", { length: 120 }),
    fileSize: integer("fileSize"),
    status: enquiryStatusEnum("status").default("new").notNull(),
    notes: text("notes"),
    assignedTo: integer("assignedTo"),
    followUpDate: timestamp("followUpDate", { withTimezone: true }),
    // When a staff member first opened it; null shows the enquiry as unread.
    seenAt: timestamp("seenAt", { withTimezone: true }),
    // The customer called their request off on its page; cleared when staff reopen it.
    cancelledAt: timestamp("cancelledAt", { withTimezone: true }),
    cancelReason: varchar("cancelReason", { length: 600 }),
    pageUrl: varchar("pageUrl", { length: 500 }),
    ip: varchar("ip", { length: 64 }),
    userAgent: varchar("userAgent", { length: 255 }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [
    index("enquiries_created_idx").on(table.createdAt),
    index("enquiries_status_idx").on(table.status),
    index("enquiries_kind_idx").on(table.kind),
    index("enquiries_assignedTo_idx").on(table.assignedTo),
    index("enquiries_followUpDate_idx").on(table.followUpDate),
  ],
);

export type Enquiry = typeof enquiries.$inferSelect;
export type InsertEnquiry = typeof enquiries.$inferInsert;

export const categories = pgTable("categories", {
  id: serial("id").primaryKey(),
  name: varchar("name", { length: 200 }).notNull().unique(),
  page: varchar("page", { length: 255 }),
  description: text("description"),
  position: integer("position").default(0).notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export type Category = typeof categories.$inferSelect;

export const products = pgTable(
  "products",
  {
    id: serial("id").primaryKey(),
    categoryId: integer("categoryId").notNull(),
    position: integer("position").default(0).notNull(),
    name: varchar("name", { length: 300 }).notNull(),
    // Public URL segment (/products/<slug>). Stable: renames do not change it.
    slug: varchar("slug", { length: 300 }).notNull().unique(),
    url: varchar("url", { length: 500 }),
    price: varchar("price", { length: 40 }),
    unit: varchar("unit", { length: 40 }),
    specs: jsonb("specs").$type<[string, string][]>().notNull(),
    description: jsonb("description").$type<string[]>().notNull(),
    extraTables: jsonb("extraTables").$type<string[][][]>().notNull(),
    additional: jsonb("additional").$type<string[]>().notNull(),
    images: jsonb("images").$type<string[]>().notNull(),
    youtube: jsonb("youtube").$type<string[]>().notNull(),
    brochure: varchar("brochure", { length: 500 }),
    mainImage: varchar("mainImage", { length: 255 }),
    // Optional SEO overrides for the product's public page; empty = auto-generated.
    seoTitle: varchar("seoTitle", { length: 300 }),
    seoDescription: varchar("seoDescription", { length: 500 }),
    // in_stock | out_of_stock | made_to_order | discontinued; null shows no badge.
    availability: varchar("availability", { length: 20 }),
    // GST tariff code, filled in on quotations. Internal: not part of the published catalogue.
    hsn: varchar("hsn", { length: 8 }),
    hidden: boolean("hidden").default(false).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [index("products_category_idx").on(table.categoryId, table.position)],
);

export type Product = typeof products.$inferSelect;

/** Every price or unit change, so old quotes can be explained and bulk mistakes spotted. */
export const productPriceHistory = pgTable(
  "product_price_history",
  {
    id: serial("id").primaryKey(),
    productId: integer("productId").notNull(),
    oldPrice: varchar("oldPrice", { length: 40 }),
    newPrice: varchar("newPrice", { length: 40 }),
    oldUnit: varchar("oldUnit", { length: 40 }),
    newUnit: varchar("newUnit", { length: 40 }),
    // edit | bulk | import
    source: varchar("source", { length: 20 }).notNull(),
    userId: integer("userId"),
    createdAt: createdAt(),
  },
  table => [index("price_history_product_idx").on(table.productId, table.createdAt)],
);

export type QuoteItem = {
  productId?: number;
  name: string;
  qty: number;
  unit: string;
  unitPrice: number;
  discountPct: number;
  hsn?: string;
};

/** Price quotations sent to customers, usually from an enquiry. */
export const quotes = pgTable(
  "quotes",
  {
    id: serial("id").primaryKey(),
    enquiryId: integer("enquiryId"),
    customerName: varchar("customerName", { length: 160 }).notNull(),
    customerEmail: varchar("customerEmail", { length: 320 }),
    customerPhone: varchar("customerPhone", { length: 40 }),
    customerCompany: varchar("customerCompany", { length: 200 }),
    customerGstin: varchar("customerGstin", { length: 15 }),
    items: jsonb("items").$type<QuoteItem[]>().notNull(),
    gstPct: numeric("gstPct", { precision: 5, scale: 2 }).default("18").notNull(),
    notes: text("notes"),
    validUntil: timestamp("validUntil", { withTimezone: true }),
    status: quoteStatusEnum("status").default("draft").notNull(),
    sentAt: timestamp("sentAt", { withTimezone: true }),
    // The quote this one was copied from; once sent, it replaces that one.
    copiedFromId: integer("copiedFromId"),
    // Last time the customer was reminded (or the quote was emailed again).
    lastReminderAt: timestamp("lastReminderAt", { withTimezone: true }),
    // Set when the customer accepts it on its own page; null when staff marked it won.
    acceptedAt: timestamp("acceptedAt", { withTimezone: true }),
    acceptedBy: varchar("acceptedBy", { length: 160 }),
    acceptedPo: varchar("acceptedPo", { length: 80 }),
    acceptedNote: varchar("acceptedNote", { length: 1000 }),
    createdBy: integer("createdBy"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [index("quotes_enquiry_idx").on(table.enquiryId), index("quotes_created_idx").on(table.createdAt)],
);

/** One per accepted quote: what happens after the customer says yes. Customer and items stay on the quote. */
export const orders = pgTable(
  "orders",
  {
    id: serial("id").primaryKey(),
    quoteId: integer("quoteId").notNull().unique().references(() => quotes.id),
    status: varchar("status", { length: 20 }).$type<OrderStatus>().default("confirmed").notNull(),
    total: numeric("total", { precision: 14, scale: 2 }).notNull(),
    poNumber: varchar("poNumber", { length: 80 }),
    address: varchar("address", { length: 1000 }),
    expectedOn: date("expectedOn"),
    courier: varchar("courier", { length: 120 }),
    trackingNo: varchar("trackingNo", { length: 120 }),
    trackingUrl: varchar("trackingUrl", { length: 500 }),
    // For the team only.
    notes: text("notes"),
    packedAt: timestamp("packedAt", { withTimezone: true }),
    dispatchedAt: timestamp("dispatchedAt", { withTimezone: true }),
    deliveredAt: timestamp("deliveredAt", { withTimezone: true }),
    cancelledAt: timestamp("cancelledAt", { withTimezone: true }),
    // Null when the customer accepted it online.
    createdBy: integer("createdBy"),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [index("orders_status_idx").on(table.status)],
);
export type Order = typeof orders.$inferSelect;

export const orderPayments = pgTable(
  "order_payments",
  {
    id: serial("id").primaryKey(),
    orderId: integer("orderId").notNull().references(() => orders.id, { onDelete: "cascade" }),
    amount: numeric("amount", { precision: 14, scale: 2 }).notNull(),
    receivedOn: date("receivedOn").notNull(),
    method: varchar("method", { length: 40 }).notNull(),
    reference: varchar("reference", { length: 120 }),
    createdBy: integer("createdBy").notNull(),
    createdAt: createdAt(),
  },
  table => [index("order_payments_order_idx").on(table.orderId)],
);

/** Ready-made answers for the "Reply by email" box on an enquiry. */
export const replyTemplates = pgTable("reply_templates", {
  id: serial("id").primaryKey(),
  title: varchar("title", { length: 120 }).notNull(),
  body: text("body").notNull(),
  createdAt: createdAt(),
  updatedAt: updatedAt(),
});

export type Quote = typeof quotes.$inferSelect;
export type InsertProduct = typeof products.$inferInsert;

/** One row per "Publish changes" run (and per rollback). snapshot holds the
 *  four catalogue files as they were left on disk, so any past publish can
 *  be restored. Null on rows pruned for age. */
export const publishes = pgTable(
  "publishes",
  {
    id: serial("id").primaryKey(),
    userId: integer("userId").notNull(),
    // running | success | failed | rollback
    status: varchar("status", { length: 20 }).notNull(),
    productCount: integer("productCount"),
    error: text("error"),
    snapshot: jsonb("snapshot").$type<{
      products: CatalogueSnapshotEntry[];
      cardImages: Record<string, string>;
      photos: [number, string, string][];
      redirects: Record<string, string>;
      settings?: SiteSettingsJson;
      jobs?: JobJson[];
      reviews?: string[][];
      heroSlides?: HeroSlideJson[];
      homeFeatured?: string[];
      homeImages?: Record<string, HomeImageSlotJson>;
      homeContent?: HomeContentJson;
    }>(),
    createdAt: createdAt(),
    finishedAt: timestamp("finishedAt", { withTimezone: true }),
  },
  table => [index("publishes_createdAt_idx").on(table.createdAt)],
);

export type Publish = typeof publishes.$inferSelect;

/** Published shapes of the site-content files (client/src/data/*.json). */
export type SiteSettingsJson = {
  phone: string;
  phoneIntl: string;
  whatsapp: string;
  email: string;
  address: string[];
  /** Internal: who receives enquiry alerts. Kept in the database only, never published. */
  alertTo?: string;
  /** Banner across the top of the site; absent or empty = none. */
  announcement?: string;
  /** Parts of the site switched off in Customer options; absent = none. */
  hide?: HideablePart[];
};
export type JobJson = {
  title: string;
  location: string;
  points: string[];
  /** Present only when set, so older published copies still compare equal. */
  requirements?: string[];
  onHold?: boolean;
};
/** Changed home page texts and pictures (shared/homeContent.ts lists the fields). */
export type HomeContentJson = HomeContent;
export type HeroSlideJson = {
  image: string | null;
  tone: string;
  position?: string;
  title: string;
  em: string;
  subtitle: string;
};
export type HomeImageSlotJson = Record<string, unknown> & { src?: string; targetPath?: string };

/** Site-wide contact details shown in the footer and on the Contact page.
 *  One row (id = 1); empty fields fall back to the published settings.json. */
export const siteSettings = pgTable("site_settings", {
  id: serial("id").primaryKey(),
  phone: varchar("phone", { length: 60 }),
  phoneIntl: varchar("phoneIntl", { length: 60 }),
  whatsapp: varchar("whatsapp", { length: 60 }),
  email: varchar("email", { length: 320 }),
  address: jsonb("address").$type<string[]>(),
  alertTo: varchar("alertTo", { length: 500 }),
  // Short banner shown across the top of the public site; empty = no banner.
  announcement: varchar("announcement", { length: 300 }),
  // What was changed on the home page, desktop and mobile apart; null = the page as designed.
  homeContent: jsonb("homeContent").$type<StoredHome>(),
  // GSTIN, bank account and usual terms for quotations. Never part of the published settings.
  quoteDetails: jsonb("quoteDetails").$type<QuoteDetails>(),
  // Admin → Site content → Customer options; null = everything on.
  customerOptions: jsonb("customerOptions").$type<Partial<CustomerOptions>>(),
  updatedAt: updatedAt(),
});

/** Job openings on the Careers page. Only active rows are published. */
export const jobs = pgTable(
  "jobs",
  {
    id: serial("id").primaryKey(),
    title: varchar("title", { length: 200 }).notNull(),
    location: varchar("location", { length: 300 }),
    points: jsonb("points").$type<string[]>().notNull(),
    // What an applicant must have; null on rows from before this existed.
    requirements: jsonb("requirements").$type<string[]>(),
    // Still listed on the Careers page, but not taking applications for now.
    onHold: boolean("onHold").default(false).notNull(),
    active: boolean("active").default(true).notNull(),
    position: integer("position").default(0).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [index("jobs_position_idx").on(table.position)],
);

/** Customer reviews. Exported to reviews.json as tuples for visible rows. */
export const reviews = pgTable(
  "reviews",
  {
    id: serial("id").primaryKey(),
    name: varchar("name", { length: 160 }).notNull(),
    place: varchar("place", { length: 200 }),
    reviewDate: varchar("reviewDate", { length: 40 }),
    rating: integer("rating").default(5).notNull(),
    product: varchar("product", { length: 300 }),
    comment: text("comment"),
    reply: text("reply"),
    visible: boolean("visible").default(true).notNull(),
    position: integer("position").default(0).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [index("reviews_position_idx").on(table.position)],
);

/** Home-page hero carousel slides. Only active rows are published. */
export const heroSlides = pgTable(
  "hero_slides",
  {
    id: serial("id").primaryKey(),
    image: varchar("image", { length: 255 }),
    tone: varchar("tone", { length: 10 }).default("dark").notNull(),
    position: varchar("position", { length: 60 }),
    title: varchar("title", { length: 300 }).notNull(),
    em: varchar("em", { length: 300 }).default("").notNull(),
    subtitle: varchar("subtitle", { length: 500 }).default("").notNull(),
    active: boolean("active").default(true).notNull(),
    sortOrder: integer("sortOrder").default(0).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [index("hero_slides_order_idx").on(table.sortOrder)],
);

/** Ordered product picks for the home "Featured products" shelf. */
export const homeFeatured = pgTable(
  "home_featured",
  {
    id: serial("id").primaryKey(),
    productId: integer("productId").notNull(),
    position: integer("position").default(0).notNull(),
  },
  table => [index("home_featured_position_idx").on(table.position)],
);

/** Image overrides for the fixed home-page image slots (why-oprl, facility, quality). */
export const homeImageSlots = pgTable("home_image_slots", {
  key: varchar("key", { length: 60 }).primaryKey(),
  image: varchar("image", { length: 255 }),
  updatedAt: updatedAt(),
});

/** Curated rows for the Photos page (photos.json): product + one of its images. */
export const galleryPhotos = pgTable(
  "gallery_photos",
  {
    id: serial("id").primaryKey(),
    productId: integer("productId").notNull(),
    image: varchar("image", { length: 255 }).notNull(),
    priceText: varchar("priceText", { length: 120 }),
    visible: boolean("visible").default(true).notNull(),
    position: integer("position").default(0).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [index("gallery_photos_position_idx").on(table.position)],
);

/** Every email the server attempts: enquiry alerts, password resets, staff
 *  replies. Powers the dashboard's "email is broken" warning and the reply
 *  history shown on an enquiry. `ok=false` rows carry the SMTP error. */
export const emailLog = pgTable(
  "email_log",
  {
    id: serial("id").primaryKey(),
    // enquiry_alert | password_reset | enquiry_reply
    kind: varchar("kind", { length: 30 }).notNull(),
    enquiryId: integer("enquiryId"),
    toAddress: varchar("toAddress", { length: 320 }).notNull(),
    subject: varchar("subject", { length: 300 }).notNull(),
    // Only enquiry replies keep the body; alerts/resets are not stored.
    body: text("body"),
    userId: integer("userId"),
    ok: boolean("ok").notNull(),
    error: text("error"),
    // The Message-ID it went out with: a customer's reply names it.
    messageId: varchar("messageId", { length: 500 }),
    createdAt: createdAt(),
  },
  table => [index("email_log_created_idx").on(table.createdAt), index("email_log_enquiry_idx").on(table.enquiryId), index("email_log_message_idx").on(table.messageId)],
);

export type EmailLog = typeof emailLog.$inferSelect;

export type InboundFile = { key: string; name: string; size: number };

/** Emails from customers answering one of ours, copied from the mailbox (server/inbox). */
export const inboundEmails = pgTable(
  "inbound_emails",
  {
    id: serial("id").primaryKey(),
    enquiryId: integer("enquiryId").notNull(),
    messageId: varchar("messageId", { length: 500 }).notNull().unique(),
    fromAddress: varchar("fromAddress", { length: 320 }).notNull(),
    fromName: varchar("fromName", { length: 200 }),
    subject: varchar("subject", { length: 300 }).notNull(),
    body: text("body").notNull(),
    files: jsonb("files").$type<InboundFile[]>().default([]).notNull(),
    // Out-of-office answers and "could not be delivered" notices.
    automatic: boolean("automatic").default(false).notNull(),
    receivedAt: timestamp("receivedAt", { withTimezone: true }).notNull(),
    seenAt: timestamp("seenAt", { withTimezone: true }),
    createdAt: createdAt(),
  },
  table => [index("inbound_emails_enquiry_idx").on(table.enquiryId)],
);

/** How far the mailbox has been read (one row, id 1). */
export const mailSync = pgTable("mail_sync", {
  id: integer("id").primaryKey(),
  mailbox: varchar("mailbox", { length: 400 }).notNull(),
  uidValidity: varchar("uidValidity", { length: 40 }),
  lastUid: bigint("lastUid", { mode: "number" }).default(0).notNull(),
  lastOkAt: timestamp("lastOkAt", { withTimezone: true }),
  error: text("error"),
});

/** Audit trail: who changed what, when, and what changed. Changes are stored as a
 * simple jsonb diff (key → old/new) or a compact object specific to the action. */
export const activityLog = pgTable(
  "activity_log",
  {
    id: serial("id").primaryKey(),
    action: activityActionEnum("action").notNull(),
    entityType: activityEntityEnum("entityType").notNull(),
    entityId: integer("entityId").notNull(),
    userId: integer("userId").notNull(),
    changes: jsonb("changes"),
    createdAt: createdAt(),
  },
  table => [
    index("activity_log_entity_idx").on(table.entityType, table.entityId),
    index("activity_log_user_idx").on(table.userId),
    index("activity_log_created_idx").on(table.createdAt),
  ],
);

export type ActivityLog = typeof activityLog.$inferSelect;

/** The shape stored inside publishes.snapshot — the published file contents. */
export type CatalogueSnapshotEntry = {
  id?: number;
  slug?: string;
  category: string;
  categoryPage: string;
  categoryDescription: string;
  name: string;
  url: string;
  price: string;
  unit: string;
  specs: [string, string][];
  description: string[];
  extraTables: string[][][];
  additional: string[];
  images: string[];
  youtube: string[];
  brochure: string;
  mainImage: string;
  seoTitle?: string;
  seoDescription?: string;
};

/**
 * What visitors do on the website, for Admin → Analytics. `visitor` is a
 * keyed hash that changes every day; no address or cookie is kept.
 */
export const siteEvents = pgTable(
  "site_events",
  {
    id: serial("id").primaryKey(),
    // view | missing | search | quote | brochure | whatsapp | call | request
    type: varchar("type", { length: 12 }).notNull(),
    visitor: varchar("visitor", { length: 22 }).notNull(),
    // Without query; for a request, one row per product asked for.
    path: varchar("path", { length: 300 }).notNull(),
    // Only on the first page of a visit.
    source: varchar("source", { length: 60 }),
    device: varchar("device", { length: 10 }).notNull(),
    place: varchar("place", { length: 60 }),
    term: varchar("term", { length: 100 }),
    results: integer("results"),
    createdAt: createdAt(),
  },
  table => [index("site_events_created_idx").on(table.createdAt)],
);

/** One row per backup, by itself at night (userId null) or started by an admin. */
export const backups = pgTable("backups", {
  id: serial("id").primaryKey(),
  userId: integer("userId"),
  startedAt: timestamp("startedAt", { withTimezone: true }).defaultNow().notNull(),
  finishedAt: timestamp("finishedAt", { withTimezone: true }),
  // null while it runs
  ok: boolean("ok"),
  file: varchar("file", { length: 80 }),
  bytes: bigint("bytes", { mode: "number" }),
  // Uploaded files that are in it.
  files: integer("files"),
  // The copy away from this server; null when none is set up.
  awayOk: boolean("awayOk"),
  error: text("error"),
});
