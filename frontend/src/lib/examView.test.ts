import { describe, expect, it } from "vitest";
import { document as doc, exam, missing, response } from "@/test/factories";
import { buildExamView, initialExamType } from "./examView";
import type { OwnExam } from "./own";

const base = { chosen: {}, own: [] as OwnExam[], type: "final" as const, today: "2027-03-10", lang: "en" as const };

function mine(overrides: Partial<OwnExam> = {}): OwnExam {
  return {
    id: "a",
    term: "2569/2",
    examType: "final",
    title: "Make-up quiz",
    code: "",
    date: "2027-03-12",
    start: "09:00",
    end: "10:00",
    room: "",
    note: "",
    ...overrides,
  };
}

describe("buildExamView", () => {
  it("lists the official and own exams of the chosen type in time order", () => {
    const data = response({
      exams: [exam({ exam_date: "2027-03-17" }), exam({ course_id: "01005101", exam_date: "2027-03-11" }), exam({ exam_type: "midterm", document_id: 2 })],
      documents: [doc(), doc({ id: 2, exam_type: "midterm" })],
    });
    const view = buildExamView({ ...base, data, own: [mine(), mine({ id: "b", examType: "midterm" })] });
    expect(view.current.map((entry) => entry.date)).toEqual(["2027-03-11", "2027-03-12", "2027-03-17"]);
    expect(view.ownForTerm).toHaveLength(2);
    expect(view.days).toEqual(["2027-03-11", "2027-03-12", "2027-03-17"]);
  });

  it("ignores own exams from another term", () => {
    const view = buildExamView({ ...base, data: response(), own: [mine({ term: "2569/1" })] });
    expect(view.ownForTerm).toEqual([]);
    expect(view.current).toHaveLength(1);
  });

  it("splits the days around today and finds the next exam", () => {
    const data = response({ exams: [exam({ exam_date: "2027-03-08" }), exam({ course_id: "01005101", exam_date: "2027-03-17" })] });
    const view = buildExamView({ ...base, data });
    expect(view.earlierDays).toEqual(["2027-03-08"]);
    expect(view.hasUpcomingDays).toBe(true);
    expect(view.upcoming).toHaveLength(1);
    expect(view.next?.date).toBe("2027-03-17");
  });

  it("only looks for overlaps among upcoming exams", () => {
    const clash = [exam({ exam_date: "2027-03-08" }), exam({ course_id: "01005101", exam_date: "2027-03-08" })];
    expect(buildExamView({ ...base, data: response({ exams: clash }) }).overlaps.pairs).toHaveLength(0);
    const later = clash.map((item) => ({ ...item, exam_date: "2027-03-17" }));
    const view = buildExamView({ ...base, data: response({ exams: later }) });
    expect(view.overlaps.pairs).toHaveLength(1);
    expect(view.partners.size).toBe(2);
  });

  it("uses the version picked for a publisher and reports its drafts", () => {
    const data = response({
      exams: [exam({ document_id: 1 }), exam({ document_id: 2, room: "LH 2" })],
      documents: [doc({ id: 1, is_latest: false }), doc({ id: 2, is_draft: true })],
    });
    const latest = buildExamView({ ...base, data });
    expect([...latest.selectedIds]).toEqual([2]);
    expect([...latest.draftIds]).toEqual([2]);
    const older = buildExamView({ ...base, data, chosen: { "final|registrar": 1 } });
    expect([...older.selectedIds]).toEqual([1]);
    expect(older.draftIds.size).toBe(0);
  });

  it("offers unscheduled courses of both types and drops the ones the student added themselves", () => {
    const data = response({ missing: [missing(), missing({ course_id: "01101371", exam_type: "midterm" })], documents: [doc(), doc({ id: 2, exam_type: "midterm" })] });
    const view = buildExamView({ ...base, data });
    expect(view.choices.map((choice) => choice.code)).toEqual(["01005101-67", "01101371-67"]);
    expect(view.missing).toHaveLength(1);
    const covered = buildExamView({ ...base, data, own: [mine({ courseId: "01005101", suffix: "67" })] });
    expect(covered.choices.map((choice) => choice.code)).toEqual(["01101371-67"]);
    expect(covered.missing).toEqual([]);
  });

  it("names the choices in the viewer's language", () => {
    const data = response({ missing: [missing()] });
    expect(buildExamView({ ...base, data }).choices[0].title).toBe("Thai for Communication");
    expect(buildExamView({ ...base, data, lang: "th" }).choices[0].title).toBe("ภาษาไทยเพื่อการสื่อสาร");
  });

  it("only lists the versions of the chosen type", () => {
    const data = response({ documents: [doc(), doc({ id: 2, exam_type: "midterm" })] });
    expect(buildExamView({ ...base, data }).documents.map((document) => document.id)).toEqual([1]);
  });
});

describe("initialExamType", () => {
  it("starts on the midterm while one is still ahead, then on the final", () => {
    const data = response({ exams: [exam({ exam_type: "midterm", exam_date: "2027-03-20", document_id: 2 }), exam()], documents: [doc(), doc({ id: 2, exam_type: "midterm" })] });
    expect(initialExamType(data, "2027-03-10")).toBe("midterm");
    expect(initialExamType(data, "2027-03-21")).toBe("final");
  });
});
