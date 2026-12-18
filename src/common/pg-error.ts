export interface PgErrorInfo {
  code: string;
  constraint?: string;
}

/** Drizzle enveloppe l'erreur pg dans `cause` : on remonte la chaîne pour la retrouver. */
export function findPgError(error: unknown): PgErrorInfo | undefined {
  let current: unknown = error;
  for (let depth = 0; depth < 5; depth++) {
    if (typeof current !== "object" || current === null) return undefined;
    const { code, constraint, cause } = current as { code?: unknown; constraint?: unknown; cause?: unknown };
    if (typeof code === "string" && /^[0-9A-Z]{5}$/.test(code)) {
      return typeof constraint === "string" ? { code, constraint } : { code };
    }
    current = cause;
  }
  return undefined;
}
