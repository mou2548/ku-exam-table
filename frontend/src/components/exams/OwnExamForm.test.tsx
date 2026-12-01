import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { OwnExamForm } from "./OwnExamForm";

function setup(props: Partial<React.ComponentProps<typeof OwnExamForm>> = {}) {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  const view = render(<OwnExamForm defaultType="final" today="2027-03-16" monthHint="2027-03-15" lang="en" onSave={onSave} onCancel={onCancel} {...props} />);
  return { onSave, onCancel, user: userEvent.setup(), unmount: view.unmount };
}

const LONG = new Intl.DateTimeFormat("en-GB", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });

async function pickDate(user: ReturnType<typeof userEvent.setup>, iso: string) {
  await user.click(screen.getByRole("button", { name: /^Date/ }));
  await user.click(screen.getByRole("button", { name: LONG.format(new Date(`${iso}T00:00:00Z`)).replace(/^(\w+) /, "$1, ") }));
}

async function fill(user: ReturnType<typeof userEvent.setup>, values: { title?: string; date?: string; start?: string; end?: string; room?: string }) {
  if (values.title) await user.type(screen.getByLabelText(/Course or exam name/), values.title);
  if (values.date) await pickDate(user, values.date);
  if (values.start) await user.type(screen.getByLabelText("Starts"), values.start);
  if (values.end) {
    await user.clear(screen.getByLabelText("Ends"));
    await user.type(screen.getByLabelText("Ends"), values.end);
  }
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
    expect(screen.getAllByText("This is required.")).toHaveLength(4);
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
    expect(document.getElementById(title.getAttribute("aria-describedby")!)).toHaveTextContent("This is required.");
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
    expect(screen.getByText(/Saved only in this browser/)).toBeInTheDocument();
  });

  it("fills in an exam being edited and saves the changes", async () => {
    const initial = { id: "a1", term: "2569/2", examType: "final" as const, title: "Quiz", code: "", date: "2027-03-20", start: "09:00", end: "10:00", room: "", note: "" };
    const { onSave, user } = setup({ initial });
    expect(screen.getByLabelText(/Course or exam name/)).toHaveValue("Quiz");
    await user.type(screen.getByLabelText(/Room/), "A1");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ title: "Quiz", room: "A1" }));
  });

  it("fills in the course and fixes the exam type when the course is picked from the missing list", async () => {
    const prefill = { courseId: "01101371", suffix: "67", code: "01101371-67", title: "Statistics", examType: "midterm" as const };
    const { onSave, user } = setup({ prefill, defaultType: "final" });
    expect(screen.getByText("Statistics")).toBeInTheDocument();
    expect(screen.getByText("01101371-67")).toBeInTheDocument();
    expect(screen.queryByLabelText(/Course or exam name/)).not.toBeInTheDocument();
    expect(screen.queryByRole("radio")).not.toBeInTheDocument();
    await fill(user, { date: "2027-03-20", start: "13:00", end: "15:00" });
    await user.click(screen.getByRole("button", { name: "Add exam" }));
    expect(onSave).toHaveBeenCalledWith(
      expect.objectContaining({ examType: "midterm", title: "Statistics", code: "01101371-67", courseId: "01101371", suffix: "67" }),
    );
  });

  it("does not link a manual exam to any course", async () => {
    const { onSave, user } = setup();
    await fill(user, { title: "Quiz", date: "2027-03-20", start: "09:00", end: "10:00" });
    await user.click(screen.getByRole("button", { name: "Add exam" }));
    expect(onSave.mock.calls[0][0]).not.toHaveProperty("courseId");
  });

  it("fills both times from a usual slot", async () => {
    const { onSave, user } = setup();
    await fill(user, { title: "Quiz", date: "2027-03-20" });
    await user.click(screen.getByRole("button", { name: "14:30–16:30" }));
    expect(screen.getByLabelText("Starts")).toHaveValue("14:30");
    expect(screen.getByLabelText("Ends")).toHaveValue("16:30");
    expect(screen.getByRole("button", { name: "14:30–16:30" })).toHaveAttribute("aria-pressed", "true");
    await user.click(screen.getByRole("button", { name: "Add exam" }));
    expect(onSave).toHaveBeenCalledWith(expect.objectContaining({ start: "14:30", end: "16:30" }));
  });

  it("suggests an end two hours after a start that was just entered", async () => {
    const { user } = setup();
    await user.type(screen.getByLabelText("Starts"), "930");
    await user.tab();
    expect(screen.getByLabelText("Starts")).toHaveValue("09:30");
    expect(screen.getByLabelText("Ends")).toHaveValue("11:30");
  });

  it("does not overwrite an end the student already set", async () => {
    const { user } = setup();
    await user.type(screen.getByLabelText("Ends"), "15:00");
    await user.type(screen.getByLabelText("Starts"), "9");
    await user.tab();
    expect(screen.getByLabelText("Ends")).toHaveValue("15:00");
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
});
