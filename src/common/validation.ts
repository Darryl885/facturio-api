import { BadRequestException, ValidationPipe, type ValidationError } from "@nestjs/common";

export interface FieldError {
  field: string;
  errors: string[];
}

export class ValidationFailedException extends BadRequestException {
  constructor(details: FieldError[]) {
    super({ statusCode: 400, code: "VALIDATION_ERROR", message: "Validation failed", details });
  }
}

export function flattenErrors(errors: ValidationError[], prefix = ""): FieldError[] {
  return errors.flatMap((e) => {
    const field = prefix === "" ? e.property : `${prefix}.${e.property}`;
    const own: FieldError[] = e.constraints ? [{ field, errors: Object.values(e.constraints) }] : [];
    return [...own, ...flattenErrors(e.children ?? [], field)];
  });
}

export function createValidationPipe(): ValidationPipe {
  return new ValidationPipe({
    whitelist: true,
    forbidNonWhitelisted: true,
    transform: true,
    exceptionFactory: (errors) => new ValidationFailedException(flattenErrors(errors)),
  });
}
