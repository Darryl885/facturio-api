import { createParamDecorator, type ExecutionContext } from "@nestjs/common";
import type { Request } from "express";
import { ValidationFailedException } from "./validation.js";

const MAX_INT4 = 2_147_483_647;

/** Entier positif strict (pas de "1e3", "0x10", " 5 ", "007"), borné à int4 comme la colonne. */
export function parsePositiveInt(raw: unknown, field = "id"): number {
  if (typeof raw !== "string" || !/^[1-9][0-9]{0,9}$/.test(raw) || Number(raw) > MAX_INT4) {
    throw new ValidationFailedException([{ field, errors: [`${field} must be a positive integer`] }]);
  }
  return Number(raw);
}

/** `@Id() id: number` : lit le paramètre de route `:id`. */
export const Id = createParamDecorator((_data: unknown, ctx: ExecutionContext): number =>
  parsePositiveInt(ctx.switchToHttp().getRequest<Request>().params["id"]),
);
