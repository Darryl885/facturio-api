import { Body, Controller, Delete, Get, HttpCode, Patch, Post, Query } from "@nestjs/common";
import { Id } from "../common/id.decorator.js";
import { PaginationQuery } from "../common/pagination.query.js";
import { InvoicesService } from "../invoices/invoices.service.js";
import { CreateClientDto, ListClientsQuery, UpdateClientDto } from "./clients.dto.js";
import { ClientsService } from "./clients.service.js";

@Controller("clients")
export class ClientsController {
  constructor(
    private readonly clients: ClientsService,
    private readonly invoices: InvoicesService,
  ) {}

  @Post()
  create(@Body() dto: CreateClientDto) {
    return this.clients.create(dto);
  }

  @Get()
  list(@Query() q: ListClientsQuery) {
    return this.clients.list(q);
  }

  @Get(":id")
  get(@Id() id: number) {
    return this.clients.get(id);
  }

  @Patch(":id")
  update(@Id() id: number, @Body() dto: UpdateClientDto) {
    return this.clients.update(id, dto);
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(@Id() id: number): Promise<void> {
    await this.clients.remove(id);
  }

  /** Relation 1-N : les factures d'un client (404 si le client n'existe pas). */
  @Get(":id/invoices")
  async listInvoices(@Id() id: number, @Query() q: PaginationQuery) {
    await this.clients.get(id);
    return this.invoices.list({ clientId: id, limit: q.limit, offset: q.offset });
  }

  /** Agrégats du client, par devise. */
  @Get(":id/summary")
  async summary(@Id() id: number) {
    await this.clients.get(id);
    return { clientId: id, byCurrency: await this.invoices.summarize(id) };
  }
}
