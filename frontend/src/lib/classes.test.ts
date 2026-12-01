import { describe, expect, it } from "vitest";
import { classItem } from "@/test/factories";
import { groupByDay, normalizeTime, parseClasses, weekdayIndex } from "./classes";

describe("normalizeTime", () => {
  it("pads a single-digit hour", () => {
    expect(normalizeTime("9:00")).toBe("09:00");
    expect(normalizeTime("14:30")).toBe("14:30");
    expect(normalizeTime(" 9:30 ")).toBe("09:30");
  });
});

describe("parseClasses", () => {
  it("reads a class from MyKU", () => {
    const [entry] = parseClasses([classItem()]);
    expect(entry.code).toBe("01419211-67");
    expect(entry.day).toBe(0);
    expect(entry.start).toBe("09:00");
    expect(entry.end).toBe("12:00");
    expect(entry.room).toBe("LH4-506");
  });

  it("understands every day code, with stray spaces and any case", () => {
    const days = ["MON ", "tue", "Wed", "THU", "FRI", "SAT", "SUN"].map(
      (day) => parseClasses([classItem({ day })])[0].day,
    );
    expect(days).toEqual([0, 1, 2, 3, 4, 5, 6]);
  });

  it("keeps a class with an unknown day instead of dropping it", () => {
    expect(parseClasses([classItem({ day: "???" })])[0].day).toBeNull();
  });

  it("turns an empty room or teacher into nothing", () => {
    const [entry] = parseClasses([classItem({ room: " ", teacher: null })]);
    expect(entry.room).toBeNull();
    expect(entry.teacher).toBeNull();
  });

  it("sorts by start time", () => {
    const entries = parseClasses([
      classItem({ course_id: "01000002", time_from: "13:00" }),
      classItem({ course_id: "01000001", time_from: "9:00" }),
    ]);
    expect(entries.map((entry) => entry.courseId)).toEqual(["01000001", "01000002"]);
  });

  it("keeps a lecture and a lab of the same course apart", () => {
    const entries = parseClasses([classItem(), classItem({ section_code: "11", section_type: "Laboratory", day: "TUE" })]);
    expect(entries).toHaveLength(2);
  });
});

describe("groupByDay", () => {
  it("always lists Monday to Friday, even without classes", () => {
    expect(groupByDay([]).map((day) => day.day)).toEqual([0, 1, 2, 3, 4]);
  });

  it("adds Saturday and Sunday only when they have classes", () => {
    const entries = parseClasses([classItem({ day: "SAT" })]);
    expect(groupByDay(entries).map((day) => day.day)).toEqual([0, 1, 2, 3, 4, 5]);
  });

  it("puts classes on their own day", () => {
    const entries = parseClasses([classItem({ day: "TUE" }), classItem({ course_id: "01000002", day: "TUE" })]);
    const tuesday = groupByDay(entries)[1];
    expect(tuesday.entries).toHaveLength(2);
    expect(groupByDay(entries)[0].entries).toHaveLength(0);
  });

  it("lists classes with an unknown day last", () => {
    const entries = parseClasses([classItem({ day: "???" })]);
    const days = groupByDay(entries);
    expect(days[days.length - 1].day).toBeNull();
  });
});

describe("weekdayIndex", () => {
  it("counts Monday as 0 and Sunday as 6", () => {
    expect(weekdayIndex("2027-03-15")).toBe(0);
    expect(weekdayIndex("2027-03-21")).toBe(6);
  });
});
