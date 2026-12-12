import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it } from "vitest";
import { exam, response } from "@/test/factories";
import type { OwnExam } from "@/lib/own";
import { saveSession } from "@/lib/session";
import { installFakeOwnServer, type FakeOwnServer } from "@/test/fakeOwnServer";
import { pickTime } from "@/test/own";
import { renderWithClient, settled } from "@/test/renderPage";
import { ExamsPage } from "./ExamsPage";

const NOW = Date.parse("2027-03-16T10:00:00Z");
const TODAY = "2027-03-16";

let server: FakeOwnServer;

beforeEach(() => {
  server = installFakeOwnServer();
});

async function show(data = response()) {
  const session = saveSession(data, NOW);
  const view = renderWithClient(<ExamsPage session={session} today={TODAY} />);
  await settled(view.client);
  return view;
}

const day = () => document.getElementById("day-2027-03-17")!;

const edited: OwnExam = {
  id: "e1",
  term: "2569/2",
  examType: "final",
  title: "Calculus I",
  code: "01419211-67",
  date: "2027-03-17",
  start: "09:00",
  end: "10:30",
  room: "LH 1 - 331",
  note: "",
  courseId: "01419211",
  suffix: "67",
};

describe("editing an official exam", () => {
  it("opens from the row, shows the official time, and saves the change as an edit of yours", async () => {
    const user = userEvent.setup();
    await show();
    await user.click(within(day()).getByRole("button", { name: "Edit Calculus I" }));
    const dialog = screen.getByRole("dialog", { name: "Edit exam time" });
    expect(dialog).toHaveTextContent(/Official time: .*09:00 to 11:00/);
    expect(within(dialog).queryByRole("button", { name: "Remove my edit" })).not.toBeInTheDocument();
    expect(within(dialog).queryByRole("button", { name: "Delete" })).not.toBeInTheDocument();
    await pickTime(user, "Ends", "10:30");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(server.list()).toHaveLength(1);
    expect(server.list()[0]).toMatchObject({ courseId: "01419211", suffix: "67", end: "10:30", examType: "final" });
    expect(within(day()).getAllByRole("listitem")).toHaveLength(1);
    expect(within(day()).getByText("Edited by you")).toBeInTheDocument();
    expect(within(day()).getByText(/Official time: 09:00 to 11:00/)).toBeInTheDocument();
    expect(within(day()).getByText("to 10:30")).toBeInTheDocument();
  });

  it("does not open the overlay when the row itself is tapped, only its pencil", async () => {
    const user = userEvent.setup();
    await show();
    await user.click(within(day()).getByText("Calculus I"));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("links a time in the calendar to its row in the list instead of editing it", async () => {
    await show();
    const chip = screen.getByRole("link", { name: "Show Calculus I, 09:00 to 11:00, in the list" });
    const row = within(day()).getByText("Calculus I").closest("li")!;
    expect(chip).toHaveAttribute("href", `#${row.id}`);
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("shows an edited exam with its new time in the calendar and the list", async () => {
    server.seed([edited]);
    await show();
    expect(screen.getByRole("link", { name: "Show Calculus I, 09:00 to 10:30, in the list" })).toBeInTheDocument();
    expect(within(day()).getByText("Edited by you")).toBeInTheDocument();
  });

  it("puts the official time back from inside the overlay after a second press", async () => {
    const user = userEvent.setup();
    server.seed([edited]);
    await show();
    await user.click(within(day()).getByRole("button", { name: "Edit Calculus I" }));
    const dialog = screen.getByRole("dialog", { name: "Edit exam time" });
    expect(within(day()).getByText("to 10:30")).toBeInTheDocument();
    await user.click(within(dialog).getByRole("button", { name: "Remove my edit" }));
    expect(server.list()).toHaveLength(1);
    await user.click(within(dialog).getByRole("button", { name: "Confirm remove" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(server.list()).toHaveLength(0));
    expect(within(day()).getByText("to 11:00")).toBeInTheDocument();
  });

  it("does not offer an edit when one course has two exam slots, so the wrong one is never hidden", async () => {
    await show(response({ exams: [exam(), exam({ section_code: "2", start_time: "13:00:00", end_time: "15:00:00" })] }));
    expect(screen.queryByRole("button", { name: /^Edit Calculus I/ })).not.toBeInTheDocument();
  });
});
