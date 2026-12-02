import { describe, expect, it } from "vitest";
import { addDays, clockNow, clockTime, fetchedStamp, longDate, minutes, shortDate, todayISO } from "./dates";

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

  it("gives today's date in Bangkok whatever the viewer's time zone", () => {
    expect(todayISO(new Date("2027-03-16T16:59:00Z"))).toBe("2027-03-16");
    expect(todayISO(new Date("2027-03-16T17:01:00Z"))).toBe("2027-03-17");
    expect(todayISO(new Date("2027-03-15T17:05:00Z"))).toBe("2027-03-16");
  });

  it("gives the time of day in Bangkok", () => {
    expect(clockNow(new Date("2027-03-16T07:05:00Z"))).toBe("14:05");
    expect(clockNow(new Date("2027-03-16T17:00:00Z"))).toBe("00:00");
  });

  it("shows when a PDF was fetched in Bangkok time with the hour", () => {
    expect(fetchedStamp("2026-12-02T18:00:00Z", "en")).toBe("3 Dec, 01:00");
  });
});
