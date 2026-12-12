import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { OWNER, pickDate, pickTime } from "@/test/own";
import { groupExams } from "@/lib/exams";
import { loadDraft } from "@/lib/ownDraft";
import { OwnApiError } from "@/lib/ownApi";
import { exam } from "@/test/factories";
import type { CourseChoice } from "@/lib/own";
import { OwnExamForm } from "./OwnExamForm";

const STATS: CourseChoice = { courseId: "01101371", suffix: "67", code: "01101371-67", title: "Statistics", examType: "midterm" };
const THAI: CourseChoice = { courseId: "01005101", suffix: "67", code: "01005101-67", title: "Thai for Communication", examType: "midterm" };
const PHYSICS: CourseChoice = { courseId: "01420111", suffix: "67", code: "01420111-67", title: "Physics I", examType: "final" };

function setup(props: Partial<React.ComponentProps<typeof OwnExamForm>> = {}) {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  const view = render(
    <OwnExamForm owner={OWNER} choices={[]} defaultType="final" today="2027-03-16" monthHint="2027-03-15" onSave={onSave} onCancel={onCancel} {...props} />,
  );
  return { onSave, onCancel, user: userEvent.setup(), unmount: view.unmount };
}

async function fill(user: ReturnType<typeof userEvent.setup>, values: { title?: string; date?: string; start?: string; end?: string; room?: string }) {
  if (values.title) await user.type(screen.getByLabelText(/Course or exam name/), values.title);
  if (values.date) await pickDate(user, values.date);
  if (values.start) await pickTime(user, "Starts", values.start);
  if (values.end) await pickTime(user, "Ends", values.end);
  if (values.room) await user.type(screen.getByLabelText(/Room/), values.room);
}

describe("OwnExamForm", () => {
  it("saves a complete exam with the chosen schedule", async () => {
    const { onSave, user } = setup();
    await fill(user, { title: "  Make-up quiz ", date: "2027-03-20", start: "09:00", end: "10:30", room: " LH 1 " });
    await user.click(screen.getByRole("radio", { name: "Midterm" }));
    await user.click(screen.getByRole("button", { name: "Add exam" }));
    expect(onSave).toHaveBeenCalledWith({
      examType: "midterm",
      title: "Make-up quiz",
      code: "",
      date: "2027-03-20",
      start: "09:00",
      end: "10:30",
      room: "LH 1",
      note: "",
    });
  });

  it("starts on the schedule that is open", () => {
    setup({ defaultType: "midterm" });
    expect(screen.getByRole("radio", { name: "Midterm" })).toBeChecked();
  });

  it("does not save without the required fields and says which are missing", async () => {
    const { onSave, user } = setup();
    await user.click(screen.getByRole("button", { name: "Add exam" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getAllByText("Please fill this in.")).toHaveLength(4);
  });

  it("puts the cursor on the first field that needs attention", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Add exam" }));
    expect(screen.getByLabelText(/Course or exam name/)).toHaveFocus();
  });

  it("links each error to its field for screen readers", async () => {
    const { user } = setup();
    await user.click(screen.getByRole("button", { name: "Add exam" }));
    const title = screen.getByLabelText(/Course or exam name/);
    expect(title).toHaveAttribute("aria-invalid", "true");
    expect(document.getElementById(title.getAttribute("aria-describedby")!)).toHaveTextContent("Please fill this in.");
  });

  it("refuses an end that is not after the start", async () => {
    const { onSave, user } = setup();
    await fill(user, { title: "Quiz", date: "2027-03-20", start: "10:00", end: "09:00" });
    await user.click(screen.getByRole("button", { name: "Add exam" }));
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.getByText("The end must be after the start.")).toBeInTheDocument();
  });

  it("says where the exam is stored", () => {
    setup();
    expect(screen.getByText(/Shows up on any device you log in from/)).toBeInTheDocument();
  });

  describe("while the server answers", () => {
    async function submitWith(onSave: (draft: unknown) => Promise<void>) {
      const view = setup({ onSave });
      await fill(view.user, { title: "Quiz", date: "2027-03-20", start: "09:00", end: "10:00" });
      await view.user.click(screen.getByRole("button", { name: "Add exam" }));
      return view;
    }

    it("shows a busy button that cannot be pressed twice, and keeps the draft until it is saved", async () => {
      let finish: () => void = () => {};
      const onSave = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
      await submitWith(onSave);
      const busy = screen.getByRole("button", { name: "Saving…" });
      expect(busy).toBeDisabled();
      expect(busy).toHaveAttribute("aria-busy", "true");
      expect(loadDraft(OWNER)).not.toBeNull();
      finish();
      await waitFor(() => expect(loadDraft(OWNER)).toBeNull());
      expect(screen.getByRole("button", { name: "Add exam" })).toBeEnabled();
      expect(onSave).toHaveBeenCalledTimes(1);
    });

    it("says it could not save, keeps what was typed and lets the student try again", async () => {
      const onSave = vi.fn().mockRejectedValueOnce(new OwnApiError("network")).mockResolvedValue(undefined);
      const { user } = await submitWith(onSave);
      expect(await screen.findByRole("alert")).toHaveTextContent("Could not save. Check your connection and try again.");
      expect(screen.getByLabelText(/Course or exam name/)).toHaveValue("Quiz");
      expect(loadDraft(OWNER)).not.toBeNull();
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
      expect(onSave).toHaveBeenCalledTimes(2);
    });

    it("explains the limit of 200 when the server says too_many", async () => {
      await submitWith(vi.fn().mockRejectedValue(new OwnApiError("too_many")));
      expect(await screen.findByRole("alert")).toHaveTextContent("You have reached the limit of 200 added exams. Delete some first.");
    });
  });

  it("fills in an exam being edited and saves the changes", async () => {
    const initial = { id: "a1", term: "2569/2", examType: "final" as const, title: "Quiz", code: "", date: "2027-03-20", start: "09:00", end: "10:00", room: "", note: "" };
    const { onSave, user } = setup({ initial });
    expect(screen.getByLabelText(/Course or exam name/)).toHaveValue("Quiz");
    expect(screen.getByRole("button", { name: "Starts" })).toHaveTextContent("09:00");
    await user.type(screen.getByLabelText(/Room/), "A1");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ title: "Quiz", room: "A1" }));
  });

  it("shows the linked course of an exam being edited, without a name field", () => {
    const initial = {
      id: "a1", term: "2569/2", examType: "midterm" as const, title: "Statistics", code: "01101371-67", date: "2027-03-20",
      start: "09:00", end: "10:00", room: "", note: "", courseId: "01101371", suffix: "67",
    };
    setup({ initial });
    expect(screen.getByText("01101371-67")).toBeInTheDocument();
    expect(screen.queryByLabelText(/Course or exam name/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Course")).not.toBeInTheDocument();
  });

  it("does not link a manual exam to any course", async () => {
    const { onSave, user } = setup();
    await fill(user, { title: "Quiz", date: "2027-03-20", start: "09:00", end: "10:00" });
    await user.click(screen.getByRole("button", { name: "Add exam" }));
    expect(onSave.mock.calls[0][0]).not.toHaveProperty("courseId");
  });

  describe("courses without an exam date", () => {
    it("offers them in a list with typing it yourself last, starting on the first course", () => {
      setup({ choices: [STATS, THAI, PHYSICS], defaultType: "midterm" });
      const options = screen.getAllByRole("option").map((option) => option.textContent);
      expect(options).toEqual(["01101371-67 · Statistics", "01005101-67 · Thai for Communication", "Another exam (type it yourself)"]);
      expect(screen.getByLabelText("Course")).toHaveValue("01101371-67");
      expect(screen.queryByLabelText(/Course or exam name/)).not.toBeInTheDocument();
    });

    it("does not show the list when no course of that schedule is waiting for a date", () => {
      setup({ choices: [STATS], defaultType: "final" });
      expect(screen.queryByLabelText("Course")).not.toBeInTheDocument();
      expect(screen.getByLabelText(/Course or exam name/)).toBeInTheDocument();
    });

    it("starts on the course that was tapped, with its schedule still shown as chosen", async () => {
      const { onSave, user } = setup({ choices: [STATS, THAI], preselectCode: "01101371-67", defaultType: "midterm" });
      expect(screen.getByLabelText("Course")).toHaveValue("01101371-67");
      expect(screen.queryByLabelText(/Course or exam name/)).not.toBeInTheDocument();
      expect(screen.getByRole("radio", { name: "Midterm" })).toBeChecked();
      await fill(user, { date: "2027-03-20", start: "13:00", end: "15:00" });
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      expect(onSave).toHaveBeenCalledWith(
        expect.objectContaining({ examType: "midterm", title: "Statistics", code: "01101371-67", courseId: "01101371", suffix: "67" }),
      );
    });

    it("switches to another course or back to typing it yourself", async () => {
      const { user } = setup({ choices: [STATS, THAI], preselectCode: "01101371-67", defaultType: "midterm" });
      await user.selectOptions(screen.getByLabelText("Course"), "01005101-67");
      expect(screen.queryByLabelText(/Course or exam name/)).not.toBeInTheDocument();
      await user.selectOptions(screen.getByLabelText("Course"), "");
      expect(screen.getByLabelText(/Course or exam name/)).toHaveValue("");
      expect(screen.getByRole("radio", { name: "Midterm" })).toBeChecked();
    });

    it("moves to the first course of the other schedule when the student switches to it", async () => {
      const { onSave, user } = setup({ choices: [STATS, PHYSICS], defaultType: "midterm" });
      await user.click(screen.getByRole("radio", { name: "Final" }));
      const options = screen.getAllByRole("option").map((option) => option.textContent);
      expect(options).toEqual(["01420111-67 · Physics I", "Another exam (type it yourself)"]);
      expect(screen.getByLabelText("Course")).toHaveValue("01420111-67");
      expect(screen.getByRole("radio", { name: "Final" })).toBeChecked();
      await fill(user, { date: "2027-03-20", start: "09:00", end: "11:00" });
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ examType: "final", courseId: "01420111", title: "Physics I" }));
    });

    it("lets go of the picked course when the schedule is changed, and asks for the name by hand", async () => {
      const { user } = setup({ choices: [STATS], preselectCode: "01101371-67", defaultType: "midterm" });
      await user.click(screen.getByRole("radio", { name: "Final" }));
      expect(screen.queryByLabelText("Course")).not.toBeInTheDocument();
      expect(screen.getByLabelText(/Course or exam name/)).toHaveValue("");
      expect(screen.getByLabelText(/Course code/)).toHaveValue("");
    });

    it("keeps what was typed by hand when the schedule is changed, even if the other one has courses", async () => {
      const { user } = setup({ choices: [STATS, PHYSICS], defaultType: "midterm" });
      await user.selectOptions(screen.getByLabelText("Course"), "");
      await user.type(screen.getByLabelText(/Course or exam name/), "Quiz");
      await user.click(screen.getByRole("radio", { name: "Final" }));
      expect(screen.getByLabelText("Course")).toHaveValue("");
      expect(screen.getByLabelText(/Course or exam name/)).toHaveValue("Quiz");
    });

    it("links a typed course code to the matching course without a date", async () => {
      const { onSave, user } = setup({ choices: [STATS], defaultType: "midterm" });
      await user.selectOptions(screen.getByLabelText("Course"), "");
      await user.type(screen.getByLabelText(/Course or exam name/), "Stats quiz");
      await user.type(screen.getByLabelText(/Course code/), "01101371");
      expect(screen.getByText(/Saving moves it out of that list/)).toBeInTheDocument();
      await fill(user, { date: "2027-03-20", start: "09:00", end: "10:00" });
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ title: "Stats quiz", courseId: "01101371", suffix: "67" }));
    });

    it("does not link a code on the other schedule or one that is not waiting", async () => {
      const { onSave, user } = setup({ choices: [STATS], defaultType: "final" });
      await user.type(screen.getByLabelText(/Course or exam name/), "Quiz");
      await user.type(screen.getByLabelText(/Course code/), "01101371");
      expect(screen.queryByText(/leaves that list/)).not.toBeInTheDocument();
      await fill(user, { date: "2027-03-20", start: "09:00", end: "10:00" });
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      expect(onSave.mock.calls[0][0]).not.toHaveProperty("courseId");
    });
  });

  describe("times", () => {
    it("fills both times from a usual slot", async () => {
      const { onSave, user } = setup();
      await fill(user, { title: "Quiz", date: "2027-03-20" });
      await user.click(screen.getByRole("button", { name: "14:30–16:30" }));
      expect(screen.getByRole("button", { name: "Starts" })).toHaveTextContent("14:30");
      expect(screen.getByRole("button", { name: "Ends" })).toHaveTextContent("16:30");
      expect(screen.getByRole("button", { name: "14:30–16:30" })).toHaveAttribute("aria-pressed", "true");
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ start: "14:30", end: "16:30" }));
    });

    it("opens the start at 09:00 and moves the end two hours after it", async () => {
      const { user } = setup();
      await user.click(screen.getByRole("button", { name: "Starts" }));
      expect(screen.getByRole("button", { name: "Starts", hidden: true })).toHaveTextContent("09:00");
      expect(screen.getByRole("button", { name: "Ends", hidden: true })).toHaveTextContent("11:00");
    });

    it("keeps the end following the start until the student sets the end", async () => {
      const { user } = setup();
      await pickTime(user, "Starts", "10:30");
      expect(screen.getByRole("button", { name: "Ends" })).toHaveTextContent("12:30");
      await pickTime(user, "Ends", "15:00");
      await pickTime(user, "Starts", "08:00");
      expect(screen.getByRole("button", { name: "Ends" })).toHaveTextContent("15:00");
    });

    it("sets both times in one overlay and returns to the form", async () => {
      const { user } = setup();
      await user.click(screen.getByRole("button", { name: "Starts" }));
      expect(screen.getAllByRole("listbox", { name: "Hour" })).toHaveLength(1);
      await user.click(screen.getByRole("button", { name: /^Ends\s?\d/ }));
      expect(screen.getAllByRole("listbox", { name: "Hour" })).toHaveLength(1);
      await user.click(screen.getByRole("button", { name: "Done" }));
      await waitFor(() => expect(screen.queryByRole("listbox")).not.toBeInTheDocument());
      expect(screen.getByRole("button", { name: "Starts" })).toHaveAttribute("aria-expanded", "false");
    });
  });

  it("tells the page when something has been typed, and when it has not", async () => {
    const onDirty = vi.fn();
    const { user } = setup({ onDirty });
    expect(onDirty).toHaveBeenLastCalledWith(false);
    await user.type(screen.getByLabelText(/Course or exam name/), "Q");
    expect(onDirty).toHaveBeenLastCalledWith(true);
    await user.clear(screen.getByLabelText(/Course or exam name/));
    expect(onDirty).toHaveBeenLastCalledWith(false);
  });

  it("clears the busy signal when the form goes away", async () => {
    const onDirty = vi.fn();
    const { user, unmount } = setup({ onDirty });
    await user.type(screen.getByLabelText(/Course or exam name/), "Q");
    unmount();
    expect(onDirty).toHaveBeenLastCalledWith(false);
  });

  it("cancels without saving", async () => {
    const { onSave, onCancel, user } = setup();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });

  describe("unsaved draft", () => {
    it("is kept while the student types, so closing the overlay loses nothing", async () => {
      const { user } = setup();
      await user.type(screen.getByLabelText(/Course or exam name/), "Quiz");
      expect(loadDraft(OWNER)?.draft.title).toBe("Quiz");
    });

    it("comes back the next time the form opens, with a way to start over", async () => {
      const first = setup();
      await first.user.type(screen.getByLabelText(/Course or exam name/), "Quiz");
      first.unmount();
      const onStartOver = vi.fn();
      const second = setup({ onStartOver });
      expect(screen.getByLabelText(/Course or exam name/)).toHaveValue("Quiz");
      expect(screen.getByText("Your unsaved exam was brought back.")).toBeInTheDocument();
      await second.user.click(screen.getByRole("button", { name: "Start over" }));
      expect(onStartOver).toHaveBeenCalled();
      expect(loadDraft(OWNER)).toBeNull();
    });

    it("is not offered when a specific course was tapped or an exam is being edited", async () => {
      const first = setup();
      await first.user.type(screen.getByLabelText(/Course or exam name/), "Quiz");
      first.unmount();
      setup({ choices: [STATS], preselectCode: "01101371-67", defaultType: "midterm" });
      expect(screen.queryByText("Your unsaved exam was brought back.")).not.toBeInTheDocument();
    });

    it("is dropped when the student cancels on purpose", async () => {
      const { user } = setup();
      await user.type(screen.getByLabelText(/Course or exam name/), "Quiz");
      await user.click(screen.getByRole("button", { name: "Cancel" }));
      expect(loadDraft(OWNER)).toBeNull();
    });

    it("is dropped once the exam is saved", async () => {
      const { user } = setup();
      await fill(user, { title: "Quiz", date: "2027-03-20", start: "09:00", end: "10:00" });
      await user.click(screen.getByRole("button", { name: "Add exam" }));
      expect(loadDraft(OWNER)).toBeNull();
    });
  });

  describe("what is already scheduled", () => {
    const booked = groupExams([exam({ course_id: "01000001", exam_date: "2027-03-17", start_time: "09:00:00", end_time: "11:00:00" })]);
    const scheduled = { midterm: [], final: booked };

    it("says what is already on the chosen day", async () => {
      const { user } = setup({ scheduled });
      await pickDate(user, "2027-03-17");
      expect(screen.getByText("Already on 17 Mar: Calculus I 09:00–11:00.")).toBeInTheDocument();
    });

    it("says nothing for a free day", async () => {
      const { user } = setup({ scheduled });
      await pickDate(user, "2027-03-20");
      expect(screen.queryByText(/Already on/)).not.toBeInTheDocument();
    });

    it("marks days that already have an exam in the date picker", async () => {
      const { user } = setup({ scheduled });
      await user.click(screen.getByRole("button", { name: /^Date/ }));
      expect(screen.getByRole("button", { name: "Wednesday, 17 March 2027, 1 exam" })).toBeInTheDocument();
      expect(screen.getByRole("button", { name: "Thursday, 18 March 2027" })).toBeInTheDocument();
    });

    it("warns while the time is chosen, before saving, when it overlaps", async () => {
      const { user } = setup({ scheduled });
      await fill(user, { title: "Quiz", date: "2027-03-17", start: "10:00", end: "12:00" });
      expect(screen.getByRole("status")).toHaveTextContent("This overlaps Calculus I 09:00–11:00.");
    });

    it("does not warn for a time that fits around it", async () => {
      const { user } = setup({ scheduled });
      await fill(user, { title: "Quiz", date: "2027-03-17", start: "12:00", end: "14:00" });
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });

    it("only compares with the schedule that was chosen", async () => {
      const { user } = setup({ scheduled, defaultType: "midterm" });
      await fill(user, { title: "Quiz", date: "2027-03-17", start: "10:00", end: "12:00" });
      expect(screen.queryByRole("status")).not.toBeInTheDocument();
    });
  });
});
