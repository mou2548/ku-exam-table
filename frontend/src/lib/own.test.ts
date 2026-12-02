import { describe, expect, it } from "vitest";
import { findOverlaps, groupExams } from "./exams";
import { exam } from "@/test/factories";
import { OWNER } from "@/test/own";
import {
  loadOwnExams,
  newId,
  ownToEntry,
  saveOwnExams,
  storageKey,
  validateDraft,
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

describe("saving and loading", () => {
  const key = storageKey("own-exams", OWNER);

  it("round-trips a list", () => {
    saveOwnExams(OWNER, [own()]);
    expect(loadOwnExams(OWNER)).toEqual([own()]);
  });

  it("removes the key when the list is empty", () => {
    saveOwnExams(OWNER, [own()]);
    saveOwnExams(OWNER, []);
    expect(localStorage.getItem(key)).toBeNull();
  });

  it("starts empty", () => {
    expect(loadOwnExams(OWNER)).toEqual([]);
  });

  it("keeps each student's exams apart on one browser", () => {
    saveOwnExams("6810200000", [own({ id: "a" })]);
    saveOwnExams("6810200999", [own({ id: "b" })]);
    expect(loadOwnExams("6810200000").map((item) => item.id)).toEqual(["a"]);
    expect(loadOwnExams("6810200999").map((item) => item.id)).toEqual(["b"]);
  });

  it("does not put the student code in the storage key", () => {
    saveOwnExams(OWNER, [own()]);
    expect(Object.keys(localStorage).some((name) => name.includes(OWNER))).toBe(false);
  });

  it("hands exams saved before the split to the first student who logs in, once", () => {
    localStorage.setItem("own-exams", JSON.stringify([own({ id: "old" })]));
    expect(loadOwnExams(OWNER).map((item) => item.id)).toEqual(["old"]);
    expect(localStorage.getItem("own-exams")).toBeNull();
    expect(loadOwnExams("6810200999")).toEqual([]);
  });

  it("ignores stored text that is not JSON", () => {
    localStorage.setItem(key, "{oops");
    expect(loadOwnExams(OWNER)).toEqual([]);
  });

  it("ignores stored data that is not a list", () => {
    localStorage.setItem(key, JSON.stringify({ hello: 1 }));
    expect(loadOwnExams(OWNER)).toEqual([]);
  });

  it("drops only the entries that are damaged", () => {
    localStorage.setItem(key, JSON.stringify([own(), { id: "x" }, own({ id: "b2", date: "nope" })]));
    expect(loadOwnExams(OWNER).map((item) => item.id)).toEqual(["a1"]);
  });

  it("makes ids that differ", () => {
    expect(newId()).not.toBe(newId());
  });
});

describe("ownToEntry", () => {
  it("looks like an exam entry marked as the student's own", () => {
    const entry = ownToEntry(own({ code: "01419211", room: " LH 1 ", note: "Bring ID" }));
    expect(entry.own).toBe(true);
    expect(entry.ownId).toBe("a1");
    expect(entry.code).toBe("01419211");
    expect(entry.rooms).toEqual(["LH 1"]);
    expect(entry.note).toBe("Bring ID");
    expect(entry.start).toBe("09:00");
    expect(entry.checkAgain).toBe(false);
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
