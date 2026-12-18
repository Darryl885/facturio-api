import { describe, expect, it } from "vitest";
import { CreateClientDto } from "../../src/clients/clients.dto.js";
import { createValidationPipe, ValidationFailedException } from "../../src/common/validation.js";
import { CreateInvoiceDto, UpdateInvoiceDto } from "../../src/invoices/invoices.dto.js";

const pipe = createValidationPipe();
const body = (metatype: new () => object, value: unknown) => pipe.transform(value, { type: "body", metatype });
const valid = { clientId: 1, number: "INV-1", amountCents: 12_345, issuedOn: "2026-03-01" };

describe("validation des DTO (pipe de production)", () => {
  it("accepte une facture valide", async () => {
    await expect(body(CreateInvoiceDto, valid)).resolves.toMatchObject(valid);
  });
  it("normalise l'email du client (trim + minuscules)", async () => {
    const dto = (await body(CreateClientDto, { name: "  Ana  ", email: "  ANA@Example.TEST " })) as CreateClientDto;
    expect(dto).toMatchObject({ name: "Ana", email: "ana@example.test" });
  });
  it.each([0, -1, 12.5, "100", 1_000_000_000_001, null])("rejette amountCents=%j", async (amountCents) => {
    await expect(body(CreateInvoiceDto, { ...valid, amountCents })).rejects.toBeInstanceOf(ValidationFailedException);
  });
  it("rejette une propriété inconnue (forbidNonWhitelisted)", async () => {
    await expect(body(CreateInvoiceDto, { ...valid, isAdmin: true })).rejects.toBeInstanceOf(ValidationFailedException);
  });
  it("UpdateInvoiceDto n'autorise pas de changer clientId", async () => {
    await expect(body(UpdateInvoiceDto, { clientId: 2 })).rejects.toBeInstanceOf(ValidationFailedException);
  });
  it("UpdateInvoiceDto ne réinitialise pas la devise quand elle est absente", async () => {
    const dto = (await body(UpdateInvoiceDto, { status: "paid" })) as UpdateInvoiceDto;
    expect(dto.currency).toBeUndefined();
  });
});
