import { HttpException } from "@nestjs/common";
import { findPgError } from "./pg-error.js";

export interface ErrorBody {
  statusCode: number;
  code: string;
  message: string;
  details?: unknown;
}

const CODE_BY_STATUS: Record<number, string> = {
  400: "BAD_REQUEST",
  401: "UNAUTHORIZED",
  403: "FORBIDDEN",
  404: "NOT_FOUND",
  405: "METHOD_NOT_ALLOWED",
  409: "CONFLICT",
  413: "PAYLOAD_TOO_LARGE",
  415: "UNSUPPORTED_MEDIA_TYPE",
  429: "TOO_MANY_REQUESTS",
  503: "SERVICE_UNAVAILABLE",
};

const UNIQUE_MESSAGES: Record<string, string> = {
  clients_email_key: "A client with this email already exists",
  invoices_number_key: "An invoice with this number already exists",
};

// Classe 22 : données invalides (texte, plage numérique, date, NUL, longueur).
const INVALID_DATA_CODES = new Set(["22P02", "22003", "22007", "22008", "22021", "22001"]);

export const INTERNAL_ERROR_BODY: ErrorBody = {
  statusCode: 500,
  code: "INTERNAL_ERROR",
  message: "Internal server error",
};

function fromPg(code: string, constraint: string | undefined, method: string): ErrorBody | undefined {
  switch (code) {
    case "23505":
      return {
        statusCode: 409,
        code: "CONFLICT",
        message: (constraint !== undefined ? UNIQUE_MESSAGES[constraint] : undefined) ?? "Resource already exists",
      };
    case "23503":
      return method === "DELETE"
        ? { statusCode: 409, code: "CONFLICT", message: "Resource is still referenced by other records" }
        : { statusCode: 400, code: "INVALID_REFERENCE", message: "Referenced resource does not exist" };
    case "23502":
      return { statusCode: 400, code: "VALIDATION_ERROR", message: "A required value is missing" };
    case "23514":
      return { statusCode: 400, code: "VALIDATION_ERROR", message: "A value violates a data constraint" };
    default:
      return INVALID_DATA_CODES.has(code)
        ? { statusCode: 400, code: "VALIDATION_ERROR", message: "Invalid value" }
        : undefined;
  }
}

function fromHttp(e: HttpException): ErrorBody {
  const status = e.getStatus();
  const response = e.getResponse();
  const defaultCode = CODE_BY_STATUS[status] ?? (status >= 500 ? "INTERNAL_ERROR" : "BAD_REQUEST");
  if (typeof response === "string") return { statusCode: status, code: defaultCode, message: response };

  const r = response as { message?: unknown; code?: unknown; details?: unknown };
  const code = typeof r.code === "string" ? r.code : defaultCode;
  if (Array.isArray(r.message)) {
    return { statusCode: status, code: status === 400 ? "VALIDATION_ERROR" : code, message: "Validation failed", details: r.message };
  }
  return {
    statusCode: status,
    code,
    message: typeof r.message === "string" ? r.message : e.message,
    ...(r.details !== undefined ? { details: r.details } : {}),
  };
}

function fromBodyParser(candidate: unknown): ErrorBody | undefined {
  const type = typeof candidate === "object" && candidate !== null ? (candidate as { type?: unknown }).type : undefined;
  if (type === "entity.parse.failed") return { statusCode: 400, code: "MALFORMED_JSON", message: "Request body is not valid JSON" };
  if (type === "entity.too.large") return { statusCode: 413, code: "PAYLOAD_TOO_LARGE", message: "Request body is too large" };
  return undefined;
}

/** Fonction pure (testable sans HTTP) : toute exception -> corps d'erreur sûr. */
export function toErrorBody(exception: unknown, method: string): ErrorBody {
  // Erreurs du body parser : Nest les enveloppe dans une HttpException (l'original est dans `cause`).
  // On les remplace par un message stable plutôt que de relayer le texte interne du parseur.
  const parserBody = fromBodyParser(exception instanceof HttpException ? exception.cause : exception);
  if (parserBody !== undefined) return parserBody;

  if (exception instanceof HttpException) return fromHttp(exception);

  const pgError = findPgError(exception);
  if (pgError !== undefined) {
    const mapped = fromPg(pgError.code, pgError.constraint, method);
    if (mapped !== undefined) return mapped;
  }

  // Tout le reste : message générique. Le détail (SQL, paramètres, stack) n'est jamais exposé.
  return INTERNAL_ERROR_BODY;
}
