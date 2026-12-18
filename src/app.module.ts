import { Module } from "@nestjs/common";
import { ClientsModule } from "./clients/clients.module.js";
import { DbModule } from "./db/db.module.js";
import { HealthController } from "./health/health.controller.js";
import { InvoicesModule } from "./invoices/invoices.module.js";

@Module({ imports: [DbModule, ClientsModule, InvoicesModule], controllers: [HealthController] })
export class AppModule {}
