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
    await user.click(screen.getByRole("button", { name: "Edit Calculus I" }));
    const dialog = screen.getByRole("dialog", { name: "Edit exam time" });
    expect(dialog).toHaveTextContent(/Official: .*09:00 to 11:00/);
    expect(within(dialog).queryByRole("button", { name: "Revert to official" })).not.toBeInTheDocument();
    await pickTime(user, "Ends", "10:30");
    await user.click(screen.getByRole("button", { name: "Save changes" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    expect(server.list()).toHaveLength(1);
    expect(server.list()[0]).toMatchObject({ courseId: "01419211", suffix: "67", end: "10:30", examType: "final" });
    expect(within(day()).getAllByRole("listitem")).toHaveLength(1);
    expect(within(day()).getByText("Edited by you")).toBeInTheDocument();
    expect(within(day()).getByText(/Official: 09:00 to 11:00/)).toBeInTheDocument();
    expect(within(day()).getByText("to 10:30")).toBeInTheDocument();
  });

  it("opens from the Edit button on the row", async () => {
    const user = userEvent.setup();
    await show();
    await user.click(within(day()).getByRole("button", { name: "Edit" }));
    expect(screen.getByRole("dialog", { name: "Edit exam time" })).toBeInTheDocument();
  });

  it("opens from the time in the calendar", async () => {
    const user = userEvent.setup();
    await show();
    await user.click(screen.getByRole("button", { name: "Edit Calculus I, 09:00 to 11:00" }));
    expect(screen.getByRole("dialog", { name: "Edit exam time" })).toBeInTheDocument();
  });

  it("shows an edited exam in the calendar with its new time and lets it be edited again", async () => {
    const user = userEvent.setup();
    server.seed([edited]);
    await show();
    await user.click(screen.getByRole("button", { name: "Edit Calculus I, 09:00 to 10:30" }));
    expect(screen.getByRole("dialog", { name: "Edit exam time" })).toHaveTextContent(/Official: .*09:00 to 11:00/);
  });

  it("puts the official time back from the row after a second press", async () => {
    const user = userEvent.setup();
    server.seed([edited]);
    await show();
    expect(within(day()).getByText("to 10:30")).toBeInTheDocument();
    await user.click(within(day()).getByRole("button", { name: "Revert to official" }));
    expect(server.list()).toHaveLength(1);
    await user.click(within(day()).getByRole("button", { name: "Confirm revert" }));
    await waitFor(() => expect(server.list()).toHaveLength(0));
    expect(within(day()).getByText("to 11:00")).toBeInTheDocument();
    expect(within(day()).queryByText("Edited by you")).not.toBeInTheDocument();
  });

  it("puts the official time back from inside the overlay", async () => {
    const user = userEvent.setup();
    server.seed([edited]);
    await show();
    await user.click(screen.getByRole("button", { name: "Edit Calculus I" }));
    const dialog = screen.getByRole("dialog", { name: "Edit exam time" });
    await user.click(within(dialog).getByRole("button", { name: "Revert to official" }));
    await user.click(within(dialog).getByRole("button", { name: "Confirm revert" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await waitFor(() => expect(server.list()).toHaveLength(0));
    expect(within(day()).getByText("to 11:00")).toBeInTheDocument();
  });

  it("does not offer an edit when one course has two exam slots, so the wrong one is never hidden", async () => {
    await show(response({ exams: [exam(), exam({ section_code: "2", start_time: "13:00:00", end_time: "15:00:00" })] }));
    expect(screen.queryByRole("button", { name: /^Edit Calculus I/ })).not.toBeInTheDocument();
    expect(within(day()).queryByRole("button", { name: "Edit" })).not.toBeInTheDocument();
  });
});
