import { boolean, index, integer, jsonb, pgEnum, pgTable, serial, text, timestamp, varchar } from "drizzle-orm/pg-core";

export const userRoleEnum = pgEnum("user_role", ["admin", "staff"]);
export const enquiryKindEnum = pgEnum("enquiry_kind", ["quote", "contact", "job"]);
export const enquirySourceEnum = pgEnum("enquiry_source", ["website", "indiamart"]);
export const enquiryStatusEnum = pgEnum("enquiry_status", ["new", "contacted", "closed", "spam"]);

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
    hidden: boolean("hidden").default(false).notNull(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  table => [index("products_category_idx").on(table.categoryId, table.position)],
);

export type Product = typeof products.$inferSelect;
export type InsertProduct = typeof products.$inferInsert;
