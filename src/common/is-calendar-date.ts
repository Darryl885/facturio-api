import { registerDecorator, type ValidationOptions } from "class-validator";

/** Accepte uniquement une vraie date du calendrier au format YYYY-MM-DD (2026-02-31 est refusée). */
export function isCalendarDate(value: unknown): value is string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split("-").map(Number);
  if (y === undefined || m === undefined || d === undefined || y < 1900) return false;
  const date = new Date(Date.UTC(y, m - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d;
}

export function IsCalendarDate(options?: ValidationOptions): PropertyDecorator {
  return (target, propertyKey) => {
    registerDecorator({
      name: "isCalendarDate",
      target: target.constructor,
      propertyName: String(propertyKey),
      ...(options ? { options } : {}),
      validator: {
        validate: (value: unknown) => isCalendarDate(value),
        defaultMessage: () => `${String(propertyKey)} must be a valid calendar date (YYYY-MM-DD)`,
      },
    });
  };
}
