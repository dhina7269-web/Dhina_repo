import {
  boolean,
  index,
  int,
  json,
  mysqlEnum,
  mysqlTable,
  text,
  timestamp,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Staff who can sign in to the admin panel.
 * Passwords are stored only as a salted scrypt hash (see server/auth/password.ts).
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  passwordHash: varchar("passwordHash", { length: 255 }).notNull(),
  /** admin: everything, including managing staff. staff: enquiries and products. */
  role: mysqlEnum("role", ["admin", "staff"]).default("staff").notNull(),
  active: boolean("active").default(true).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn"),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

/**
 * Signed-in sessions. The browser holds a random token; only its SHA-256 hash
 * is stored, so a database leak does not expose usable sessions.
 */
export const sessions = mysqlTable(
  "sessions",
  {
    id: int("id").autoincrement().primaryKey(),
    tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
    userId: int("userId").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
    lastSeenAt: timestamp("lastSeenAt").defaultNow().notNull(),
    userAgent: varchar("userAgent", { length: 255 }),
    ip: varchar("ip", { length: 64 }),
  },
  t => [index("sessions_user_idx").on(t.userId)]
);

export type Session = typeof sessions.$inferSelect;

/**
 * Every message from the website's forms: quote requests, contact messages
 * and job applications. Phase 2 adds IndiaMART leads with source "indiamart".
 */
export const enquiries = mysqlTable(
  "enquiries",
  {
    id: int("id").autoincrement().primaryKey(),
    kind: mysqlEnum("kind", ["quote", "contact", "job"]).notNull(),
    source: mysqlEnum("source", ["website", "indiamart"]).default("website").notNull(),
    /** Lead id from the source system, used to avoid importing a lead twice. */
    externalId: varchar("externalId", { length: 64 }).unique(),
    name: varchar("name", { length: 160 }).notNull(),
    email: varchar("email", { length: 320 }),
    phone: varchar("phone", { length: 40 }),
    company: varchar("company", { length: 200 }),
    /** Product the visitor asked about, when the form was opened from a product. */
    product: varchar("product", { length: 300 }),
    /** Job title applied for, for job applications. */
    position: varchar("position", { length: 200 }),
    message: text("message"),
    /** Stored CV for job applications: file name on disk, original name, type, size. */
    fileKey: varchar("fileKey", { length: 200 }),
    fileName: varchar("fileName", { length: 255 }),
    fileType: varchar("fileType", { length: 120 }),
    fileSize: int("fileSize"),
    status: mysqlEnum("status", ["new", "contacted", "closed", "spam"]).default("new").notNull(),
    notes: text("notes"),
    pageUrl: varchar("pageUrl", { length: 500 }),
    ip: varchar("ip", { length: 64 }),
    userAgent: varchar("userAgent", { length: 255 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  t => [
    index("enquiries_created_idx").on(t.createdAt),
    index("enquiries_status_idx").on(t.status),
    index("enquiries_kind_idx").on(t.kind),
  ]
);

export type Enquiry = typeof enquiries.$inferSelect;
export type InsertEnquiry = typeof enquiries.$inferInsert;

/** Product categories, in catalogue order. */
export const categories = mysqlTable("categories", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 200 }).notNull().unique(),
  /** Old IndiaMART page name, kept so existing links keep resolving. */
  page: varchar("page", { length: 255 }),
  description: text("description"),
  position: int("position").default(0).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export type Category = typeof categories.$inferSelect;

/**
 * Products. Fields mirror client/src/data/products.json one to one so the
 * catalogue can be exported back to exactly the same data.
 */
export const products = mysqlTable(
  "products",
  {
    id: int("id").autoincrement().primaryKey(),
    categoryId: int("categoryId").notNull(),
    position: int("position").default(0).notNull(),
    name: varchar("name", { length: 300 }).notNull(),
    /** Original IndiaMART product URL. */
    url: varchar("url", { length: 500 }),
    /** Kept as text exactly as shown, e.g. "4,850". */
    price: varchar("price", { length: 40 }),
    unit: varchar("unit", { length: 40 }),
    specs: json("specs").$type<[string, string][]>().notNull(),
    description: json("description").$type<string[]>().notNull(),
    extraTables: json("extraTables").$type<string[][][]>().notNull(),
    additional: json("additional").$type<string[]>().notNull(),
    images: json("images").$type<string[]>().notNull(),
    youtube: json("youtube").$type<string[]>().notNull(),
    brochure: varchar("brochure", { length: 500 }),
    mainImage: varchar("mainImage", { length: 255 }),
    /** Hidden products stay in the database but are left out of the site. */
    hidden: boolean("hidden").default(false).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  t => [index("products_category_idx").on(t.categoryId, t.position)]
);

export type Product = typeof products.$inferSelect;
export type InsertProduct = typeof products.$inferInsert;
