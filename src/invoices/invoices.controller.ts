import { Body, Controller, Delete, Get, HttpCode, Patch, Post, Query } from "@nestjs/common";
import { Id } from "../common/id.decorator.js";
import { CreateInvoiceDto, ListInvoicesQuery, UpdateInvoiceDto } from "./invoices.dto.js";
import { InvoicesService } from "./invoices.service.js";

@Controller("invoices")
export class InvoicesController {
  constructor(private readonly invoices: InvoicesService) {}

  @Post()
  create(@Body() dto: CreateInvoiceDto) {
    return this.invoices.create(dto);
  }

  @Get()
  list(@Query() q: ListInvoicesQuery) {
    return this.invoices.list(q);
  }

  // Déclarée AVANT `:id` pour que "summary" ne soit pas pris pour un identifiant.
  @Get("summary")
  async summary() {
    const [clientCount, byCurrency] = await Promise.all([this.invoices.countClients(), this.invoices.summarize()]);
    return { clientCount, byCurrency };
  }

  @Get(":id")
  get(@Id() id: number) {
    return this.invoices.get(id);
  }

  @Patch(":id")
  update(@Id() id: number, @Body() dto: UpdateInvoiceDto) {
    return this.invoices.update(id, dto);
  }

  @Delete(":id")
  @HttpCode(204)
  async remove(@Id() id: number): Promise<void> {
    await this.invoices.remove(id);
  }
}

