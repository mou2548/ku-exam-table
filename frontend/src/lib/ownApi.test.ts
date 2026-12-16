import { beforeEach, describe, expect, it, vi } from "vitest";
import type { OwnExam } from "./own";
import { DEMO_KEY, deleteOwnExam, deleteOwnExamsForTerm, fetchOwnExams, OwnApiError, saveOwnExam } from "./ownApi";
import { installFakeOwnServer, TOKEN, type FakeOwnServer } from "@/test/fakeOwnServer";

const exam = (overrides: Partial<OwnExam> = {}): OwnExam => ({
  id: "a1",
  term: "2569/2",
  examType: "final",
  title: "Make-up quiz",
  code: "",
  date: "2027-03-20",
  start: "09:00",
  end: "10:30",
  room: "A1",
  note: "Bring ID",
  ...overrides,
});

async function kindOf(promise: Promise<unknown>) {
  try {
    await promise;
  } catch (error) {
    return error instanceof OwnApiError ? error.kind : "not an OwnApiError";
  }
  return "no error";
}

describe("own exams over the network", () => {
  let server: FakeOwnServer;

  beforeEach(() => {
    server = installFakeOwnServer();
  });

  it("reads the list with the bearer token", async () => {
    server.seed([exam(), exam({ id: "b2", courseId: "01005101", suffix: "67" })]);
    const list = await fetchOwnExams(TOKEN);
    expect(list).toEqual([exam(), exam({ id: "b2", courseId: "01005101", suffix: "67" })]);
    expect(server.calls[0]).toMatchObject({ method: "GET", path: "/api/own", token: TOKEN });
  });

  it("turns snake_case into the names the components use, and times without seconds", async () => {
    server.seed([exam()]);
    server.raw()[0].start_time = "09:00:00";
    const [item] = await fetchOwnExams(TOKEN);
    expect(item).toMatchObject({ examType: "final", date: "2027-03-20", start: "09:00" });
    expect(item).not.toHaveProperty("courseId");
  });

  it("sends the exam as snake_case without its id in the body", async () => {
    await saveOwnExam(TOKEN, exam({ courseId: "01005101", suffix: "67" }));
    const [call] = server.calls;
    expect(call).toMatchObject({ method: "PUT", path: "/api/own/a1", token: TOKEN });
    expect(call.body).toEqual({
      term: "2569/2",
      exam_type: "final",
      title: "Make-up quiz",
      code: "",
      exam_date: "2027-03-20",
      start_time: "09:00",
      end_time: "10:30",
      room: "A1",
      note: "Bring ID",
      course_id: "01005101",
      course_suffix: "67",
      sections: [],
      part: null,
    });
  });

  it("sends and reads back whether a linked exam is the lecture or the lab exam, never for one typed by hand", async () => {
    const lab = exam({ courseId: "01401114", suffix: null, part: "lab" });
    await saveOwnExam(TOKEN, lab);
    expect(server.calls[0].body).toMatchObject({ part: "lab" });
    expect(await fetchOwnExams(TOKEN)).toEqual([lab]);
    await saveOwnExam(TOKEN, exam({ id: "b2", part: "lect" }));
    expect(server.calls[2].body).toMatchObject({ course_id: null, part: null });
  });

  it("sends null for the course of an exam typed by hand, and no sections", async () => {
    await saveOwnExam(TOKEN, exam({ sections: ["1"] }));
    expect(server.calls[0].body).toMatchObject({ course_id: null, course_suffix: null, sections: [] });
  });

  it("sends and reads back the sections of a linked exam", async () => {
    const linked = exam({ courseId: "01005101", suffix: "67", sections: ["1", "11"] });
    await saveOwnExam(TOKEN, linked);
    expect(server.calls[0].body).toMatchObject({ sections: ["1", "11"] });
    expect(await fetchOwnExams(TOKEN)).toEqual([linked]);
  });

  it("gives back what the server stored", async () => {
    expect(await saveOwnExam(TOKEN, exam())).toEqual(exam());
  });

  it("deletes one exam and a whole term", async () => {
    server.seed([exam(), exam({ id: "b2" }), exam({ id: "c3", term: "2569/1" })]);
    await deleteOwnExam(TOKEN, "a1");
    expect(server.list().map((item) => item.id)).toEqual(["b2", "c3"]);
    await deleteOwnExamsForTerm(TOKEN, "2569/2");
    expect(server.list().map((item) => item.id)).toEqual(["c3"]);
    expect(server.calls.map((call) => call.path)).toEqual(["/api/own/a1", "/api/own?term=2569%2F2"]);
  });

  it("calls a 401 unauthorized", async () => {
    expect(await kindOf(fetchOwnExams("someone-else"))).toBe("unauthorized");
    expect(await kindOf(saveOwnExam("someone-else", exam()))).toBe("unauthorized");
    expect(await kindOf(deleteOwnExam("someone-else", "a1"))).toBe("unauthorized");
    expect(await kindOf(deleteOwnExamsForTerm("someone-else", "2569/2"))).toBe("unauthorized");
  });

  it("calls the 422 too_many answer too_many", async () => {
    server.fail("too_many", "PUT");
    expect(await kindOf(saveOwnExam(TOKEN, exam()))).toBe("too_many");
  });

  it("calls a lost connection network and any other failure unknown", async () => {
    server.fail("network");
    expect(await kindOf(fetchOwnExams(TOKEN))).toBe("network");
    server.recover();
    server.fail("server");
    expect(await kindOf(fetchOwnExams(TOKEN))).toBe("unknown");
  });

  it("leaves out entries that do not make a valid exam", async () => {
    server.seed([exam(), exam({ id: "b2" })]);
    server.raw()[1].exam_date = "not a date";
    expect((await fetchOwnExams(TOKEN)).map((item) => item.id)).toEqual(["a1"]);
  });
});

describe("own exams in demo mode", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_DEMO", "1");
    vi.stubGlobal("fetch", vi.fn());
  });

  it("starts empty and never calls the network", async () => {
    expect(await fetchOwnExams("demo-token")).toEqual([]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("keeps the list in the browser under its own key", async () => {
    await saveOwnExam("demo-token", exam());
    await saveOwnExam("demo-token", exam({ id: "b2" }));
    expect(JSON.parse(localStorage.getItem(DEMO_KEY)!)).toHaveLength(2);
    expect((await fetchOwnExams("demo-token")).map((item) => item.id)).toEqual(["a1", "b2"]);
    expect(fetch).not.toHaveBeenCalled();
  });

  it("replaces an exam that is saved again", async () => {
    await saveOwnExam("demo-token", exam());
    await saveOwnExam("demo-token", exam({ room: "B2" }));
    expect(await fetchOwnExams("demo-token")).toEqual([exam({ room: "B2" })]);
  });

  it("deletes one exam and a whole term", async () => {
    await saveOwnExam("demo-token", exam());
    await saveOwnExam("demo-token", exam({ id: "b2" }));
    await saveOwnExam("demo-token", exam({ id: "c3", term: "2569/1" }));
    await deleteOwnExam("demo-token", "a1");
    expect((await fetchOwnExams("demo-token")).map((item) => item.id)).toEqual(["b2", "c3"]);
    await deleteOwnExamsForTerm("demo-token", "2569/2");
    expect((await fetchOwnExams("demo-token")).map((item) => item.id)).toEqual(["c3"]);
  });

  it("refuses a 201st exam like the server does", async () => {
    const full = Array.from({ length: 200 }, (_, index) => exam({ id: `e${index}` }));
    localStorage.setItem(DEMO_KEY, JSON.stringify(full));
    expect(await kindOf(saveOwnExam("demo-token", exam({ id: "extra" })))).toBe("too_many");
    expect(await kindOf(saveOwnExam("demo-token", exam({ id: "e5", room: "B2" })))).toBe("no error");
  });

  it("ignores a damaged list", async () => {
    localStorage.setItem(DEMO_KEY, "{oops");
    expect(await fetchOwnExams("demo-token")).toEqual([]);
  });
});
