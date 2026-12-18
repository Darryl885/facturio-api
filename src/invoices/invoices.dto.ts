import { OmitType, PartialType } from "@nestjs/mapped-types";
import { Transform, Type } from "class-transformer";
import { IsIn, IsInt, IsOptional, IsString, Length, Matches, Max, Min } from "class-validator";
import { IsCalendarDate } from "../common/is-calendar-date.js";
import { PaginationQuery } from "../common/pagination.query.js";
import { INVOICE_STATUSES, MAX_AMOUNT_CENTS, type InvoiceStatus } from "../db/schema.js";

const trim = ({ value }: { value: unknown }): unknown => (typeof value === "string" ? value.trim() : value);

export class CreateInvoiceDto {
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  clientId!: number;

  @Transform(trim)
  @IsString()
  @Length(1, 50)
  @Matches(/^[A-Za-z0-9][A-Za-z0-9._/-]*$/, { message: "number may only contain letters, digits, . _ / -" })
  number!: string;

  /** Montant en centimes, entier strict (pas de flottants pour l'argent). */
  @IsInt()
  @Min(1)
  @Max(MAX_AMOUNT_CENTS)
  amountCents!: number;

  @IsOptional()
  @Matches(/^[A-Z]{3}$/, { message: "currency must be a 3-letter uppercase ISO code" })
  currency?: string;

  @IsOptional()
  @IsIn(INVOICE_STATUSES)
  status?: InvoiceStatus;

  @IsCalendarDate()
  issuedOn!: string;
}

/** `clientId` est volontairement absent : une facture ne change pas de client. */
export class UpdateInvoiceDto extends PartialType(OmitType(CreateInvoiceDto, ["clientId"] as const)) {}

export class ListInvoicesQuery extends PaginationQuery {
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(2_147_483_647)
  clientId?: number;

  @IsOptional()
  @IsIn(INVOICE_STATUSES)
  status?: InvoiceStatus;

  @IsOptional()
  @IsCalendarDate()
  from?: string;

  @IsOptional()
  @IsCalendarDate()
  to?: string;
}
