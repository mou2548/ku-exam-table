import { describe, expect, it } from "vitest";
import { document as doc, exam, missing } from "@/test/factories";
import {
  defaultExamType,
  findOverlaps,
  groupExams,
  needsCheck,
  nextExam,
  clashesWith,
  examsOnDay,
  selectDocuments,
  versionKey,
  visibleMissing,
} from "./exams";

describe("groupExams", () => {
  it("turns an item into an entry with a clock time and a code", () => {
    const [entry] = groupExams([exam()]);
    expect(entry.code).toBe("01419211-67");
    expect(entry.start).toBe("09:00");
    expect(entry.end).toBe("11:00");
    expect(entry.rooms).toEqual(["LH 1 - 331"]);
  });

  it("leaves the suffix off when the course has none", () => {
    expect(groupExams([exam({ course_suffix: null })])[0].code).toBe("01419211");
  });

  it("merges two rooms of the same exam into one entry", () => {
    const entries = groupExams([
      exam({ room: "LH 4 - 1002", check_again: true }),
      exam({ room: "LH 4 - 505", check_again: true }),
    ]);
    expect(entries).toHaveLength(1);
    expect(entries[0].rooms).toEqual(["LH 4 - 1002", "LH 4 - 505"]);
    expect(entries[0].checkAgain).toBe(true);
  });

  it("does not list the same room twice", () => {
    const entries = groupExams([exam(), exam()]);
    expect(entries[0].rooms).toEqual(["LH 1 - 331"]);
  });

  it("keeps exams of one course on different days apart", () => {
    const entries = groupExams([exam(), exam({ exam_date: "2027-03-19" })]);
    expect(entries).toHaveLength(2);
  });

  it("keeps the flags and handles an entry without a room", () => {
    const [entry] = groupExams([exam({ room: null, dept_run: true, contact_instructor: true })]);
    expect(entry.rooms).toEqual([]);
    expect(entry.deptRun).toBe(true);
    expect(entry.contactInstructor).toBe(true);
  });

  it("sorts by date, then start time, then code", () => {
    const entries = groupExams([
      exam({ course_id: "01000002", exam_date: "2027-03-18" }),
      exam({ course_id: "01000003", start_time: "13:00:00", end_time: "15:00:00" }),
      exam({ course_id: "01000001" }),
    ]);
    expect(entries.map((entry) => entry.courseId)).toEqual(["01000001", "01000003", "01000002"]);
  });
});

describe("needsCheck", () => {
  it("is true for a check flag, two rooms or a contact-the-instructor note", () => {
    expect(needsCheck(groupExams([exam({ check_again: true })])[0])).toBe(true);
    expect(needsCheck(groupExams([exam(), exam({ room: "LH 2" })])[0])).toBe(true);
    expect(needsCheck(groupExams([exam({ contact_instructor: true })])[0])).toBe(true);
  });

  it("is false for a plain exam", () => {
    expect(needsCheck(groupExams([exam()])[0])).toBe(false);
  });
});

describe("findOverlaps", () => {
  const morning = exam({ course_id: "01000001", start_time: "09:00:00", end_time: "12:00:00" });

  it("finds exams on the same day whose times overlap", () => {
    const entries = groupExams([
      morning,
      exam({ course_id: "01000002", start_time: "11:00:00", end_time: "13:00:00" }),
    ]);
    const { pairs, keys } = findOverlaps(entries);
    expect(pairs).toHaveLength(1);
    expect(keys.size).toBe(2);
  });

  it("does not count exams that only touch", () => {
    const entries = groupExams([
      morning,
      exam({ course_id: "01000002", start_time: "12:00:00", end_time: "14:00:00" }),
    ]);
    expect(findOverlaps(entries).pairs).toHaveLength(0);
  });

  it("ignores exams on different days", () => {
    const entries = groupExams([morning, exam({ course_id: "01000002", exam_date: "2027-03-18" })]);
    expect(findOverlaps(entries).pairs).toHaveLength(0);
  });

  it("does not count a course against itself, such as two listed rooms", () => {
    const entries = groupExams([exam({ room: "A" }), exam({ room: "B" })]);
    expect(findOverlaps(entries).pairs).toHaveLength(0);
  });

  it("reports three mutually overlapping exams as three pairs", () => {
    const entries = groupExams(
      ["01000001", "01000002", "01000003"].map((id) =>
        exam({ course_id: id, start_time: "09:00:00", end_time: "11:00:00" }),
      ),
    );
    expect(findOverlaps(entries).pairs).toHaveLength(3);
  });
});

describe("nextExam", () => {
  const entries = groupExams([
    exam({ course_id: "01000001", exam_date: "2027-03-15" }),
    exam({ course_id: "01000002", exam_date: "2027-03-17" }),
  ]);

  it("is the first exam from today on, today included", () => {
    expect(nextExam(entries, "2027-03-17")?.courseId).toBe("01000002");
    expect(nextExam(entries, "2027-03-16")?.courseId).toBe("01000002");
  });

  it("skips an exam that has already ended today", () => {
    const day = groupExams([
      exam({ course_id: "01000003", exam_date: "2027-03-16", start_time: "09:00:00", end_time: "11:00:00" }),
      exam({ course_id: "01000004", exam_date: "2027-03-16", start_time: "14:30:00", end_time: "16:30:00" }),
    ]);
    expect(nextExam(day, "2027-03-16", "08:00")?.courseId).toBe("01000003");
    expect(nextExam(day, "2027-03-16", "10:59")?.courseId).toBe("01000003");
    expect(nextExam(day, "2027-03-16", "11:00")?.courseId).toBe("01000004");
    expect(nextExam(day, "2027-03-16", "16:30")).toBeUndefined();
  });

  it("is nothing once every exam has passed", () => {
    expect(nextExam(entries, "2027-04-01")).toBeUndefined();
  });
});

describe("defaultExamType", () => {
  const byType = (midterm: string[], final: string[]) => ({
    midterm: groupExams(midterm.map((date) => exam({ exam_date: date, exam_type: "midterm" }))),
    final: groupExams(final.map((date) => exam({ exam_date: date }))),
  });

  it("opens the midterm while it still has an exam ahead", () => {
    expect(defaultExamType(byType(["2027-01-12"], ["2027-03-17"]), "2027-01-10")).toBe("midterm");
  });

  it("moves to the final once the midterm is over", () => {
    expect(defaultExamType(byType(["2027-01-12"], ["2027-03-17"]), "2027-02-01")).toBe("final");
  });

  it("opens the final when only a final exists", () => {
    expect(defaultExamType(byType([], ["2027-03-17"]), "2027-04-01")).toBe("final");
  });

  it("opens the midterm when everything is over but only a midterm exists", () => {
    expect(defaultExamType(byType(["2027-01-12"], []), "2027-04-01")).toBe("midterm");
  });
});

describe("selectDocuments", () => {
  const older = doc({ id: 1, is_latest: false });
  const newer = doc({ id: 2, is_latest: true });
  const eng = doc({ id: 3, publisher: "eng" });
  const midterm = doc({ id: 4, exam_type: "midterm" });

  it("picks the latest version of each publisher and exam type", () => {
    expect(selectDocuments([older, newer, eng, midterm], {}).map((document) => document.id)).toEqual([2, 3, 4]);
  });

  it("uses the version the student chose for that publisher only", () => {
    const chosen = { [versionKey(older)]: 1 };
    expect(selectDocuments([older, newer, eng], chosen).map((document) => document.id)).toEqual([1, 3]);
  });

  it("falls back to the latest when the chosen version is gone", () => {
    expect(selectDocuments([older, newer], { [versionKey(older)]: 99 }).map((document) => document.id)).toEqual([2]);
  });

  it("falls back to the first version when none is marked latest", () => {
    expect(selectDocuments([older], {}).map((document) => document.id)).toEqual([1]);
  });

  it("returns nothing when there are no documents", () => {
    expect(selectDocuments([], {})).toEqual([]);
  });
});

describe("visibleMissing", () => {
  const registrar = doc({ id: 1 });
  const eng = doc({ id: 2, publisher: "eng" });

  it("keeps a course that every selected document lacks", () => {
    const items = [missing({ document_id: 1 }), missing({ document_id: 2 })];
    expect(visibleMissing(items, [registrar, eng])).toHaveLength(1);
  });

  it("drops a course that another selected document has", () => {
    expect(visibleMissing([missing({ document_id: 1 })], [registrar, eng])).toEqual([]);
  });

  it("ignores documents that are not selected", () => {
    const items = [missing({ document_id: 1 }), missing({ document_id: 9 })];
    expect(visibleMissing(items, [registrar])).toHaveLength(1);
    expect(visibleMissing([missing({ document_id: 9 })], [registrar])).toEqual([]);
  });

  it("asks for a check when any selected document could not verify the course", () => {
    const items = [missing({ document_id: 1, needs_check: true }), missing({ document_id: 2, needs_check: false })];
    expect(visibleMissing(items, [registrar, eng])[0].needs_check).toBe(true);
  });

  it("does not change the items it was given", () => {
    const items = [missing({ document_id: 1 }), missing({ document_id: 2, needs_check: true })];
    visibleMissing(items, [registrar, eng]);
    expect(items[0].needs_check).toBe(false);
  });

  it("counts each exam type on its own", () => {
    const midterm = doc({ id: 3, exam_type: "midterm" });
    const items = [missing({ document_id: 1 }), missing({ document_id: 3, exam_type: "midterm" })];
    expect(visibleMissing(items, [registrar, midterm]).map((item) => item.exam_type)).toEqual(["final", "midterm"]);
  });

  it("shows nothing when no document is selected", () => {
    expect(visibleMissing([missing()], [])).toEqual([]);
  });
});

describe("examsOnDay and clashesWith", () => {
  const entries = groupExams([
    exam({ course_id: "01000001", exam_date: "2027-03-17", start_time: "09:00:00", end_time: "11:00:00" }),
    exam({ course_id: "01000002", exam_date: "2027-03-17", start_time: "13:00:00", end_time: "15:00:00" }),
    exam({ course_id: "01000003", exam_date: "2027-03-18", start_time: "09:00:00", end_time: "11:00:00" }),
  ]);

  it("lists the exams on one day, and none for an empty date", () => {
    expect(examsOnDay(entries, "2027-03-17")).toHaveLength(2);
    expect(examsOnDay(entries, "2027-03-19")).toHaveLength(0);
    expect(examsOnDay(entries, "")).toHaveLength(0);
  });

  it("finds exams that overlap a proposed time on that day", () => {
    const found = clashesWith(entries, { date: "2027-03-17", start: "10:00", end: "12:00" });
    expect(found.map((entry) => entry.courseId)).toEqual(["01000001"]);
  });

  it("does not count exams that only touch at the edge or sit on another day", () => {
    expect(clashesWith(entries, { date: "2027-03-17", start: "11:00", end: "13:00" })).toHaveLength(0);
    expect(clashesWith(entries, { date: "2027-03-19", start: "09:00", end: "11:00" })).toHaveLength(0);
  });

  it("ignores another section of the same course", () => {
    expect(clashesWith(entries, { date: "2027-03-17", start: "09:00", end: "11:00", courseId: "01000001" })).toHaveLength(0);
  });

  it("says nothing until the date and a valid time range are set", () => {
    expect(clashesWith(entries, { date: "", start: "09:00", end: "11:00" })).toHaveLength(0);
    expect(clashesWith(entries, { date: "2027-03-17", start: "", end: "11:00" })).toHaveLength(0);
    expect(clashesWith(entries, { date: "2027-03-17", start: "11:00", end: "09:00" })).toHaveLength(0);
  });
});
