import { relations, sql } from "drizzle-orm";
import { bigint, check, date, index, integer, pgTable, text, timestamp, unique } from "drizzle-orm/pg-core";

export const INVOICE_STATUSES = ["draft", "sent", "paid", "void"] as const;
export type InvoiceStatus = (typeof INVOICE_STATUSES)[number];

/** Montant max : 10^12 centimes, bien en dessous de 2^53 (précision exacte en JSON). */
export const MAX_AMOUNT_CENTS = 1_000_000_000_000;

export const clients = pgTable(
  "clients",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    name: text("name").notNull(),
    email: text("email").notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("clients_email_key").on(t.email),
    check("clients_name_len", sql`char_length(btrim(${t.name})) between 1 and 200`),
    check("clients_email_len", sql`char_length(${t.email}) between 3 and 254`),
    check("clients_email_lower", sql`${t.email} = lower(${t.email})`),
  ],
);

export const invoices = pgTable(
  "invoices",
  {
    id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
    clientId: integer("client_id")
      .notNull()
      .references(() => clients.id, { onDelete: "restrict" }),
    number: text("number").notNull(),
    amountCents: bigint("amount_cents", { mode: "number" }).notNull(),
    currency: text("currency").notNull().default("EUR"),
    status: text("status").$type<InvoiceStatus>().notNull().default("draft"),
    issuedOn: date("issued_on", { mode: "string" }).notNull(),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    unique("invoices_number_key").on(t.number),
    check("invoices_amount_range", sql`${t.amountCents} > 0 and ${t.amountCents} <= ${sql.raw(String(MAX_AMOUNT_CENTS))}`),
    check("invoices_currency_fmt", sql`${t.currency} ~ '^[A-Z]{3}$'`),
    check("invoices_status_enum", sql`${t.status} in ('draft', 'sent', 'paid', 'void')`),
    index("invoices_client_id_idx").on(t.clientId),
    index("invoices_status_issued_idx").on(t.status, t.issuedOn),
  ],
);

export const clientsRelations = relations(clients, ({ many }) => ({ invoices: many(invoices) }));
export const invoicesRelations = relations(invoices, ({ one }) => ({
  client: one(clients, { fields: [invoices.clientId], references: [clients.id] }),
}));

export type ClientRow = typeof clients.$inferSelect;
export type InvoiceRow = typeof invoices.$inferSelect;
