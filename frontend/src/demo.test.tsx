import { QueryClientProvider } from "@tanstack/react-query";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fetchExams } from "@/lib/api";
import { DEMO_KEY, fetchOwnExams, saveOwnExam } from "@/lib/ownApi";
import { saveSession } from "@/lib/session";
import { exam, response } from "@/test/factories";
import { createQueryClient } from "@/lib/queryClient";
import App from "./App";

function renderApp() {
  return render(
    <QueryClientProvider client={createQueryClient()}>
      <App />
    </QueryClientProvider>,
  );
}

let server: ReturnType<typeof vi.fn>;

beforeEach(() => {
  server = vi.fn();
  vi.stubGlobal("fetch", server);
});

afterEach(() => {
  window.history.pushState({}, "", "/");
});

describe("landing page", () => {
  it("shows what the site does next to the login, with a way into the sample", () => {
    renderApp();
    expect(screen.getByRole("heading", { level: 1, name: "Your exams, on one page" })).toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "See a sample" })).toHaveAttribute("href", "/demo");
  });
});

describe("while login is closed", () => {
  beforeEach(() => {
    vi.stubEnv("VITE_LOGIN_OPEN", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("says the site no longer works instead of showing the login, and points to the registrar and the sample", () => {
    renderApp();
    expect(screen.getByRole("heading", { level: 1, name: "Sorry, this site doesn't work any more" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Log in" })).not.toBeInTheDocument();
    expect(screen.queryByLabelText("Nontri username")).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: /See the registrar's timetable/ })).toHaveAttribute("href", "https://registrar.ku.ac.th/exam");
    expect(screen.getByRole("link", { name: /See what this site used to look like/ })).toHaveAttribute("href", "/demo");
  });

  it("drops the log in links from the sample", async () => {
    window.history.pushState({}, "", "/demo");
    renderApp();
    expect(await screen.findByText("Sample data, not a real timetable")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Log in to see yours" })).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "Log in" })).not.toBeInTheDocument();
  });
});

describe("/demo", () => {
  beforeEach(() => {
    window.history.pushState({}, "", "/demo");
  });

  it("opens the sample schedule without a login and never calls the server", async () => {
    renderApp();
    expect(await screen.findByRole("heading", { name: "Exam schedule" })).toBeInTheDocument();
    expect(screen.getByText("Sample data, not a real timetable")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Log in to see yours" })).toHaveAttribute("href", "/");
    expect(server).not.toHaveBeenCalled();
  });

  it("keeps the sample out of the saved session, so the real site still asks for a login", async () => {
    renderApp();
    await screen.findByRole("heading", { name: "Exam schedule" });
    expect(sessionStorage.getItem("exam-session")).toBeNull();
  });

  it("shows the sample instead of a real session in the same tab, and leaves that session untouched", async () => {
    saveSession(response({ exams: [exam({ name_en: "Real Course Only" })] }));
    const before = sessionStorage.getItem("exam-session");
    renderApp();
    expect((await screen.findAllByText("Embedded Systems")).length).toBeGreaterThan(0);
    expect(screen.queryByText("Real Course Only")).not.toBeInTheDocument();
    expect(sessionStorage.getItem("exam-session")).toBe(before);
  });

  it("also works with a trailing slash", async () => {
    window.history.pushState({}, "", "/demo/");
    renderApp();
    expect(await screen.findByRole("heading", { name: "Exam schedule" })).toBeInTheDocument();
    expect(server).not.toHaveBeenCalled();
  });

  it("marks the page as a sample and offers Log in instead of Log out", async () => {
    renderApp();
    expect(await screen.findByRole("heading", { name: "Exam schedule" })).toBeInTheDocument();
    expect(screen.getAllByText("Sample").length).toBeGreaterThan(0);
    expect(screen.getByRole("link", { name: "Log in" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("button", { name: "Log out" })).not.toBeInTheDocument();
  });

  it("keeps added exams in this browser only", async () => {
    const added = { id: "x1", term: "2569/2", examType: "final" as const, title: "Make-up quiz", code: "", date: "2027-03-17", start: "09:00", end: "10:00", room: "", note: "" };
    await saveOwnExam("demo-token", added);
    expect(await fetchOwnExams("demo-token")).toEqual([added]);
    expect(JSON.parse(localStorage.getItem(DEMO_KEY)!)).toHaveLength(1);
    expect(server).not.toHaveBeenCalled();
  });

  it("labels every event in the calendar file as a sample, so nobody imports fake exams by mistake", async () => {
    server.mockResolvedValue(new Response("BEGIN:VCALENDAR"));
    vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: () => "blob:x", revokeObjectURL: vi.fn() }));
    const user = userEvent.setup();
    renderApp();
    await screen.findByRole("heading", { name: "Exam schedule" });
    await user.click(screen.getAllByRole("button", { name: /Add to calendar/ })[0]);
    await waitFor(() => expect(server).toHaveBeenCalledTimes(1));
    const [url, init] = server.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as { name: string; events: { summary: string }[] };
    expect(url).toBe("/api/ics");
    expect(body.name.startsWith("[Sample] ")).toBe(true);
    expect(body.events.length).toBe(5);
    expect(body.events.every((event) => event.summary.startsWith("[Sample] "))).toBe(true);
  });

  it("shows a believable schedule: one overlap, one course not in the timetable, nothing else flagged", async () => {
    renderApp();
    expect(await screen.findByText("1 overlap")).toBeInTheDocument();
    expect(await screen.findByText("1 not listed")).toBeInTheDocument();
    expect(screen.queryByText(/to check/)).not.toBeInTheDocument();
  });

  it("answers a login with the sample instead of sending the password", async () => {
    const data = await fetchExams("someone", "secret");
    expect(data.student_code).toBe("6700000000");
    expect(server).not.toHaveBeenCalled();
  });
});
