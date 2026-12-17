import { describe, expect, it } from "vitest";
import { dateRange, indiaDate, indiaDateTimeISO, indiaTime } from "@/lib/operations";

describe("India reporting time", () => {
  it("uses the India calendar day across UTC boundaries", () => {
    expect(indiaDate(new Date("2026-12-17T20:00:00Z"))).toBe("2026-12-18");
    expect(indiaTime("2026-12-17T20:00:00Z")).toContain("1:30");
  });

  it("builds a full custom range with an exclusive next-day boundary", () => {
    const range = dateRange("custom", "2026-12-01", "2026-12-03");
    expect(range.fromISO).toBe("2026-11-30T18:30:00.000Z");
    expect(range.toISO).toBe("2026-12-03T18:30:00.000Z");
    expect(indiaDateTimeISO("2026-12-17", "09:00")).toBe("2026-12-17T03:30:00.000Z");
  });

  it("reverses accidental custom-date order", () => {
    const range = dateRange("custom", "2026-12-10", "2026-12-02");
    expect(range.from).toBe("2026-12-02");
    expect(range.to).toBe("2026-12-10");
  });
});
