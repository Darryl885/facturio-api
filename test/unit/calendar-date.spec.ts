import { describe, expect, it } from "vitest";
import { isCalendarDate } from "../../src/common/is-calendar-date.js";

describe("isCalendarDate", () => {
  it("accepte de vraies dates, dont le 29 février d'une année bissextile", () => {
    expect(isCalendarDate("2026-03-01")).toBe(true);
    expect(isCalendarDate("2028-02-29")).toBe(true);
  });
  it("rejette les dates impossibles", () => {
    expect(isCalendarDate("2026-02-31")).toBe(false);
    expect(isCalendarDate("2026-02-29")).toBe(false);
    expect(isCalendarDate("2026-13-01")).toBe(false);
    expect(isCalendarDate("2026-00-10")).toBe(false);
  });
  it("rejette les formats non stricts et les non-strings", () => {
    expect(isCalendarDate("2026-1-5")).toBe(false);
    expect(isCalendarDate("2026-03-01T10:00:00Z")).toBe(false);
    expect(isCalendarDate("01/03/2026")).toBe(false);
    expect(isCalendarDate(20260301)).toBe(false);
    expect(isCalendarDate(null)).toBe(false);
  });
});
