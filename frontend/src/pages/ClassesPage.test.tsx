import { render, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import i18n from "@/i18n";
import { saveSession } from "@/lib/session";
import { classItem, response } from "@/test/factories";
import { ClassesPage } from "./ClassesPage";

const MONDAY = "2027-03-15";

const NOW = Date.parse("2027-03-15T10:00:00Z");

function show(classes = [classItem()], today = MONDAY, now = NOW) {
  const session = saveSession(response({ classes }), NOW);
  return render(<ClassesPage session={session} now={now} today={today} />);
}

function panel(name: string) {
  return screen.getByRole("heading", { name: new RegExp(name) }).closest("section")!;
}

describe("ClassesPage", () => {
  it("shows a class with its time, room, course and section", () => {
    show();
    const monday = panel("Monday");
    expect(within(monday).getByText("09:00")).toBeInTheDocument();
    expect(within(monday).getByText("LH4-506")).toBeInTheDocument();
    expect(within(monday).getByText("01419211-67")).toBeInTheDocument();
    expect(within(monday).getByText("Calculus I")).toBeInTheDocument();
    expect(within(monday).getByText(/Section 1 · Lecture · A\. Teacher/)).toBeInTheDocument();
  });

  it("lists Monday to Friday and says so when a day has no class", () => {
    show();
    for (const day of ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday"]) {
      expect(screen.getByRole("heading", { name: new RegExp(day) })).toBeInTheDocument();
    }
    expect(within(panel("Tuesday")).getByText("No classes")).toBeInTheDocument();
  });

  it("hides the weekend unless there is a class on it", () => {
    show();
    expect(screen.queryByRole("heading", { name: /Saturday/ })).not.toBeInTheDocument();
    show([classItem({ day: "SAT" })]);
    expect(screen.getByRole("heading", { name: /Saturday/ })).toBeInTheDocument();
  });

  it("marks today", () => {
    show([classItem()], "2027-03-17");
    expect(within(panel("Wednesday")).getByText("Today")).toBeInTheDocument();
    expect(within(panel("Monday")).queryByText("Today")).not.toBeInTheDocument();
  });

  it("calls a laboratory a laboratory", () => {
    show([classItem({ section_type: "Laboratory", section_code: "11" })]);
    expect(screen.getByText(/Section 11 · Laboratory/)).toBeInTheDocument();
  });

  it("says plainly when a class has no room", () => {
    show([classItem({ room: null })]);
    expect(screen.getByText("Room not listed")).toBeInTheDocument();
  });

  it("keeps a class whose day MyKU did not give", () => {
    show([classItem({ day: "???" })]);
    expect(screen.getByRole("heading", { name: /Day not listed/ })).toBeInTheDocument();
  });

  it("says so when MyKU returned no classes", () => {
    show([]);
    expect(screen.getByText("MyKU returned no classes for this term.")).toBeInTheDocument();
  });

  it("shows Thai day names and the Thai term", async () => {
    await i18n.changeLanguage("th");
    show();
    expect(screen.getByRole("heading", { name: /วันจันทร์/ })).toBeInTheDocument();
    expect(screen.getByText(/ภาคปลาย 2569/)).toBeInTheDocument();
  });

  it("uses the course name in the viewer's language", async () => {
    await i18n.changeLanguage("th");
    show();
    expect(screen.getByText("แคลคูลัส 1")).toBeInTheDocument();
  });

  it("shows when the saved schedule will be cleared", () => {
    show();
    expect(screen.getByText(/Signed in until/)).toBeInTheDocument();
  });

  it("warns during the last five minutes, the same as the exam tab", () => {
    const session = saveSession(response({ classes: [classItem()] }), NOW);
    render(<ClassesPage session={session} now={session.expiresAt - 2 * 60_000} today={MONDAY} />);
    expect(screen.getByRole("alert")).toHaveTextContent("ends in 2 minutes");
  });

  it("does not warn earlier than that", () => {
    show();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
