import { and, eq, sql } from "drizzle-orm";
import { quotes } from "../../drizzle/schema";
import { FOLLOW_UP_DAYS } from "@shared/quote";

/**
 * A newer version of this quote (made with "Copy as new version") has gone to
 * the same customer, so this one no longer counts. For queries on quotes alone.
 */
export const replaced = sql<boolean>`exists (
  select 1 from "quotes" n
  where n."copiedFromId" = "quotes"."id" and n."sentAt" is not null
    and n."customerEmail" is not distinct from "quotes"."customerEmail"
)`;

export const needsFollowUp = and(
  eq(quotes.status, "sent"),
  sql`coalesce(${quotes.lastReminderAt}, ${quotes.sentAt}) < now() - make_interval(days => ${FOLLOW_UP_DAYS})`,
  sql`not ${replaced}`
);
