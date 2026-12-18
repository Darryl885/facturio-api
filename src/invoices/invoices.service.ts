import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { and, count, desc, eq, gte, lte, sql } from "drizzle-orm";
import type { Page } from "../common/page.js";
import { ValidationFailedException } from "../common/validation.js";
import { DRIZZLE } from "../db/db.constants.js";
import type { Db } from "../db/db.module.js";
import { clients, invoices, type InvoiceRow, type InvoiceStatus } from "../db/schema.js";
import type { CreateInvoiceDto, UpdateInvoiceDto } from "./invoices.dto.js";

export interface InvoiceFilter {
  clientId?: number;
  status?: InvoiceStatus;
  from?: string;
  to?: string;
  limit: number;
  offset: number;
}

export interface CurrencySummary {
  currency: string;
  invoiceCount: number;
  draftCents: number;
  outstandingCents: number;
  paidCents: number;
  /** draft + sent + paid (les factures annulées sont exclues). */
  totalCents: number;
}

const sumWhere = (status: InvoiceStatus) =>
  sql<string>`coalesce(sum(${invoices.amountCents}) filter (where ${invoices.status} = ${status}), 0)::text`;

@Injectable()
export class InvoicesService {
  constructor(@Inject(DRIZZLE) private readonly db: Db) {}

  async create(dto: CreateInvoiceDto): Promise<InvoiceRow> {
    const [row] = await this.db
      .insert(invoices)
      .values({
        clientId: dto.clientId,
        number: dto.number,
        amountCents: dto.amountCents,
        currency: dto.currency ?? "EUR",
        status: dto.status ?? "draft",
        issuedOn: dto.issuedOn,
      })
      .returning();
    if (row === undefined) throw new Error("insert returned no row");
    return row;
  }

  async list(f: InvoiceFilter): Promise<Page<InvoiceRow>> {
    if (f.from !== undefined && f.to !== undefined && f.from > f.to) {
      throw new ValidationFailedException([{ field: "from", errors: ["from must be before or equal to to"] }]);
    }
    const where = and(
      f.clientId !== undefined ? eq(invoices.clientId, f.clientId) : undefined,
      f.status !== undefined ? eq(invoices.status, f.status) : undefined,
      f.from !== undefined ? gte(invoices.issuedOn, f.from) : undefined,
      f.to !== undefined ? lte(invoices.issuedOn, f.to) : undefined,
    );
    const [data, totals] = await Promise.all([
      this.db.select().from(invoices).where(where).orderBy(desc(invoices.issuedOn), desc(invoices.id)).limit(f.limit).offset(f.offset),
      this.db.select({ total: count() }).from(invoices).where(where),
    ]);
    return { data, meta: { total: totals[0]?.total ?? 0, limit: f.limit, offset: f.offset } };
  }

  /** Facture + son client (requête relationnelle Drizzle). */
  async get(id: number) {
    const row = await this.db.query.invoices.findFirst({
      where: eq(invoices.id, id),
      with: { client: { columns: { id: true, name: true, email: true } } },
    });
    if (row === undefined) throw new NotFoundException(`Invoice ${id} not found`);
    return row;
  }

  async update(id: number, dto: UpdateInvoiceDto): Promise<InvoiceRow> {
    const patch: Partial<Pick<InvoiceRow, "number" | "amountCents" | "currency" | "status" | "issuedOn">> = {};
    if (dto.number !== undefined) patch.number = dto.number;
    if (dto.amountCents !== undefined) patch.amountCents = dto.amountCents;
    if (dto.currency !== undefined) patch.currency = dto.currency;
    if (dto.status !== undefined) patch.status = dto.status;
    if (dto.issuedOn !== undefined) patch.issuedOn = dto.issuedOn;
    if (Object.keys(patch).length === 0) {
      throw new ValidationFailedException([{ field: "body", errors: ["at least one field is required"] }]);
    }
    const [row] = await this.db
      .update(invoices)
      .set({ ...patch, updatedAt: sql`now()` })
      .where(eq(invoices.id, id))
      .returning();
    if (row === undefined) throw new NotFoundException(`Invoice ${id} not found`);
    return row;
  }

  async remove(id: number): Promise<void> {
    const deleted = await this.db.delete(invoices).where(eq(invoices.id, id)).returning({ id: invoices.id });
    if (deleted.length === 0) throw new NotFoundException(`Invoice ${id} not found`);
  }

  /** Agrégats par devise (on n'additionne jamais des EUR et des USD). */
  async summarize(clientId?: number): Promise<CurrencySummary[]> {
    const rows = await this.db
      .select({
        currency: invoices.currency,
        invoiceCount: count(),
        draft: sumWhere("draft"),
        sent: sumWhere("sent"),
        paid: sumWhere("paid"),
      })
      .from(invoices)
      .where(clientId !== undefined ? eq(invoices.clientId, clientId) : undefined)
      .groupBy(invoices.currency)
      .orderBy(invoices.currency);
    return rows.map((r) => {
      const draftCents = Number(r.draft);
      const outstandingCents = Number(r.sent);
      const paidCents = Number(r.paid);
      return {
        currency: r.currency,
        invoiceCount: r.invoiceCount,
        draftCents,
        outstandingCents,
        paidCents,
        totalCents: draftCents + outstandingCents + paidCents,
      };
    });
  }

  async countClients(): Promise<number> {
    const [row] = await this.db.select({ total: count() }).from(clients);
    return row?.total ?? 0;
  }
}
