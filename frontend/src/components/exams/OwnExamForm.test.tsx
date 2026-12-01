import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { OwnExamForm } from "./OwnExamForm";

function setup(props: Partial<React.ComponentProps<typeof OwnExamForm>> = {}) {
  const onSave = vi.fn();
  const onCancel = vi.fn();
  render(<OwnExamForm defaultType="final" onSave={onSave} onCancel={onCancel} {...props} />);
  return { onSave, onCancel, user: userEvent.setup() };
}

async function fill(user: ReturnType<typeof userEvent.setup>, values: { title?: string; date?: string; start?: string; end?: string; room?: string }) {
  if (values.title) await user.type(screen.getByLabelText(/Course or exam name/), values.title);
  if (values.date) await user.type(screen.getByLabelText("Date"), values.date);
  if (values.start) await user.type(screen.getByLabelText("Starts"), values.start);
  if (values.end) await user.type(screen.getByLabelText("Ends"), values.end);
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

  it("cancels without saving", async () => {
    const { onSave, onCancel, user } = setup();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    expect(onCancel).toHaveBeenCalled();
    expect(onSave).not.toHaveBeenCalled();
  });
});
