import { describe, expect, it } from "vitest";
import { addMinutes, daysInMonth, monthGrid, parseTime, sameDayInMonth, shiftMonth } from "./pickers";

describe("monthGrid", () => {
  it("always has six Sunday-first weeks", () => {
    const grid = monthGrid("2027-03-17");
    expect(grid).toHaveLength(42);
    expect(grid[0].iso).toBe("2027-02-28");
    expect(grid[2].iso).toBe("2027-03-02");
  });

  it("marks only the days of the shown month", () => {
    const grid = monthGrid("2027-03-17");
    expect(grid.filter((cell) => cell.inMonth)).toHaveLength(31);
    expect(grid.find((cell) => cell.iso === "2027-03-01")?.inMonth).toBe(true);
    expect(grid[0].inMonth).toBe(false);
  });

  it("starts on the first when the month begins on a Sunday", () => {
    expect(monthGrid("2027-08-10")[0].iso).toBe("2027-08-01");
  });

  it("handles a leap February", () => {
    expect(monthGrid("2028-02-10").filter((cell) => cell.inMonth)).toHaveLength(29);
  });
});

describe("months", () => {
  it("shifts across a year boundary", () => {
    expect(shiftMonth("2027-12-15", 1)).toBe("2028-01-01");
    expect(shiftMonth("2027-01-15", -1)).toBe("2026-12-01");
  });

  it("knows how many days a month has", () => {
    expect(daysInMonth("2027-02-10")).toBe(28);
    expect(daysInMonth("2028-02-10")).toBe(29);
    expect(daysInMonth("2027-03-10")).toBe(31);
  });

  it("keeps the day of the month, or the last day when the next month is shorter", () => {
    expect(sameDayInMonth("2027-03-17", 1)).toBe("2027-04-17");
    expect(sameDayInMonth("2027-03-31", 1)).toBe("2027-04-30");
    expect(sameDayInMonth("2027-03-31", -1)).toBe("2027-02-28");
  });
});

describe("parseTime", () => {
  it.each([
    ["09:00", "09:00"],
    ["9:30", "09:30"],
    ["9", "09:00"],
    ["14", "14:00"],
    ["930", "09:30"],
    ["0930", "09:30"],
    ["1430", "14:30"],
    ["9.30", "09:30"],
    ["9:5", "09:05"],
    ["  16:30  ", "16:30"],
    ["00:00", "00:00"],
    ["23:59", "23:59"],
  ])("reads %j as %j", (input, expected) => {
    expect(parseTime(input)).toBe(expected);
  });

  it.each(["", "abc", "24:00", "9:60", "99", "12345", "9:30:00", "-1", "9 30"])("refuses %j", (input) => {
    expect(parseTime(input)).toBeNull();
  });
});

describe("addMinutes", () => {
  it("adds across the hour", () => {
    expect(addMinutes("09:00", 120)).toBe("11:00");
    expect(addMinutes("14:30", 120)).toBe("16:30");
    expect(addMinutes("9:45", 30)).toBe("10:15");
  });

  it("gives nothing when the result leaves the day or the input is not a time", () => {
    expect(addMinutes("23:00", 120)).toBeNull();
    expect(addMinutes("nope", 10)).toBeNull();
  });
});
