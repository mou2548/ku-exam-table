import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { classItem, document as doc, exam, missing, response } from "@/test/factories";
import type { OwnExam } from "@/lib/own";
import { saveSession } from "@/lib/session";
import { installFakeOwnServer, TOKEN, type FakeOwnServer } from "@/test/fakeOwnServer";
import { pickDate, pickTime, tapOutside } from "@/test/own";
import { renderWithClient, settled } from "@/test/renderPage";
import { ExamsPage } from "./ExamsPage";

const NOW = Date.parse("2027-03-16T10:00:00Z");

async function openDetails() {
  await userEvent.click(screen.getByRole("button", { name: "Details" }));
}

let server: FakeOwnServer;

beforeEach(() => {
  server = installFakeOwnServer();
});

async function show(data = response(), today = "2027-03-16", now = NOW, onSessionEnded?: () => void) {
  const session = saveSession(data, now);
  const view = renderWithClient(<ExamsPage session={session} today={today} onSessionEnded={onSessionEnded} />);
  await settled(view.client);
  return view;
}

describe("ExamsPage", () => {
  it("shows the date, time and room of an exam", async () => {
    await show();
    const day = document.getElementById("day-2027-03-17")!;
    expect(within(day).getByText("09:00")).toBeInTheDocument();
    expect(within(day).getByText("LH 1 - 331")).toBeInTheDocument();
    expect(within(day).getByText("01419211-67")).toBeInTheDocument();
    expect(within(day).getByText("Calculus I")).toBeInTheDocument();
  });

  it("names the next exam above the calendar", async () => {
    await show(response({ exams: [exam({ exam_date: "2027-03-15" }), exam({ course_id: "01000002", exam_date: "2027-03-18", name_en: "Chemistry" })] }));
    expect(screen.getByText(/Next:/).closest("a")).toHaveTextContent("Chemistry");
  });

  it("marks two exams that overlap, in the status row and on both rows", async () => {
    await show(
      response({
        exams: [
          exam({ course_id: "01000001", name_en: "Alpha", start_time: "09:00:00", end_time: "12:00:00" }),
          exam({ course_id: "01000002", name_en: "Beta", start_time: "11:00:00", end_time: "13:00:00" }),
        ],
      }),
    );
    expect(screen.getByText("1 overlap")).toBeInTheDocument();
    expect(screen.getByText("Overlaps Beta")).toBeInTheDocument();
    expect(screen.getByText("Overlaps Alpha")).toBeInTheDocument();
  });

  it("does not count an overlap that is already in the past", async () => {
    await show(
      response({
        exams: [
          exam({ course_id: "01000001", name_en: "Alpha", start_time: "09:00:00", end_time: "12:00:00" }),
          exam({ course_id: "01000002", name_en: "Beta", start_time: "11:00:00", end_time: "13:00:00" }),
        ],
      }),
      "2027-03-20",
    );
    expect(screen.queryByText(/^\d+ overlaps?$/)).not.toBeInTheDocument();
    expect(screen.queryByText(/^Overlaps /)).not.toBeInTheDocument();
  });

  it("shows both rooms of one exam as a single row that needs a check", async () => {
    await show(
      response({
        exams: [
          exam({ room: "LH 4 - 1002", check_again: true }),
          exam({ room: "LH 4 - 505", check_again: true }),
        ],
      }),
    );
    expect(screen.getAllByText("LH 4 - 1002 / LH 4 - 505").length).toBeGreaterThan(0);
    expect(screen.getByText(/Two rooms are listed/)).toBeInTheDocument();
    expect(within(document.getElementById("day-2027-03-17")!).getAllByRole("listitem")).toHaveLength(1);
  });

  it("flags an exam the schedule could not verify", async () => {
    await show(response({ exams: [exam({ check_again: true })] }));
    expect(screen.getByText(/The schedule is unclear here/)).toBeInTheDocument();
  });

  it("says plainly when an exam has no room", async () => {
    await show(response({ exams: [exam({ room: null, dept_run: true })] }));
    expect(screen.getByText("No room listed")).toBeInTheDocument();
    expect(screen.getByText("Held by the department")).toBeInTheDocument();
  });

  it("says all clear for a published PDF with nothing to check", async () => {
    await show();
        expect(screen.getByText("All clear")).toBeInTheDocument();
  });

  it("lists courses without an exam, separating the unverified ones", async () => {
    await show(response({ missing: [missing({ needs_check: true, course_id: "01000009", name_en: "Doubtful" }), missing()] }));
    const panel = document.getElementById("missing")!;
    expect(within(panel).getByText("Doubtful")).toBeInTheDocument();
    expect(within(panel).getByText(/The schedule is unclear here/)).toBeInTheDocument();
    expect(within(panel).getByText("Not listed yet")).toBeInTheDocument();
  });

  it("opens on the exam type that still has an exam ahead", async () => {
    await show(
      response({
        exams: [
          exam({ exam_type: "midterm", exam_date: "2027-01-12", name_en: "Early" }),
          exam({ exam_date: "2027-03-17", name_en: "Late" }),
        ],
        documents: [doc({ exam_type: "midterm" }), doc({ id: 2, exam_type: "final" })],
      }),
      "2027-01-10",
    );
    expect(screen.getAllByText("Early").length).toBeGreaterThan(0);
    expect(screen.queryByText("Late")).not.toBeInTheDocument();
  });

  it("says the schedule is not published when no document exists for the type", async () => {
    await show(response({ exams: [], documents: [] }));
    expect(screen.getByText(/has not been published yet/)).toBeInTheDocument();
  });

  it("says nothing matched when a schedule exists but none of the courses is in it", async () => {
    await show(response({ exams: [] }));
    expect(screen.getByText(/None of your courses are in the published/)).toBeInTheDocument();
  });

  it("links every calendar day that has an exam to its entry in the list", async () => {
    await show();
    const group = screen.getByRole("group", { name: "Calendar of your exam weeks" });
    const link = within(group).getByRole("link", { name: /^Wednesday, 17 March 2027/ });
    expect(link).toHaveAttribute("href", "#day-2027-03-17");
    expect(document.getElementById("day-2027-03-17")).not.toBeNull();
  });

  it("explains only the calendar marks that appear on it", async () => {
    await show();
    const group = screen.getByRole("group", { name: "Calendar of your exam weeks" });
    expect(within(group).getByText("Key:")).toBeInTheDocument();
    expect(within(group).getByText("Today")).toBeInTheDocument();
    expect(within(group).queryByText("Overlap")).not.toBeInTheDocument();
    expect(within(group).queryByText("Check")).not.toBeInTheDocument();
  });

  it("shows no session countdown or warning, even in the last minutes", async () => {
    await show();
    expect(screen.queryByText(/Signed in until/)).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  describe("your own exams", () => {
    const mine: OwnExam = { id: "a1", term: "2569/2", examType: "final", title: "Make-up quiz", code: "", date: "2027-03-20", start: "09:00", end: "10:00", room: "A1", note: "Bring ID" };
    const thaiMissing = () => response({ missing: [missing({ name_en: "Thai for Communication", course_id: "01005101", course_suffix: "67" })] });

    async function fillQuiz(user: ReturnType<typeof userEvent.setup>) {
      await user.click(screen.getByRole("button", { name: "Add an exam" }));
      await user.type(screen.getByLabelText(/Course or exam name/), "Make-up quiz");
      await pickDate(user, "2027-03-20");
      await pickTime(user, "Starts", "09:00");
      await pickTime(user, "Ends", "10:00");
    }

    it("offers to add an exam", async () => {
      await show();
      expect(screen.getByRole("button", { name: "Add an exam" })).toBeInTheDocument();
    });

    it("reads the list from the server with the session token", async () => {
      server.seed([mine]);
      await show();
      const day = document.getElementById("day-2027-03-20")!;
      expect(within(day).getByText("Make-up quiz")).toBeInTheDocument();
      expect(server.callsTo("GET")).toHaveLength(1);
      expect(server.calls[0]).toMatchObject({ path: "/api/own", token: TOKEN });
    });

    it("adds an exam to the list and the calendar, and saves it on the server", async () => {
      const user = userEvent.setup();
      await show();
      await fillQuiz(user);
      expect(screen.getByRole("dialog", { name: "Add an exam" })).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      const day = document.getElementById("day-2027-03-20")!;
      expect(within(day).getByText("Make-up quiz")).toBeInTheDocument();
      expect(within(day).getByText("Added by you")).toBeInTheDocument();
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      const [put] = server.callsTo("PUT");
      expect(put.token).toBe(TOKEN);
      expect(put.path).toBe(`/api/own/${server.list()[0].id}`);
      expect(put.body).toMatchObject({ term: "2569/2", exam_type: "final", title: "Make-up quiz", exam_date: "2027-03-20", start_time: "09:00", end_time: "10:00", course_id: null });
      expect(put.body).not.toHaveProperty("id");
      expect(server.list()).toHaveLength(1);
    });

    it("offers to add a date to a course that has no exam, then moves it into the list", async () => {
      const user = userEvent.setup();
      await show(response({ missing: [missing({ name_en: "Thai for Communication", course_id: "01005101", course_suffix: "67" })] }));
      expect(screen.getByText("Thai for Communication")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: /Add date and time: 01005101-67/ }));
      expect(screen.getByRole("dialog", { name: "Add an exam" })).toBeInTheDocument();
      expect(screen.getByLabelText("Course")).toHaveValue("01005101-67");
      await pickDate(user, "2027-03-20");
      await user.click(screen.getByRole("button", { name: "09:00–11:00" }));
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      const day = document.getElementById("day-2027-03-20")!;
      expect(within(day).getByText("Thai for Communication")).toBeInTheDocument();
      expect(within(day).getByText("01005101-67")).toBeInTheDocument();
      expect(document.getElementById("missing")).toBeNull();
      await waitFor(() => expect(server.list()).toHaveLength(1));
      expect(server.list()[0]).toMatchObject({ courseId: "01005101", suffix: "67", examType: "final" });
      expect(server.raw()[0]).toMatchObject({ course_id: "01005101", course_suffix: "67" });
    });

    it("saves the student's sections of the course with an added exam", async () => {
      const user = userEvent.setup();
      const classes = [
        classItem({ course_id: "01005101", course_suffix: "67", section_code: "12", section_type: "Laboratory" }),
        classItem({ course_id: "01005101", course_suffix: "67", section_code: "2" }),
        classItem({ section_code: "9" }),
      ];
      await show({ ...thaiMissing(), classes });
      await user.click(screen.getByRole("button", { name: /Add date and time: 01005101-67/ }));
      await pickDate(user, "2027-03-20");
      await user.click(screen.getByRole("button", { name: "09:00–11:00" }));
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      await waitFor(() => expect(server.list()).toHaveLength(1));
      expect(server.raw()[0]).toMatchObject({ course_id: "01005101", sections: ["2", "12"] });
    });

    it("adds the lecture and the lab exam of one course separately, keeping the course listed until both are in", async () => {
      const user = userEvent.setup();
      const botany = { course_id: "01401114", course_suffix: null, name_en: "Botany" };
      const classes = [
        classItem({ ...botany, section_code: "1", section_type: "Lecture" }),
        classItem({ ...botany, section_code: "11", section_type: "Laboratory" }),
      ];
      await show({ ...response({ missing: [missing(botany)] }), classes });

      await user.click(screen.getByRole("button", { name: /Add date and time: 01401114/ }));
      await user.click(screen.getByRole("button", { name: "Lecture and lab tested separately?" }));
      await user.click(screen.getByRole("button", { name: "Lecture" }));
      await pickDate(user, "2027-03-20");
      await user.click(screen.getByRole("button", { name: "09:00–11:00" }));
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      await waitFor(() => expect(server.list()).toHaveLength(1));
      expect(server.raw()[0]).toMatchObject({ course_id: "01401114", part: "lect", sections: ["1", "11"] });
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(screen.getByText("No lab exam date yet")).toBeInTheDocument();
      expect(within(document.getElementById("day-2027-03-20")!).getByText("Lecture exam")).toBeInTheDocument();

      await user.click(screen.getByRole("button", { name: /Add date and time: 01401114/ }));
      expect(screen.getByRole("button", { name: "Laboratory" })).toHaveAttribute("aria-pressed", "true");
      await pickDate(user, "2027-03-22");
      await user.click(screen.getByRole("button", { name: "12:00–14:00" }));
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      await waitFor(() => expect(server.list()).toHaveLength(2));
      expect(server.raw()[1]).toMatchObject({ part: "lab" });
      expect(document.getElementById("missing")).toBeNull();
    });

    it("saves one exam for a lecture and lab course when the student never says they are separate", async () => {
      const user = userEvent.setup();
      const botany = { course_id: "01401114", course_suffix: null, name_en: "Botany" };
      const classes = [
        classItem({ ...botany, section_code: "1", section_type: "Lecture" }),
        classItem({ ...botany, section_code: "11", section_type: "Laboratory" }),
      ];
      await show({ ...response({ missing: [missing(botany)] }), classes });
      await user.click(screen.getByRole("button", { name: /Add date and time: 01401114/ }));
      await pickDate(user, "2027-03-20");
      await user.click(screen.getByRole("button", { name: "09:00–11:00" }));
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      await waitFor(() => expect(server.list()).toHaveLength(1));
      expect(server.raw()[0]).toMatchObject({ part: null });
      expect(document.getElementById("missing")).toBeNull();
    });

    it("does not ask about lecture and lab for a course with only one kind of section", async () => {
      const user = userEvent.setup();
      await show(thaiMissing());
      await user.click(screen.getByRole("button", { name: /Add date and time: 01005101-67/ }));
      expect(screen.queryByRole("button", { name: "Lecture and lab tested separately?" })).not.toBeInTheDocument();
    });

    it("opens the form with the date filled in when an empty upcoming day is picked on the calendar", async () => {
      const user = userEvent.setup();
      await show();
      const group = screen.getByRole("group", { name: "Calendar of your exam weeks" });
      await user.click(within(group).getByRole("button", { name: "Add an exam on Thursday, 18 March 2027" }));
      expect(screen.getByRole("dialog", { name: "Add an exam" })).toBeInTheDocument();
      await user.type(screen.getByLabelText(/Course or exam name/), "Make-up quiz");
      await pickTime(user, "Starts", "09:00");
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      await waitFor(() => expect(server.list()).toHaveLength(1));
      expect(server.list()[0]).toMatchObject({ date: "2027-03-18", start: "09:00", end: "11:00" });
    });

    it("only offers to add on empty days from today on", async () => {
      await show();
      const group = screen.getByRole("group", { name: "Calendar of your exam weeks" });
      expect(within(group).getByRole("button", { name: /^Add an exam on Tuesday, 16 March 2027/ })).toBeInTheDocument();
      expect(within(group).queryByRole("button", { name: /Wednesday, 17 March 2027/ })).not.toBeInTheDocument();
      expect(within(group).queryByRole("button", { name: /Monday, 15 March 2027/ })).not.toBeInTheDocument();
      expect(within(group).getByRole("link", { name: /^Wednesday, 17 March 2027/ })).toBeInTheDocument();
    });

    it("starts on the first course without a date when adding from the top button", async () => {
      const user = userEvent.setup();
      await show(thaiMissing());
      await user.click(screen.getByRole("button", { name: "Add an exam" }));
      expect(screen.getByLabelText("Course")).toHaveValue("01005101-67");
      await pickDate(user, "2027-03-20");
      await user.click(screen.getByRole("button", { name: "09:00–11:00" }));
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      await waitFor(() => expect(server.list()).toHaveLength(1));
      expect(document.getElementById("missing")).toBeNull();
      expect(server.list()[0]).toMatchObject({ courseId: "01005101", suffix: "67" });
    });

    it("moves a course out of the list when its code is typed by hand", async () => {
      const user = userEvent.setup();
      await show(thaiMissing());
      await user.click(screen.getByRole("button", { name: "Add an exam" }));
      await user.selectOptions(screen.getByLabelText("Course"), "");
      await user.type(screen.getByLabelText(/Course or exam name/), "Thai quiz");
      await user.type(screen.getByLabelText(/Course code/), "01005101-67");
      await pickDate(user, "2027-03-20");
      await user.click(screen.getByRole("button", { name: "09:00–11:00" }));
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      expect(document.getElementById("missing")).toBeNull();
    });

    it("keeps a course in the missing list until its date is added", async () => {
      server.seed([{ ...mine, courseId: "01005101", suffix: "67" }]);
      await show(response({ missing: [missing({ course_id: "01005101", course_suffix: "67" }), missing({ course_id: "01005999", course_suffix: "67", name_en: "Other course" })] }));
      expect(screen.getByText("Other course")).toBeInTheDocument();
      expect(within(document.getElementById("missing")!).queryByText("Thai for Communication")).not.toBeInTheDocument();
    });

    it("holds the missing list back until the added exams have loaded", async () => {
      server.seed([{ ...mine, courseId: "01005101", suffix: "67" }]);
      server.pause();
      const view = renderWithClient(
        <ExamsPage
          session={saveSession(response({ missing: [missing({ course_id: "01005101", course_suffix: "67" }), missing({ course_id: "01005999", course_suffix: "67", name_en: "Other course" })] }), NOW)}
          today="2027-03-16"
        />,
      );
      expect(screen.queryByText("Other course")).not.toBeInTheDocument();
      expect(screen.queryByText("Thai for Communication")).not.toBeInTheDocument();
      server.resume();
      await settled(view.client);
      expect(screen.getByText("Other course")).toBeInTheDocument();
      expect(within(document.getElementById("missing")!).queryByText("Thai for Communication")).not.toBeInTheDocument();
    });

    it("shows a saved exam of this term with its room and note", async () => {
      server.seed([mine]);
      await show();
      const day = document.getElementById("day-2027-03-20")!;
      expect(within(day).getByText("A1")).toBeInTheDocument();
      expect(within(day).getByText("Bring ID")).toBeInTheDocument();
    });

    it("does not show an exam saved for another term", async () => {
      server.seed([{ ...mine, term: "2569/1" }]);
      await show();
      expect(screen.queryByText("Make-up quiz")).not.toBeInTheDocument();
    });

    it("shows it on the schedule it belongs to", async () => {
      server.seed([{ ...mine, examType: "midterm", date: "2027-01-12" }]);
      await show();
      expect(screen.queryByText("Make-up quiz")).not.toBeInTheDocument();
    });

    it("counts a clash between one of yours and an official exam", async () => {
      server.seed([{ ...mine, date: "2027-03-17", start: "09:30", end: "10:30" }]);
      await show();
      expect(screen.getByText("1 overlap")).toBeInTheDocument();
    });

    it("edits one of yours and saves the change on the server", async () => {
      const user = userEvent.setup();
      server.seed([mine]);
      await show();
      await user.click(within(document.getElementById("day-2027-03-20")!).getByRole("button", { name: "Edit Make-up quiz" }));
      expect(screen.getByRole("dialog", { name: "Edit exam" })).toBeInTheDocument();
      const room = screen.getByLabelText(/Room/);
      await user.clear(room);
      await user.type(room, "B2");
      await user.click(screen.getByRole("button", { name: "Save changes" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(server.list()).toHaveLength(1);
      expect(server.list()[0].room).toBe("B2");
      expect(server.callsTo("PUT")[0].path).toBe("/api/own/a1");
      expect(within(document.getElementById("day-2027-03-20")!).getByText("B2")).toBeInTheDocument();
    });

    it("deletes one of yours only after a second press", async () => {
      const user = userEvent.setup();
      server.seed([mine]);
      await show();
      await user.click(within(document.getElementById("day-2027-03-20")!).getByRole("button", { name: "Edit Make-up quiz" }));
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
      expect(server.list()).toHaveLength(1);
      await user.click(screen.getByRole("button", { name: "Confirm delete" }));
      await waitFor(() => expect(server.list()).toHaveLength(0));
      expect(server.callsTo("DELETE")[0]).toMatchObject({ path: "/api/own/a1", token: TOKEN });
      expect(screen.queryByText("Make-up quiz")).not.toBeInTheDocument();
    });

    it("removes all of yours for the term after a confirmation", async () => {
      const user = userEvent.setup();
      server.seed([mine, { ...mine, id: "b2", title: "Second" }, { ...mine, id: "c3", term: "2569/1" }]);
      await show();
      expect(screen.getByText("2 exams added or edited by you")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Delete all my entries" }));
      expect(server.list()).toHaveLength(3);
      await user.click(screen.getByRole("button", { name: "Confirm delete all" }));
      await waitFor(() => expect(server.list().map((item) => item.id)).toEqual(["c3"]));
      expect(server.callsTo("DELETE")[0].path).toBe("/api/own?term=2569%2F2");
      expect(screen.queryByText(/exams added or edited by you/)).not.toBeInTheDocument();
    });

    it("never flags one of yours as needing a check", async () => {
      server.seed([mine]);
      await show();
      const day = document.getElementById("day-2027-03-20")!;
      expect(within(day).queryByText(/The schedule is unclear here/)).not.toBeInTheDocument();
    });
  });

  describe("your own exams when the server does not cooperate", () => {
    const mine: OwnExam = { id: "a1", term: "2569/2", examType: "final", title: "Make-up quiz", code: "", date: "2027-03-20", start: "09:00", end: "10:00", room: "A1", note: "Bring ID" };

    async function fillQuiz(user: ReturnType<typeof userEvent.setup>) {
      await user.click(screen.getByRole("button", { name: "Add an exam" }));
      await user.type(screen.getByLabelText(/Course or exam name/), "Make-up quiz");
      await pickDate(user, "2027-03-20");
      await pickTime(user, "Starts", "09:00");
      await pickTime(user, "Ends", "10:00");
    }

    it("keeps the sheet busy until the server answers, then closes it", async () => {
      const user = userEvent.setup();
      await show();
      await fillQuiz(user);
      server.pause();
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      const busy = await screen.findByRole("button", { name: "Saving…" });
      expect(busy).toBeDisabled();
      expect(screen.getByRole("dialog", { name: "Add an exam" })).toBeInTheDocument();
      server.resume();
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(server.list()).toHaveLength(1);
    });

    it("shows the exam at once, then takes it back and says so when the save fails", async () => {
      const user = userEvent.setup();
      await show();
      await fillQuiz(user);
      server.fail("server", "PUT");
      server.pause();
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      await waitFor(() => expect(within(document.getElementById("day-2027-03-20")!).getByText("Make-up quiz")).toBeInTheDocument());
      server.resume();
      const dialog = screen.getByRole("dialog", { name: "Add an exam" });
      expect(await within(dialog).findByRole("alert")).toHaveTextContent("Could not save. Check your connection and try again.");
      expect(document.getElementById("day-2027-03-20")).toBeNull();
      expect(within(dialog).getByRole("button", { name: "Add exam" })).toBeEnabled();
      expect(server.list()).toHaveLength(0);
    });

    it("saves on a second try with the same id after a lost connection", async () => {
      const user = userEvent.setup();
      await show();
      await fillQuiz(user);
      server.fail("network", "PUT");
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("Could not save");
      server.recover();
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      const puts = server.callsTo("PUT");
      expect(puts).toHaveLength(2);
      expect(puts[0].path).toBe(puts[1].path);
      expect(server.list()).toHaveLength(1);
    });

    it("keeps the unsaved draft when the save fails", async () => {
      const user = userEvent.setup();
      await show();
      await fillQuiz(user);
      server.fail("server", "PUT");
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      await screen.findByRole("alert");
      await user.click(screen.getByRole("button", { name: "Close" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      await user.click(screen.getByRole("button", { name: "Add an exam" }));
      expect(screen.getByLabelText(/Course or exam name/)).toHaveValue("Make-up quiz");
    });

    it("explains the limit when the server refuses a 201st exam", async () => {
      const user = userEvent.setup();
      await show();
      await fillQuiz(user);
      server.fail("too_many", "PUT");
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("You have reached the limit of 200 added exams. Delete some first.");
    });

    it("puts an edit back as it was when the save fails", async () => {
      const user = userEvent.setup();
      server.seed([mine]);
      await show();
      await user.click(within(document.getElementById("day-2027-03-20")!).getByRole("button", { name: "Edit Make-up quiz" }));
      const room = screen.getByLabelText(/Room/);
      await user.clear(room);
      await user.type(room, "B2");
      server.fail("server", "PUT");
      await user.click(screen.getByRole("button", { name: "Save changes" }));
      await screen.findByRole("alert");
      expect(within(document.getElementById("day-2027-03-20")!).getByText("A1")).toBeInTheDocument();
      expect(server.list()[0].room).toBe("A1");
    });

    it("brings a deleted exam back and says so when the delete fails", async () => {
      const user = userEvent.setup();
      server.seed([mine]);
      await show();
      server.fail("server", "DELETE");
      await user.click(within(document.getElementById("day-2027-03-20")!).getByRole("button", { name: "Edit Make-up quiz" }));
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
      await user.click(screen.getByRole("button", { name: "Confirm delete" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("Could not delete. Check your connection and try again.");
      expect(within(document.getElementById("day-2027-03-20")!).getByText("Make-up quiz")).toBeInTheDocument();
      expect(server.list()).toHaveLength(1);
    });

    it("brings all of them back when removing all fails", async () => {
      const user = userEvent.setup();
      server.seed([mine, { ...mine, id: "b2", title: "Second" }]);
      await show();
      server.fail("network", "DELETE");
      await user.click(screen.getByRole("button", { name: "Delete all my entries" }));
      await user.click(screen.getByRole("button", { name: "Confirm delete all" }));
      expect(await screen.findByRole("alert")).toHaveTextContent("Could not delete");
      expect(screen.getByText("2 exams added or edited by you")).toBeInTheDocument();
    });

    it("says when the added exams could not be loaded", async () => {
      server.fail("server", "GET");
      await show();
      expect(screen.getByRole("alert")).toHaveTextContent("Could not load the exams you added");
    });

    it("ends the session when the server no longer accepts the token while loading", async () => {
      const ended = vi.fn();
      server.fail("unauthorized", "GET");
      await show(response(), "2027-03-16", NOW, ended);
      expect(ended).toHaveBeenCalledTimes(1);
    });

    it("ends the session when a save is refused with 401", async () => {
      const user = userEvent.setup();
      const ended = vi.fn();
      await show(response(), "2027-03-16", NOW, ended);
      await fillQuiz(user);
      server.fail("unauthorized", "PUT");
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      await waitFor(() => expect(ended).toHaveBeenCalledTimes(1));
    });

    it("ends the session when a delete is refused with 401", async () => {
      const user = userEvent.setup();
      const ended = vi.fn();
      server.seed([mine]);
      await show(response(), "2027-03-16", NOW, ended);
      server.fail("unauthorized", "DELETE");
      await user.click(within(document.getElementById("day-2027-03-20")!).getByRole("button", { name: "Edit Make-up quiz" }));
      await user.click(within(screen.getByRole("dialog")).getByRole("button", { name: "Delete" }));
      await user.click(screen.getByRole("button", { name: "Confirm delete" }));
      await waitFor(() => expect(ended).toHaveBeenCalledTimes(1));
    });
  });

});

describe("ExamsPage list", () => {
  const spread = () =>
    response({
      exams: [
        exam({ course_id: "01000001", name_en: "Alpha", exam_date: "2027-03-15" }),
        exam({ course_id: "01000002", name_en: "Beta", exam_date: "2027-03-17" }),
      ],
    });

  it("names the exam it overlaps, and counts several", async () => {
    await show(
      response({
        exams: [
          exam({ course_id: "01000001", name_en: "Alpha", start_time: "09:00:00", end_time: "12:00:00" }),
          exam({ course_id: "01000002", name_en: "Beta", start_time: "10:00:00", end_time: "12:00:00" }),
          exam({ course_id: "01000003", name_en: "Gamma", start_time: "11:00:00", end_time: "13:00:00" }),
        ],
      }),
    );
    expect(screen.getAllByText("Overlaps 2 other exams")).toHaveLength(3);
  });

  it("marks today's day with a Today pill", async () => {
    await show(response({ exams: [exam({ exam_date: "2027-03-16" })] }));
    expect(within(document.getElementById("day-2027-03-16")!).getByText("Today")).toBeInTheDocument();
  });

  it("tucks days that already passed away and lets the student bring them back", async () => {
    const user = userEvent.setup();
    await show(spread());
    expect(document.getElementById("day-2027-03-15")).toBeNull();
    expect(document.getElementById("day-2027-03-17")).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "Show 1 past day" }));
    expect(document.getElementById("day-2027-03-15")).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "Hide past days" }));
    await waitFor(() => expect(document.getElementById("day-2027-03-15")).toBeNull());
  });

  it("shows every day when the whole exam period is over", async () => {
    await show(spread(), "2027-04-01");
    expect(document.getElementById("day-2027-03-15")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /past day/ })).not.toBeInTheDocument();
  });

  it("leaves out the key and the add hint when the calendar has nothing to explain and no day left to add to", async () => {
    await show(spread(), "2027-04-01");
    const group = screen.getByRole("group", { name: "Calendar of your exam weeks" });
    expect(within(group).queryByText("Key:")).not.toBeInTheDocument();
    expect(within(group).queryByText("Tap an empty day to add an exam")).not.toBeInTheDocument();
  });

  it("shows the add hint without a key when only the hint applies", async () => {
    await show(spread(), "2027-03-10");
    const group = screen.getByRole("group", { name: "Calendar of your exam weeks" });
    expect(within(group).queryByText("Key:")).not.toBeInTheDocument();
    expect(within(group).getByText("Tap an empty day to add an exam")).toBeInTheDocument();
  });

  it("opens an earlier day when it is picked on the calendar", async () => {
    const user = userEvent.setup();
    await show(spread());
    const group = screen.getByRole("group", { name: "Calendar of your exam weeks" });
    await user.click(within(group).getByRole("link", { name: /15 March 2027/ }));
    expect(document.getElementById("day-2027-03-15")).not.toBeNull();
  });
});

describe("ExamsPage add exam overlay", () => {
  const one = () => response({ exams: [], missing: [missing({ name_en: "Thai for Communication", course_id: "01005101", course_suffix: "67" })] });

  it("opens over the page instead of inside the list", async () => {
    const user = userEvent.setup();
    await show(one());
    await user.click(screen.getByRole("button", { name: /Add date and time: 01005101-67/ }));
    const dialog = screen.getByRole("dialog", { name: "Add an exam" });
    expect(document.getElementById("missing")).not.toContainElement(dialog);
  });

  it("closes with Cancel and keeps what was on the page", async () => {
    const user = userEvent.setup();
    await show(one());
    await user.click(screen.getByRole("button", { name: /Add date and time: 01005101-67/ }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Thai for Communication")).toBeInTheDocument();
    expect(server.list()).toHaveLength(0);
  });

  it("closes with the close button", async () => {
    const user = userEvent.setup();
    await show(one());
    await user.click(screen.getByRole("button", { name: "Add an exam" }));
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("closes when the backdrop is tapped, even with something typed", async () => {
    const user = userEvent.setup();
    await show(one());
    await user.click(screen.getByRole("button", { name: "Add an exam" }));
    await user.selectOptions(screen.getByLabelText("Course"), "");
    await user.type(screen.getByLabelText(/Course or exam name/), "Q");
    await tapOutside(user);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("keeps what was typed when the overlay is dismissed, and offers it again", async () => {
    const user = userEvent.setup();
    await show(one());
    await user.click(screen.getByRole("button", { name: "Add an exam" }));
    await user.selectOptions(screen.getByLabelText("Course"), "");
    await user.type(screen.getByLabelText(/Course or exam name/), "Quiz");
    await tapOutside(user);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await user.click(screen.getByRole("button", { name: "Add an exam" }));
    expect(screen.getByLabelText(/Course or exam name/)).toHaveValue("Quiz");
  });

  it("shows an earlier day when the saved date is in the past", async () => {
    const user = userEvent.setup();
    await show(one());
    await user.click(screen.getByRole("button", { name: /Add date and time: 01005101-67/ }));
    await pickDate(user, "2027-03-15");
    await user.click(screen.getByRole("button", { name: "09:00–11:00" }));
    await user.click(screen.getByRole("button", { name: "Add exam" }));
    expect(document.getElementById("day-2027-03-15")).not.toBeNull();
  });
});

describe("ExamsPage versions", () => {
  const versions = () =>
    response({
      exams: [
        exam({ document_id: 1, room: "OLD 1", exam_date: "2027-03-16" }),
        exam({ document_id: 2, room: "NEW 2", exam_date: "2027-03-17" }),
      ],
      documents: [
        doc({ id: 1, is_latest: false, fetched_at: "2027-03-01T10:00:00Z" }),
        doc({ id: 2, is_latest: true, fetched_at: "2027-03-10T10:00:00Z" }),
      ],
      missing: [],
    });

  it("shows the newest version first", async () => {
    await show(versions());
    expect(screen.getAllByText("NEW 2").length).toBeGreaterThan(0);
    expect(screen.queryAllByText("OLD 1")).toHaveLength(0);
  });

  it("lets the student switch to an older version and says it is older", async () => {
    await show(versions());
    await openDetails();
    await userEvent.selectOptions(screen.getByLabelText("Registrar"), "1");
    expect(screen.getAllByText("OLD 1").length).toBeGreaterThan(0);
    expect(screen.queryAllByText("NEW 2")).toHaveLength(0);
    expect(screen.getByText("Older version: Registrar")).toBeInTheDocument();
  });

  it("tells two versions fetched on the same day apart by their time in Bangkok", async () => {
    await show(
      response({
        exams: [exam({ document_id: 2, room: "NEW 2" })],
        documents: [
          doc({ id: 1, is_latest: false, fetched_at: "2027-03-10T02:00:00Z" }),
          doc({ id: 2, is_latest: true, fetched_at: "2027-03-10T08:00:00Z" }),
        ],
      }),
    );
    await openDetails();
    const labels = within(screen.getByLabelText("Registrar")).getAllByRole("option").map((option) => option.textContent);
    expect(labels[0]).toContain("10 Mar, 09:00");
    expect(labels[1]).toContain("10 Mar, 15:00");
  });

  it("goes back to the newest version and clears the notice", async () => {
    await show(versions());
    await openDetails();
    await userEvent.selectOptions(screen.getByLabelText("Registrar"), "1");
    await userEvent.selectOptions(screen.getByLabelText("Registrar"), "2");
    expect(screen.getAllByText("NEW 2").length).toBeGreaterThan(0);
    expect(screen.queryByText("Older version: Registrar")).not.toBeInTheDocument();
  });

  it("lists only the course that no selected version has", async () => {
    await show(
      response({
        exams: [exam({ document_id: 2, room: "NEW 2" })],
        documents: [
          doc({ id: 1, is_latest: false }),
          doc({ id: 2, is_latest: true }),
        ],
        missing: [missing({ document_id: 1, name_en: "Only in the new one" })],
      }),
    );
    expect(screen.queryByText("Only in the new one")).not.toBeInTheDocument();
    await openDetails();
    await userEvent.selectOptions(screen.getByLabelText("Registrar"), "1");
    expect(screen.getByText("Only in the new one")).toBeInTheDocument();
  });

  it("shows a plain line, not a dropdown, when a publisher has one version", async () => {
    await show();
    expect(screen.queryByLabelText("Registrar")).not.toBeInTheDocument();
  });

  it("exports the version the student is looking at", async () => {
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(new Response("BEGIN:VCALENDAR", { status: 200 })),
    );
    server = installFakeOwnServer({ fallback: fetchMock });
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: vi.fn() }));
    await show(versions());
    await openDetails();
    await userEvent.selectOptions(screen.getByLabelText("Registrar"), "1");
    await userEvent.click(screen.getAllByRole("button", { name: "Add to calendar (.ics)" })[0]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.events.map((event: { location: string }) => event.location)).toEqual(["OLD 1"]);
  });
});

describe("ExamsPage calendar download", () => {
  function stubDownload(reply: () => Promise<Response>) {
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(reply);
    server = installFakeOwnServer({ fallback: fetchMock });
    const create = vi.fn(() => "blob:test");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() }));
    return { fetchMock, create };
  }

  it("sends what is on screen and saves the file", async () => {
    const { fetchMock, create } = stubDownload(() => Promise.resolve(new Response("BEGIN:VCALENDAR", { status: 200 })));
    await show();
    await userEvent.click(screen.getAllByRole("button", { name: "Add to calendar (.ics)" })[0]);
    await waitFor(() => expect(create).toHaveBeenCalled());
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.name).toBe("Final exams 2569/2");
    expect(body.events).toHaveLength(1);
    expect(body.events[0].summary).toBe("01419211-67 Calculus I (Final)");
  });

  it("says so when the file could not be made", async () => {
    stubDownload(() => Promise.resolve(new Response("{}", { status: 500 })));
    await show();
    await userEvent.click(screen.getAllByRole("button", { name: "Add to calendar (.ics)" })[0]);
    expect((await screen.findAllByRole("alert")).some((node) => node.textContent?.includes("Could not create the calendar file"))).toBe(true);
  });

  it("is switched off when there is nothing to add", async () => {
    await show(response({ exams: [], documents: [] }));
    for (const button of screen.getAllByRole("button", { name: "Add to calendar (.ics)" })) expect(button).toBeDisabled();
  });
});
