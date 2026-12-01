import { describe, expect, it } from "vitest";
import { addDays, clockTime, longDate, minutes, shortDate, todayISO } from "./dates";

describe("dates", () => {
  it("shows Thai dates in the Buddhist era and English dates in the Christian era", () => {
    expect(longDate("2027-03-15", "th")).toContain("2570");
    expect(longDate("2027-03-15", "en")).toContain("2027");
    expect(longDate("2027-03-15", "en")).toContain("Monday");
  });

  it("formats a short date", () => {
    expect(shortDate("2026-11-28", "en")).toBe("28 Nov 2026");
  });

  it("adds days across a month end", () => {
    expect(addDays("2027-03-30", 3)).toBe("2027-04-02");
    expect(addDays("2027-03-02", -3)).toBe("2027-02-27");
  });

  it("trims seconds and converts clock times to minutes", () => {
    expect(clockTime("09:30:00")).toBe("09:30");
    expect(minutes("14:30")).toBe(870);
  });

  it("gives today's date in the viewer's own time zone", () => {
    expect(todayISO(new Date(2027, 2, 16, 23, 30))).toBe("2027-03-16");
    expect(todayISO(new Date(2027, 2, 16, 0, 5))).toBe("2027-03-16");
  });
});
