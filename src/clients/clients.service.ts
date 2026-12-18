import { Inject, Injectable, NotFoundException } from "@nestjs/common";
import { count, eq, ilike, or, sql } from "drizzle-orm";
import { escapeLike } from "../common/escape-like.js";
import type { Page } from "../common/page.js";
import { ValidationFailedException } from "../common/validation.js";
import { DRIZZLE } from "../db/db.constants.js";
import type { Db } from "../db/db.module.js";
import { clients, type ClientRow } from "../db/schema.js";
import type { CreateClientDto, ListClientsQuery, UpdateClientDto } from "./clients.dto.js";

@Injectable()
export class ClientsService {
  constructor(@Inject(DRIZZLE) private readonly db: Db) {}

  async create(dto: CreateClientDto): Promise<ClientRow> {
    const [row] = await this.db.insert(clients).values({ name: dto.name, email: dto.email }).returning();
    if (row === undefined) throw new Error("insert returned no row");
    return row;
  }

  async list(q: ListClientsQuery): Promise<Page<ClientRow>> {
    const pattern = q.q !== undefined && q.q !== "" ? `%${escapeLike(q.q)}%` : undefined;
    const where = pattern !== undefined ? or(ilike(clients.name, pattern), ilike(clients.email, pattern)) : undefined;
    const [data, totals] = await Promise.all([
      this.db.select().from(clients).where(where).orderBy(clients.id).limit(q.limit).offset(q.offset),
      this.db.select({ total: count() }).from(clients).where(where),
    ]);
    return { data, meta: { total: totals[0]?.total ?? 0, limit: q.limit, offset: q.offset } };
  }

  async get(id: number): Promise<ClientRow> {
    const [row] = await this.db.select().from(clients).where(eq(clients.id, id));
    if (row === undefined) throw new NotFoundException(`Client ${id} not found`);
    return row;
  }

  async update(id: number, dto: UpdateClientDto): Promise<ClientRow> {
    const patch: { name?: string; email?: string } = {};
    if (dto.name !== undefined) patch.name = dto.name;
    if (dto.email !== undefined) patch.email = dto.email;
    if (Object.keys(patch).length === 0) {
      throw new ValidationFailedException([{ field: "body", errors: ["at least one field is required"] }]);
    }
    const [row] = await this.db
      .update(clients)
      .set({ ...patch, updatedAt: sql`now()` })
      .where(eq(clients.id, id))
      .returning();
    if (row === undefined) throw new NotFoundException(`Client ${id} not found`);
    return row;
  }

  async remove(id: number): Promise<void> {
    const deleted = await this.db.delete(clients).where(eq(clients.id, id)).returning({ id: clients.id });
    if (deleted.length === 0) throw new NotFoundException(`Client ${id} not found`);
  }
}
