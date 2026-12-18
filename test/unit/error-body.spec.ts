import { BadRequestException, NotFoundException } from "@nestjs/common";
import { describe, expect, it } from "vitest";
import { toErrorBody } from "../../src/common/error-body.js";

const drizzleLike = (pg: object) =>
  Object.assign(new Error('Failed query: select * from "clients" where secret = $1\nparams: hunter2'), { cause: pg });

describe("toErrorBody", () => {
  it("laisse passer les HttpException (404)", () => {
    expect(toErrorBody(new NotFoundException("Client 9 not found"), "GET")).toEqual({
      statusCode: 404,
      code: "NOT_FOUND",
      message: "Client 9 not found",
    });
  });
  it("23505 -> 409 avec message métier, sans nom de contrainte", () => {
    const body = toErrorBody(drizzleLike({ code: "23505", constraint: "clients_email_key" }), "POST");
    expect(body).toMatchObject({ statusCode: 409, code: "CONFLICT", message: "A client with this email already exists" });
    expect(JSON.stringify(body)).not.toContain("clients_email_key");
  });
  it("23503 : 400 à l'écriture, 409 à la suppression", () => {
    const fk = drizzleLike({ code: "23503", constraint: "invoices_client_id_clients_id_fk" });
    expect(toErrorBody(fk, "POST")).toMatchObject({ statusCode: 400, code: "INVALID_REFERENCE" });
    expect(toErrorBody(fk, "DELETE")).toMatchObject({ statusCode: 409, code: "CONFLICT" });
  });
  it("23502 et 23514 -> 400", () => {
    expect(toErrorBody(drizzleLike({ code: "23502" }), "POST").statusCode).toBe(400);
    expect(toErrorBody(drizzleLike({ code: "23514" }), "POST").statusCode).toBe(400);
  });
  it("erreur inconnue -> 500 générique, aucune fuite SQL ni paramètre", () => {
    const body = toErrorBody(drizzleLike({ code: "42P01", message: 'relation "clients" does not exist' }), "GET");
    expect(body).toEqual({ statusCode: 500, code: "INTERNAL_ERROR", message: "Internal server error" });
    expect(JSON.stringify(body)).not.toMatch(/select|hunter2|clients|relation/i);
  });
  it("valeur lancée non-Error -> 500 générique", () => {
    expect(toErrorBody("boom: password=abc", "GET")).toMatchObject({ statusCode: 500, message: "Internal server error" });
  });
  it("JSON invalide (body-parser) -> 400 MALFORMED_JSON", () => {
    expect(toErrorBody(Object.assign(new Error("Unexpected token"), { type: "entity.parse.failed" }), "POST")).toMatchObject({
      statusCode: 400,
      code: "MALFORMED_JSON",
    });
  });
  it("JSON invalide enveloppé par Nest (cause) -> message stable, pas le texte du parseur", () => {
    const parserError = Object.assign(new SyntaxError("Expected property name at position 1"), { type: "entity.parse.failed" });
    const body = toErrorBody(new BadRequestException(parserError.message, { cause: parserError }), "POST");
    expect(body).toEqual({ statusCode: 400, code: "MALFORMED_JSON", message: "Request body is not valid JSON" });
  });
  it("corps trop gros -> 413", () => {
    const e = Object.assign(new Error("request entity too large"), { type: "entity.too.large" });
    expect(toErrorBody(e, "POST")).toMatchObject({ statusCode: 413, code: "PAYLOAD_TOO_LARGE" });
  });
});
