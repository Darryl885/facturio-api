import { describe, expect, it } from "vitest";
import { parsePositiveInt } from "../../src/common/id.decorator.js";
import { ValidationFailedException } from "../../src/common/validation.js";

describe("parsePositiveInt", () => {
  it("accepte un entier positif strict", () => {
    expect(parsePositiveInt("1")).toBe(1);
    expect(parsePositiveInt("2147483647")).toBe(2_147_483_647);
  });
  it.each(["0", "-1", "abc", "1e3", "0x10", " 5 ", "007", "1.5", "", "1 OR 1=1", "1; DROP TABLE clients"])(
    "rejette %j",
    (raw) => {
      expect(() => parsePositiveInt(raw)).toThrow(ValidationFailedException);
    },
  );
  it("rejette au-delà de int4 (colonne integer)", () => {
    expect(() => parsePositiveInt("2147483648")).toThrow(ValidationFailedException);
    expect(() => parsePositiveInt("99999999999")).toThrow(ValidationFailedException);
  });
  it("rejette un non-string (tableau de query)", () => {
    expect(() => parsePositiveInt(["1", "2"])).toThrow(ValidationFailedException);
    expect(() => parsePositiveInt(undefined)).toThrow(ValidationFailedException);
  });
});
