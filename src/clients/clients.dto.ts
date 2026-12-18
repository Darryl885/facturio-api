import { PartialType } from "@nestjs/mapped-types";
import { Transform } from "class-transformer";
import { IsEmail, IsOptional, IsString, Length, Matches, MaxLength } from "class-validator";
import { PaginationQuery } from "../common/pagination.query.js";

const NO_CONTROL_CHARS = /^[^\u0000-\u001F\u007F]*$/;
const trim = ({ value }: { value: unknown }): unknown => (typeof value === "string" ? value.trim() : value);
const trimLower = ({ value }: { value: unknown }): unknown => (typeof value === "string" ? value.trim().toLowerCase() : value);

export class CreateClientDto {
  @Transform(trim)
  @IsString()
  @Length(1, 200)
  @Matches(NO_CONTROL_CHARS, { message: "name must not contain control characters" })
  name!: string;

  @Transform(trimLower)
  @IsEmail()
  @MaxLength(254)
  email!: string;
}

export class UpdateClientDto extends PartialType(CreateClientDto) {}

export class ListClientsQuery extends PaginationQuery {
  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(100)
  q?: string;
}
