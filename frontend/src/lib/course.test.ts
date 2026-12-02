import type { TFunction } from "i18next";
import { describe, expect, it } from "vitest";
import { courseCode, courseName, sectionLabel, tintFor, TINTS } from "./course";

const t = ((key: string) => key) as unknown as TFunction;

describe("tintFor", () => {
  it("gives a course the same tint every time", () => {
    expect(tintFor("01419211")).toBe(tintFor("01419211"));
  });

  it("only ever uses the cool tints", () => {
    for (const id of ["01419211", "01204321", "01355208", "01123111", "01005101"]) {
      expect(TINTS).toContain(tintFor(id));
    }
  });
});

describe("courseCode", () => {
  it("joins the suffix with a dash and leaves it off when missing", () => {
    expect(courseCode("01419211", "67")).toBe("01419211-67");
    expect(courseCode("01419211", null)).toBe("01419211");
  });
});

describe("courseName", () => {
  const names = { nameEn: "Calculus I", nameTh: "แคลคูลัส 1" };

  it("prefers the name in the current language", () => {
    expect(courseName(names, "en", "x")).toBe("Calculus I");
    expect(courseName(names, "th", "x")).toBe("แคลคูลัส 1");
  });

  it("falls back to the other language and then to the code", () => {
    expect(courseName({ nameEn: null, nameTh: "แคลคูลัส 1" }, "en", "x")).toBe("แคลคูลัส 1");
    expect(courseName({ nameEn: null, nameTh: null }, "en", "01419211")).toBe("01419211");
  });
});

describe("sectionLabel", () => {
  it("calls anything starting with lab a laboratory and the rest a lecture", () => {
    expect(sectionLabel("Lab", t)).toBe("exams.laboratory");
    expect(sectionLabel("lab section", t)).toBe("exams.laboratory");
    expect(sectionLabel("Lecture", t)).toBe("exams.lecture");
    expect(sectionLabel("", t)).toBe("exams.lecture");
  });
});
