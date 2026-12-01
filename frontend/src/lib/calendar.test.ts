import { describe, expect, it } from "vitest";
import { exam } from "@/test/factories";
import { buildWeeks } from "./calendar";
import { groupExams } from "./exams";

const entries = (...dates: string[]) =>
  groupExams(dates.map((date, index) => exam({ course_id: `0100000${index}`, exam_date: date })));

describe("buildWeeks", () => {
  it("covers whole weeks from the first exam's week to the last exam's week", () => {
    const weeks = buildWeeks(entries("2027-03-15", "2027-03-23"));
    expect(weeks).toHaveLength(2);
    expect(weeks[0][0].iso).toBe("2027-03-15");
    expect(weeks[1][6].iso).toBe("2027-03-28");
  });

  it("starts the week on the Monday before a mid-week exam", () => {
    const weeks = buildWeeks(entries("2027-03-17"));
    expect(weeks[0][0].iso).toBe("2027-03-15");
    expect(weeks[0]).toHaveLength(7);
  });

  it("can start the week on Sunday", () => {
    const weeks = buildWeeks(entries("2027-03-17"), 0);
    expect(weeks[0][0].iso).toBe("2027-03-14");
  });

  it("keeps empty weeks between exams so the gaps show", () => {
    const weeks = buildWeeks(entries("2027-03-15", "2027-03-30"));
    expect(weeks).toHaveLength(3);
    expect(weeks[1].every((day) => day.entries.length === 0)).toBe(true);
  });

  it("crosses a month boundary without a special case", () => {
    const weeks = buildWeeks(entries("2027-03-30", "2027-04-02"));
    const days = weeks.flat().map((day) => day.iso);
    expect(days).toContain("2027-03-31");
    expect(days).toContain("2027-04-01");
  });

  it("puts each exam on its own day", () => {
    const weeks = buildWeeks(entries("2027-03-15", "2027-03-15"));
    expect(weeks[0][0].entries).toHaveLength(2);
    expect(weeks[0][1].entries).toHaveLength(0);
  });

  it("returns no weeks when there are no exams", () => {
    expect(buildWeeks([])).toEqual([]);
  });
});
