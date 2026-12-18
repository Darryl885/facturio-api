import { Module } from "@nestjs/common";
import { InvoicesModule } from "../invoices/invoices.module.js";
import { ClientsController } from "./clients.controller.js";
import { ClientsService } from "./clients.service.js";

@Module({ imports: [InvoicesModule], controllers: [ClientsController], providers: [ClientsService] })
export class ClientsModule {}
