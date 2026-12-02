import { afterEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { exam } from "@/test/factories";
import { groupExams, type ExamEntry } from "./exams";
import { buildIcsRequest, fetchIcs, IcsError } from "./icsFile";
import { ownToEntry } from "./own";

afterEach(() => vi.unstubAllGlobals());

function build(entries: ExamEntry[] = groupExams([exam()]), draftIds = new Set<number>(), lang: "en" | "th" = "en") {
  return buildIcsRequest(entries, { term: "2569/2", type: "final", lang, draftIds, t: i18n.getFixedT(lang) });
}

const own = {
  id: "abc",
  term: "2569/2",
  examType: "final" as const,
  title: "Make-up quiz",
  code: "",
  date: "2027-03-20",
  start: "13:00",
  end: "14:00",
  room: "",
  note: "Bring a calculator",
};

describe("buildIcsRequest", () => {
  it("names the calendar after the exam type and term", () => {
    expect(build().name).toBe("Final exams 2569/2");
    expect(build(undefined, undefined, "th").name).toBe("ตารางสอบปลายภาค 2569/2");
  });

  it("builds a title from code, name and exam type", () => {
    expect(build().events[0].summary).toBe("01419211-67 Calculus I (Final)");
  });

  it("uses the Thai name in Thai", () => {
    expect(build(undefined, undefined, "th").events[0].summary).toBe("01419211-67 แคลคูลัส 1 (ปลายภาค)");
  });

  it("carries date, clock times and room", () => {
    const [event] = build().events;
    expect(event).toMatchObject({
      exam_date: "2027-03-17",
      start_time: "09:00",
      end_time: "11:00",
      location: "LH 1 - 331",
    });
  });

  it("joins two rooms in one location", () => {
    const entries = groupExams([exam({ room: "LH 4 - 1002", check_again: true }), exam({ room: "LH 4 - 505", check_again: true })]);
    expect(build(entries).events[0].location).toBe("LH 4 - 1002 / LH 4 - 505");
  });

  it("leaves the location empty when no room is listed", () => {
    expect(build(groupExams([exam({ room: null })])).events[0].location).toBe("");
  });

  it("describes the section and its type", () => {
    expect(build().events[0].description).toBe("Section 1 · Lecture");
    expect(build(groupExams([exam({ section_type: "Laboratory" })])).events[0].description).toBe("Section 1 · Laboratory");
  });

  it("tells the student to check an exam that needs it", () => {
    const description = build(groupExams([exam({ check_again: true })])).events[0].description;
    expect(description).toContain("Check this exam with your instructor");
  });

  it("tells the student to contact the instructor when the schedule says so", () => {
    const description = build(groupExams([exam({ contact_instructor: true })])).events[0].description;
    expect(description).toContain("contact the instructor");
    expect(description).not.toContain("Check this exam");
  });

  it("warns when the exam comes from a draft PDF", () => {
    const description = build(groupExams([exam({ document_id: 7 })]), new Set([7])).events[0].description;
    expect(description).toContain("draft PDF");
  });

  it("does not warn about a published PDF", () => {
    expect(build(groupExams([exam({ document_id: 7 })]), new Set([9])).events[0].description).not.toContain("draft");
  });

  it("keeps the key the same when the date or time changes, so a re-import updates the event", () => {
    const before = build(groupExams([exam()])).events[0].key;
    const after = build(groupExams([exam({ exam_date: "2027-03-19", start_time: "13:00:00", end_time: "15:00:00" })])).events[0].key;
    expect(after).toBe(before);
  });

  it("gives different keys to different courses and exam types", () => {
    const keys = build(groupExams([exam(), exam({ course_id: "01000002" })])).events.map((event) => event.key);
    expect(new Set(keys).size).toBe(2);
  });

  it("gives two exams of one class on different slots different keys", () => {
    const entries = groupExams([exam(), exam({ start_time: "13:00:00", end_time: "15:00:00" })]);
    const keys = build(entries).events.map((event) => event.key);
    expect(entries).toHaveLength(2);
    expect(new Set(keys).size).toBe(2);
  });

  it("includes an exam the student added, with their note", () => {
    const [event] = build([ownToEntry(own)]).events;
    expect(event.summary).toBe("Make-up quiz (Final)");
    expect(event.key).toBe("own|abc");
    expect(event.description).toBe("Added by you, not from the registrar.\nBring a calculator");
    expect(event.start_time).toBe("13:00");
  });

  it("does not repeat the title when it equals the code", () => {
    const entry = ownToEntry({ ...own, code: "Make-up quiz" });
    expect(build([entry]).events[0].summary).toBe("Make-up quiz (Final)");
  });
});

describe("fetchIcs", () => {
  it("posts the request as JSON and returns the file", async () => {
    const reply = vi.fn().mockResolvedValue(new Response("BEGIN:VCALENDAR", { status: 200 }));
    vi.stubGlobal("fetch", reply);
    const request = build();
    const blob = await fetchIcs(request);
    expect(await blob.text()).toBe("BEGIN:VCALENDAR");
    const [url, init] = reply.mock.calls[0];
    expect(url).toBe("/api/ics");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual(request);
  });

  it("fails when the server refuses", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("{}", { status: 422 })));
    await expect(fetchIcs(build())).rejects.toBeInstanceOf(IcsError);
  });

  it("fails when the network is down", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("offline")));
    await expect(fetchIcs(build())).rejects.toBeInstanceOf(IcsError);
  });
});
