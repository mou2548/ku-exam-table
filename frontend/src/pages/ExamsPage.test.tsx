import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { document as doc, exam, missing, response } from "@/test/factories";
import { saveOwnExams, loadOwnExams } from "@/lib/own";
import { saveSession } from "@/lib/session";
import { OWNER, pickDate, pickTime, tapOutside } from "@/test/own";
import { ExamsPage } from "./ExamsPage";

const NOW = Date.parse("2027-03-16T10:00:00Z");

async function openDetails() {
  await userEvent.click(screen.getByRole("button", { name: "Details" }));
}

function show(data = response(), today = "2027-03-16", now = NOW) {
  const session = saveSession(data, now);
  return render(<ExamsPage session={session} today={today} />);
}

describe("ExamsPage", () => {
  it("shows the date, time and room of an exam", () => {
    show();
    const day = document.getElementById("day-2027-03-17")!;
    expect(within(day).getByText("09:00")).toBeInTheDocument();
    expect(within(day).getByText("LH 1 - 331")).toBeInTheDocument();
    expect(within(day).getByText("01419211-67")).toBeInTheDocument();
    expect(within(day).getByText("Calculus I")).toBeInTheDocument();
  });

  it("names the next exam above the calendar", () => {
    show(response({ exams: [exam({ exam_date: "2027-03-15" }), exam({ course_id: "01000002", exam_date: "2027-03-18", name_en: "Chemistry" })] }));
    expect(screen.getByText(/Next:/).closest("a")).toHaveTextContent("Chemistry");
  });

  it("marks two exams that overlap, in the status row and on both rows", () => {
    show(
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

  it("does not count an overlap that is already in the past", () => {
    show(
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

  it("shows both rooms of one exam as a single row that needs a check", () => {
    show(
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

  it("flags an exam the schedule could not verify", () => {
    show(response({ exams: [exam({ check_again: true })] }));
    expect(screen.getByText(/Could not confirm/)).toBeInTheDocument();
  });

  it("says plainly when an exam has no room", () => {
    show(response({ exams: [exam({ room: null, dept_run: true })] }));
    expect(screen.getByText("No room listed")).toBeInTheDocument();
    expect(screen.getByText("Held by the department")).toBeInTheDocument();
  });

  it("says once which PDF is a draft, not on every row", () => {
    show(response({ documents: [doc({ is_draft: true })] }));
    expect(screen.getAllByText("Draft: Registrar")).toHaveLength(1);
    expect(screen.queryByText("Draft PDF")).not.toBeInTheDocument();
  });

  it("warns under the next exam and under the calendar button when the dates come from a draft", () => {
    show(response({ documents: [doc({ is_draft: true })] }));
    expect(screen.getByText("Draft PDF: this date may change.")).toBeInTheDocument();
    expect(screen.getAllByText(/Some dates come from a draft PDF/).length).toBeGreaterThan(0);
  });

  it("says all clear for a published PDF with nothing to check", () => {
    show();
    expect(screen.queryByText(/^Draft/)).not.toBeInTheDocument();
    expect(screen.getByText("All clear")).toBeInTheDocument();
  });

  it("lists courses without an exam, separating the unverified ones", () => {
    show(response({ missing: [missing({ needs_check: true, course_id: "01000009", name_en: "Doubtful" }), missing()] }));
    const panel = document.getElementById("missing")!;
    expect(within(panel).getByText("Doubtful")).toBeInTheDocument();
    expect(within(panel).getByText(/Could not confirm/)).toBeInTheDocument();
    expect(within(panel).getByText("Not listed yet")).toBeInTheDocument();
  });

  it("opens on the exam type that still has an exam ahead", () => {
    show(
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

  it("says the schedule is not published when no document exists for the type", () => {
    show(response({ exams: [], documents: [] }));
    expect(screen.getByText(/has not been published yet/)).toBeInTheDocument();
  });

  it("says nothing matched when a schedule exists but none of the courses is in it", () => {
    show(response({ exams: [] }));
    expect(screen.getByText(/You have no .* exams/)).toBeInTheDocument();
  });

  it("links every calendar day that has an exam to its entry in the list", () => {
    show();
    const group = screen.getByRole("group", { name: "Calendar of your exam weeks" });
    const link = within(group).getByRole("link");
    expect(link).toHaveAttribute("href", "#day-2027-03-17");
    expect(document.getElementById("day-2027-03-17")).not.toBeNull();
  });

  it("shows no session countdown or warning, even in the last minutes", () => {
    const session = saveSession(response(), NOW);
    render(<ExamsPage session={session} today="2027-03-16" />);
    expect(screen.queryByText(/Signed in until/)).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  describe("your own exams", () => {
    const mine = { id: "a1", term: "2569/2", examType: "final" as const, title: "Make-up quiz", code: "", date: "2027-03-20", start: "09:00", end: "10:00", room: "A1", note: "Bring ID" };

    it("offers to add an exam", () => {
      show();
      expect(screen.getByRole("button", { name: "Add an exam" })).toBeInTheDocument();
    });

    it("adds an exam to the list and the calendar, and keeps it in the browser", async () => {
      const user = userEvent.setup();
      show();
      await user.click(screen.getByRole("button", { name: "Add an exam" }));
      expect(screen.getByRole("dialog", { name: "Add an exam" })).toBeInTheDocument();
      await user.type(screen.getByLabelText(/Course or exam name/), "Make-up quiz");
      await pickDate(user, "2027-03-20");
      await pickTime(user, "Starts", "09:00");
      await pickTime(user, "Ends", "10:00");
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      const day = document.getElementById("day-2027-03-20")!;
      expect(within(day).getByText("Make-up quiz")).toBeInTheDocument();
      expect(within(day).getByText("Added by you")).toBeInTheDocument();
      expect(loadOwnExams(OWNER)).toHaveLength(1);
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    });

    it("offers to add a date to a course that has no exam, then moves it into the list", async () => {
      const user = userEvent.setup();
      show(response({ missing: [missing({ name_en: "Thai for Communication", course_id: "01005101", course_suffix: "67" })] }));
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
      expect(loadOwnExams(OWNER)[0]).toMatchObject({ courseId: "01005101", suffix: "67", examType: "final" });
    });

    it("starts on the first course without a date when adding from the top button", async () => {
      const user = userEvent.setup();
      show(response({ missing: [missing({ name_en: "Thai for Communication", course_id: "01005101", course_suffix: "67" })] }));
      await user.click(screen.getByRole("button", { name: "Add an exam" }));
      expect(screen.getByLabelText("Course")).toHaveValue("01005101-67");
      await pickDate(user, "2027-03-20");
      await user.click(screen.getByRole("button", { name: "09:00–11:00" }));
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      expect(document.getElementById("missing")).toBeNull();
      expect(loadOwnExams(OWNER)[0]).toMatchObject({ courseId: "01005101", suffix: "67" });
    });

    it("moves a course out of the list when its code is typed by hand", async () => {
      const user = userEvent.setup();
      show(response({ missing: [missing({ name_en: "Thai for Communication", course_id: "01005101", course_suffix: "67" })] }));
      await user.click(screen.getByRole("button", { name: "Add an exam" }));
      await user.selectOptions(screen.getByLabelText("Course"), "");
      await user.type(screen.getByLabelText(/Course or exam name/), "Thai quiz");
      await user.type(screen.getByLabelText(/Course code/), "01005101-67");
      await pickDate(user, "2027-03-20");
      await user.click(screen.getByRole("button", { name: "09:00–11:00" }));
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      expect(document.getElementById("missing")).toBeNull();
    });

    it("keeps a course in the missing list until its date is added", () => {
      saveOwnExams(OWNER, [{ ...mine, courseId: "01005101", suffix: "67" }]);
      show(response({ missing: [missing({ course_id: "01005101", course_suffix: "67" }), missing({ course_id: "01005999", course_suffix: "67", name_en: "Other course" })] }));
      expect(screen.getByText("Other course")).toBeInTheDocument();
      expect(within(document.getElementById("missing")!).queryByText("Thai for Communication")).not.toBeInTheDocument();
    });

    it("shows a saved exam of this term with its room and note", () => {
      saveOwnExams(OWNER, [mine]);
      show();
      const day = document.getElementById("day-2027-03-20")!;
      expect(within(day).getByText("A1")).toBeInTheDocument();
      expect(within(day).getByText("Bring ID")).toBeInTheDocument();
    });

    it("does not show an exam saved for another term", () => {
      saveOwnExams(OWNER, [{ ...mine, term: "2569/1" }]);
      show();
      expect(screen.queryByText("Make-up quiz")).not.toBeInTheDocument();
    });

    it("shows it on the schedule it belongs to", () => {
      saveOwnExams(OWNER, [{ ...mine, examType: "midterm", date: "2027-01-12" }]);
      show();
      expect(screen.queryByText("Make-up quiz")).not.toBeInTheDocument();
    });

    it("counts a clash between one of yours and an official exam", () => {
      saveOwnExams(OWNER, [{ ...mine, date: "2027-03-17", start: "09:30", end: "10:30" }]);
      show();
      expect(screen.getByText("1 overlap")).toBeInTheDocument();
    });

    it("edits one of yours", async () => {
      const user = userEvent.setup();
      saveOwnExams(OWNER, [mine]);
      show();
      await user.click(screen.getByRole("button", { name: "Edit" }));
      expect(screen.getByRole("dialog", { name: "Edit your exam" })).toBeInTheDocument();
      const room = screen.getByLabelText(/Room/);
      await user.clear(room);
      await user.type(room, "B2");
      await user.click(screen.getByRole("button", { name: "Save changes" }));
      expect(loadOwnExams(OWNER)[0].room).toBe("B2");
    });

    it("deletes one of yours only after a second press", async () => {
      const user = userEvent.setup();
      saveOwnExams(OWNER, [mine]);
      show();
      await user.click(screen.getByRole("button", { name: "Delete" }));
      expect(loadOwnExams(OWNER)).toHaveLength(1);
      await user.click(screen.getByRole("button", { name: "Confirm delete" }));
      expect(loadOwnExams(OWNER)).toHaveLength(0);
    });

    it("removes all of yours after a confirmation", async () => {
      const user = userEvent.setup();
      saveOwnExams(OWNER, [mine, { ...mine, id: "b2", title: "Second" }]);
      show();
      expect(screen.getByText("2 exams added by you")).toBeInTheDocument();
      await user.click(screen.getByRole("button", { name: "Remove all mine" }));
      expect(loadOwnExams(OWNER)).toHaveLength(2);
      await user.click(screen.getByRole("button", { name: "Confirm: remove all" }));
      expect(loadOwnExams(OWNER)).toHaveLength(0);
    });

    it("keeps yours when the saved schedule is cleared at logout", () => {
      saveOwnExams(OWNER, [mine]);
      localStorage.removeItem("exam-session");
      expect(loadOwnExams(OWNER)).toHaveLength(1);
    });

    it("never flags one of yours as needing a check", () => {
      saveOwnExams(OWNER, [mine]);
      show();
      const day = document.getElementById("day-2027-03-20")!;
      expect(within(day).queryByText(/Could not confirm/)).not.toBeInTheDocument();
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

  it("names the exam it overlaps, and counts several", () => {
    show(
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

  it("marks today's day with a Today pill", () => {
    show(response({ exams: [exam({ exam_date: "2027-03-16" })] }));
    expect(within(document.getElementById("day-2027-03-16")!).getByText("Today")).toBeInTheDocument();
  });

  it("tucks days that already passed away and lets the student bring them back", async () => {
    const user = userEvent.setup();
    show(spread());
    expect(document.getElementById("day-2027-03-15")).toBeNull();
    expect(document.getElementById("day-2027-03-17")).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "Show 1 earlier day" }));
    expect(document.getElementById("day-2027-03-15")).not.toBeNull();
    await user.click(screen.getByRole("button", { name: "Hide earlier days" }));
    await waitFor(() => expect(document.getElementById("day-2027-03-15")).toBeNull());
  });

  it("shows every day when the whole exam period is over", () => {
    show(spread(), "2027-04-01");
    expect(document.getElementById("day-2027-03-15")).not.toBeNull();
    expect(screen.queryByRole("button", { name: /earlier day/ })).not.toBeInTheDocument();
  });

  it("opens an earlier day when it is picked on the calendar", async () => {
    const user = userEvent.setup();
    show(spread());
    const group = screen.getByRole("group", { name: "Calendar of your exam weeks" });
    await user.click(within(group).getByRole("link", { name: /15 March 2027/ }));
    expect(document.getElementById("day-2027-03-15")).not.toBeNull();
  });
});

describe("ExamsPage add exam overlay", () => {
  const one = () => response({ exams: [], missing: [missing({ name_en: "Thai for Communication", course_id: "01005101", course_suffix: "67" })] });

  it("opens over the page instead of inside the list", async () => {
    const user = userEvent.setup();
    show(one());
    await user.click(screen.getByRole("button", { name: /Add date and time: 01005101-67/ }));
    const dialog = screen.getByRole("dialog", { name: "Add an exam" });
    expect(document.getElementById("missing")).not.toContainElement(dialog);
  });

  it("closes with Cancel and keeps what was on the page", async () => {
    const user = userEvent.setup();
    show(one());
    await user.click(screen.getByRole("button", { name: /Add date and time: 01005101-67/ }));
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(screen.getByText("Thai for Communication")).toBeInTheDocument();
    expect(loadOwnExams(OWNER)).toHaveLength(0);
  });

  it("closes with the close button", async () => {
    const user = userEvent.setup();
    show(one());
    await user.click(screen.getByRole("button", { name: "Add an exam" }));
    await user.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("closes when the backdrop is tapped, even with something typed", async () => {
    const user = userEvent.setup();
    show(one());
    await user.click(screen.getByRole("button", { name: "Add an exam" }));
    await user.selectOptions(screen.getByLabelText("Course"), "");
    await user.type(screen.getByLabelText(/Course or exam name/), "Q");
    await tapOutside(user);
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
  });

  it("keeps what was typed when the overlay is dismissed, and offers it again", async () => {
    const user = userEvent.setup();
    show(one());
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
    show(one());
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

  it("shows the newest version first", () => {
    show(versions());
    expect(screen.getAllByText("NEW 2").length).toBeGreaterThan(0);
    expect(screen.queryAllByText("OLD 1")).toHaveLength(0);
  });

  it("lets the student switch to an older version and says it is older", async () => {
    show(versions());
    await openDetails();
    await userEvent.selectOptions(screen.getByLabelText("Registrar"), "1");
    expect(screen.getAllByText("OLD 1").length).toBeGreaterThan(0);
    expect(screen.queryAllByText("NEW 2")).toHaveLength(0);
    expect(screen.getByText("Older version: Registrar")).toBeInTheDocument();
  });

  it("tells two versions fetched on the same day apart by their time in Bangkok", async () => {
    show(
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
    show(versions());
    await openDetails();
    await userEvent.selectOptions(screen.getByLabelText("Registrar"), "1");
    await userEvent.selectOptions(screen.getByLabelText("Registrar"), "2");
    expect(screen.getAllByText("NEW 2").length).toBeGreaterThan(0);
    expect(screen.queryByText("Older version: Registrar")).not.toBeInTheDocument();
  });

  it("lists only the course that no selected version has", async () => {
    show(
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

  it("shows a plain line, not a dropdown, when a publisher has one version", () => {
    show();
    expect(screen.queryByLabelText("Registrar")).not.toBeInTheDocument();
  });

  it("exports the version the student is looking at", async () => {
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(new Response("BEGIN:VCALENDAR", { status: 200 })),
    );
    vi.stubGlobal("fetch", fetchMock);
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: vi.fn() }));
    show(versions());
    await openDetails();
    await userEvent.selectOptions(screen.getByLabelText("Registrar"), "1");
    await userEvent.click(screen.getAllByRole("button", { name: "Add to calendar (.ics)" })[0]);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.events.map((event: { location: string }) => event.location)).toEqual(["OLD 1"]);
    vi.unstubAllGlobals();
  });
});

describe("ExamsPage calendar download", () => {
  function stubDownload(reply: () => Promise<Response>) {
    const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>(reply);
    vi.stubGlobal("fetch", fetchMock);
    const create = vi.fn(() => "blob:test");
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: create, revokeObjectURL: vi.fn() }));
    return { fetchMock, create };
  }

  afterEach(() => vi.unstubAllGlobals());

  it("sends what is on screen and saves the file", async () => {
    const { fetchMock, create } = stubDownload(() => Promise.resolve(new Response("BEGIN:VCALENDAR", { status: 200 })));
    show();
    await userEvent.click(screen.getAllByRole("button", { name: "Add to calendar (.ics)" })[0]);
    await waitFor(() => expect(create).toHaveBeenCalled());
    const body = JSON.parse(fetchMock.mock.calls[0][1].body as string);
    expect(body.name).toBe("Final exams 2569/2");
    expect(body.events).toHaveLength(1);
    expect(body.events[0].summary).toBe("01419211-67 Calculus I (Final)");
  });

  it("says so when the file could not be made", async () => {
    stubDownload(() => Promise.resolve(new Response("{}", { status: 500 })));
    show();
    await userEvent.click(screen.getAllByRole("button", { name: "Add to calendar (.ics)" })[0]);
    expect((await screen.findAllByRole("alert")).some((node) => node.textContent?.includes("Could not create the calendar file"))).toBe(true);
  });

  it("is switched off when there is nothing to add", () => {
    show(response({ exams: [], documents: [] }));
    for (const button of screen.getAllByRole("button", { name: "Add to calendar (.ics)" })) expect(button).toBeDisabled();
  });
});
