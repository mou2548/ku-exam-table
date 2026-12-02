import { render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import i18n from "@/i18n";
import { classItem, response } from "@/test/factories";
import { ClassesPage } from "./ClassesPage";

const MONDAY = "2027-03-15";

function show(classes = [classItem()], today = MONDAY) {
  return render(<ClassesPage data={response({ classes })} today={today} />);
}

function panel(name: string) {
  return screen.getByRole("heading", { name: new RegExp(name) }).closest("section")!;
}

describe("ClassesPage on a wide screen", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("fills two columns by height so a short day never leaves a gap beside a long one", () => {
    vi.stubGlobal("matchMedia", () => ({ matches: true, addEventListener: () => {}, removeEventListener: () => {} }));
    const busy = Array.from({ length: 4 }, (_, index) => classItem({ day: "MON", time_from: `${index + 8}:00`, time_to: `${index + 9}:00`, course_id: `0100000${index}` }));
    const { container } = show([...busy, classItem({ day: "WED" })], "2027-03-20");
    const columns = [...new Set([...container.querySelectorAll("section")].map((section) => section.parentElement!))];
    expect(columns).toHaveLength(2);
    const names = columns.map((column) => [...column.querySelectorAll("h2")].map((heading) => heading.textContent));
    expect(names[0]).toEqual(["Monday", "Friday"]);
    expect(names[1]).toEqual(["Tuesday", "Wednesday", "Thursday"]);
  });
});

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

  it("shows contact the instructor, in the page language, when MyKU gives no room", async () => {
    show([classItem({ room: "Contact Teacher" })]);
    expect(screen.getByText("Contact the instructor")).toBeInTheDocument();
    expect(screen.queryByText("Contact Teacher")).not.toBeInTheDocument();
    await i18n.changeLanguage("th");
    expect(await screen.findByText("ติดต่อผู้สอน")).toBeInTheDocument();
  });

  it("has no session countdown", () => {
    show();
    expect(screen.queryByText(/Signed in until/)).not.toBeInTheDocument();
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });
});
