import { describe, expect, it } from "vitest";
import { findOverlaps, groupExams } from "./exams";
import { classItem, exam, missing } from "@/test/factories";
import {
  matchChoice,
  newId,
  ownToEntry,
  switchExamType,
  splitCourses,
  stillMissing,
  validateDraft,
  withSections,
  type CourseChoice,
  type OwnExam,
  type OwnExamDraft,
} from "./own";

const draft = (overrides: Partial<OwnExamDraft> = {}): OwnExamDraft => ({
  examType: "final",
  title: "Make-up quiz",
  code: "",
  date: "2027-03-20",
  start: "09:00",
  end: "10:30",
  room: "",
  note: "",
  ...overrides,
});

const own = (overrides: Partial<OwnExam> = {}): OwnExam => ({ id: "a1", term: "2569/2", ...draft(), ...overrides });

describe("validateDraft", () => {
  it("accepts a complete exam", () => {
    expect(validateDraft(draft())).toEqual({});
  });

  it("needs a title, a date and both times", () => {
    expect(validateDraft(draft({ title: "  ", date: "", start: "", end: "" }))).toEqual({
      title: "required",
      date: "required",
      start: "required",
      end: "required",
    });
  });

  it("refuses a date that does not exist", () => {
    expect(validateDraft(draft({ date: "2027-02-30" })).date).toBe("invalid");
    expect(validateDraft(draft({ date: "20-03-2027" })).date).toBe("invalid");
  });

  it("refuses a time that does not exist", () => {
    expect(validateDraft(draft({ start: "25:00" })).start).toBe("invalid");
    expect(validateDraft(draft({ end: "10:75" })).end).toBe("invalid");
  });

  it("needs the end after the start", () => {
    expect(validateDraft(draft({ start: "10:00", end: "10:00" })).end).toBe("order");
    expect(validateDraft(draft({ start: "11:00", end: "10:00" })).end).toBe("order");
  });

  it("does not complain about the order when the start is missing", () => {
    expect(validateDraft(draft({ start: "", end: "10:00" })).end).toBeUndefined();
  });
});

describe("newId", () => {
  it("makes ids that differ", () => {
    expect(newId()).not.toBe(newId());
  });
});

describe("ownToEntry", () => {
  it("looks like an exam entry marked as the student's own", () => {
    const entry = ownToEntry(own({ code: "01419211", room: " LH 1 ", note: "Bring ID" }));
    expect(entry.kind).toBe("own");
    expect(entry.ownId).toBe("a1");
    expect(entry.code).toBe("01419211");
    expect(entry.rooms).toEqual(["LH 1"]);
    expect(entry.note).toBe("Bring ID");
    expect(entry.start).toBe("09:00");
  });

  it("has no room when none was given", () => {
    expect(ownToEntry(own()).rooms).toEqual([]);
  });

  it("clashes with an official exam at the same time", () => {
    const official = groupExams([exam({ exam_date: "2027-03-20", start_time: "09:30:00", end_time: "11:00:00" })]);
    const { pairs } = findOverlaps([...official, ownToEntry(own())]);
    expect(pairs).toHaveLength(1);
  });

  it("does not clash with itself when two of the student's own exams share a title", () => {
    const entries = [ownToEntry(own()), ownToEntry(own({ id: "b2", start: "11:00", end: "12:00" }))];
    expect(findOverlaps(entries).pairs).toHaveLength(0);
  });

  it("clashes with another of the student's own exams that overlaps", () => {
    const entries = [ownToEntry(own()), ownToEntry(own({ id: "b2", start: "10:00", end: "11:00" }))];
    expect(findOverlaps(entries).pairs).toHaveLength(1);
  });
});

const stats: CourseChoice = { courseId: "01101371", suffix: "67", code: "01101371-67", title: "Statistics", examType: "midterm" };
const statsOld: CourseChoice = { ...stats, suffix: "63", code: "01101371-63" };
const thai: CourseChoice = { courseId: "01005101", suffix: "67", code: "01005101-67", title: "Thai", examType: "midterm" };
const thaiFinal: CourseChoice = { ...thai, examType: "final" };

describe("matchChoice", () => {
  it("finds the one choice with the same course and type", () => {
    expect(matchChoice([stats, thai], "01101371", "midterm")).toBe(stats);
    expect(matchChoice([stats, thai], " 01101371-67 ", "midterm")).toBe(stats);
  });

  it("gives nothing when the type differs or the text is not a course code", () => {
    expect(matchChoice([stats], "01101371", "final")).toBeUndefined();
    expect(matchChoice([stats], "Statistics", "midterm")).toBeUndefined();
    expect(matchChoice([stats], "0110137", "midterm")).toBeUndefined();
  });

  it("needs the suffix to settle between curriculum years", () => {
    expect(matchChoice([stats, statsOld], "01101371", "midterm")).toBeUndefined();
    expect(matchChoice([stats, statsOld], "01101371-63", "midterm")).toBe(statsOld);
  });
});

describe("switchExamType", () => {
  const blank = { title: "", code: "" };

  it("moves a picked course to the first choice of the other type", () => {
    expect(switchExamType([stats, thaiFinal], { title: stats.title, code: stats.code }, stats, "final")).toEqual({
      courseKey: "01005101-67",
      title: "Thai",
      code: "01005101-67",
    });
  });

  it("clears a picked course when the other type has no choice", () => {
    expect(switchExamType([stats], { title: stats.title, code: stats.code }, stats, "final")).toEqual({ courseKey: "", title: "", code: "" });
  });

  it("keeps what was typed by hand", () => {
    expect(switchExamType([thaiFinal], { title: "Quiz", code: "123" }, undefined, "final")).toEqual({ courseKey: "", title: "Quiz", code: "123" });
  });

  it("offers the first choice when nothing was typed or picked", () => {
    expect(switchExamType([thaiFinal], blank, undefined, "final").courseKey).toBe("01005101-67");
  });
});

describe("withSections", () => {
  const calculus = own({ courseId: "01419211", suffix: "67" });

  it("takes every section of the linked course once, in number order", () => {
    const classes = [
      classItem({ section_code: "11", section_type: "Laboratory" }),
      classItem({ section_code: "1", day: "MON" }),
      classItem({ section_code: "1", day: "WED" }),
    ];
    expect(withSections(calculus, classes).sections).toEqual(["1", "11"]);
  });

  it("ignores the same course under another curriculum suffix and other courses", () => {
    const classes = [classItem({ course_suffix: "60", section_code: "2" }), classItem({ course_id: "01999111", section_code: "3" }), classItem({ section_code: "5" })];
    expect(withSections(calculus, classes).sections).toEqual(["5"]);
  });

  it("skips section codes that are not plain numbers", () => {
    expect(withSections(calculus, [classItem({ section_code: "A1" }), classItem({ section_code: " 7 " })]).sections).toEqual(["7"]);
  });

  it("leaves an exam typed by hand as it is", () => {
    expect(withSections(own(), [classItem()])).toEqual(own());
  });
});

describe("stillMissing", () => {
  const item = missing({ course_id: "01401114", course_suffix: null });
  const added = (part?: "lect" | "lab") => own({ id: `x-${part ?? "one"}`, courseId: "01401114", suffix: null, ...(part ? { part } : {}) });

  it("keeps a course with nothing added", () => {
    expect(stillMissing([], item, "2569/2")).toEqual(item);
  });

  it("drops a course once its one exam is added", () => {
    expect(stillMissing([added()], item, "2569/2")).toBeNull();
  });

  it("keeps a course whose lecture exam is added and says the lab exam is still missing", () => {
    expect(stillMissing([added("lect")], item, "2569/2")).toEqual({ ...item, part: "lab" });
    expect(stillMissing([added("lab")], item, "2569/2")).toEqual({ ...item, part: "lect" });
  });

  it("drops a course once both its lecture and lab exams are added", () => {
    expect(stillMissing([added("lect"), added("lab")], item, "2569/2")).toBeNull();
  });

  it("ignores exams of another term or type", () => {
    expect(stillMissing([added()], item, "2569/1")).toEqual(item);
    expect(stillMissing([{ ...added(), examType: "midterm" }], item, "2569/2")).toEqual(item);
  });
});

describe("splitCourses", () => {
  it("lists only courses where the student has both a lecture and a lab section", () => {
    const classes = [
      classItem({ course_id: "01401114", course_suffix: null, section_code: "1", section_type: "Lecture" }),
      classItem({ course_id: "01401114", course_suffix: null, section_code: "11", section_type: "Laboratory" }),
      classItem({ course_id: "01419211", course_suffix: "67", section_code: "1", section_type: "Lecture" }),
      classItem({ course_id: "01204111", course_suffix: "65", section_code: "21", section_type: "Laboratory" }),
    ];
    expect([...splitCourses(classes)]).toEqual(["01401114"]);
  });
});
