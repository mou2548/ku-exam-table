import { QueryClientProvider } from "@tanstack/react-query";
import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { classItem, response } from "@/test/factories";
import { createQueryClient } from "@/lib/queryClient";
import { pickDate, pickTime } from "@/test/own";
import { saveSession, SESSION_MS } from "@/lib/session";
import { installFakeOwnServer, type FakeOwnServer } from "@/test/fakeOwnServer";
import App from "./App";
import * as api from "@/lib/api";

vi.mock("@/lib/api", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/api")>()),
  fetchExams: vi.fn(),
}));

const fetchExams = vi.mocked(api.fetchExams);

function renderApp() {
  const client = createQueryClient();
  return render(
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>,
  );
}

async function logIn(user: ReturnType<typeof userEvent.setup>) {
  await user.type(screen.getByLabelText("Nontri username"), "b6810200000");
  await user.type(screen.getByLabelText("Password"), "hunter2");
  await user.click(screen.getByRole("button", { name: "Log in" }));
}

let server: FakeOwnServer;

beforeEach(() => {
  fetchExams.mockReset();
  server = installFakeOwnServer();
});
afterEach(() => vi.useRealTimers());

describe("App", () => {
  it("starts at the login screen", () => {
    renderApp();
    expect(screen.getByRole("heading", { name: "Log in" })).toBeInTheDocument();
  });

  it("logs in, shows the schedule and keeps no password", async () => {
    fetchExams.mockResolvedValue(response());
    const user = userEvent.setup();
    renderApp();
    await logIn(user);
    expect(await screen.findByRole("heading", { name: "Exam schedule" })).toBeInTheDocument();
    expect(fetchExams).toHaveBeenCalledWith("b6810200000", "hunter2");
    expect(sessionStorage.getItem("exam-session")).not.toContain("hunter2");
    expect(JSON.stringify([...Object.entries(localStorage), ...Object.entries(sessionStorage)])).not.toContain("hunter2");
  });

  it("asks for the added exams with the token from the login, never the password", async () => {
    fetchExams.mockResolvedValue(response({ token: "fresh-token" }));
    server = installFakeOwnServer({ token: "fresh-token" });
    const user = userEvent.setup();
    renderApp();
    await logIn(user);
    await screen.findByRole("heading", { name: "Exam schedule" });
    await waitFor(() => expect(server.calls).toHaveLength(1));
    expect(server.calls[0]).toMatchObject({ method: "GET", path: "/api/own", token: "fresh-token" });
    expect(JSON.stringify(server.calls)).not.toContain("hunter2");
    expect(JSON.parse(sessionStorage.getItem("exam-session")!).data.token).toBe("fresh-token");
  });

  it("shows a plain message for a wrong password and keeps the form", async () => {
    fetchExams.mockImplementation(() => Promise.reject(new api.ApiError("invalid_credentials")));
    const user = userEvent.setup();
    renderApp();
    await logIn(user);
    expect(await screen.findByRole("alert")).toHaveTextContent("Wrong username or password");
    expect(screen.getByLabelText("Password")).toHaveValue("hunter2");
    expect(screen.getByLabelText("Password")).toHaveFocus();
    expect(screen.getByLabelText("Nontri username")).toHaveValue("b6810200000");
  });

  it("puts focus back on the password after each wrong attempt", async () => {
    fetchExams.mockImplementation(() => Promise.reject(new api.ApiError("invalid_credentials")));
    const user = userEvent.setup();
    renderApp();
    await logIn(user);
    await screen.findByRole("alert");
    await user.click(screen.getByLabelText("Nontri username"));
    await user.click(screen.getByRole("button", { name: "Log in" }));
    await screen.findByRole("alert");
    expect(screen.getByLabelText("Password")).toHaveFocus();
  });

  it("does not move focus for errors that are not about the password", async () => {
    fetchExams.mockImplementation(() => Promise.reject(new api.ApiError("network")));
    const user = userEvent.setup();
    renderApp();
    await logIn(user);
    await screen.findByRole("alert");
    expect(screen.getByLabelText("Password")).not.toHaveFocus();
  });

  it.each([
    ["login_disabled", "Login is paused"],
    ["myku_unavailable", "MyKU is not responding"],
    ["network", "Could not connect"],
    ["database_unavailable", "The site is having a problem"],
    ["invalid_request", "Enter both"],
    ["unknown", "Something went wrong"],
  ] as const)("explains a %s failure", async (kind, text) => {
    fetchExams.mockImplementation(() => Promise.reject(new api.ApiError(kind)));
    const user = userEvent.setup();
    renderApp();
    await logIn(user);
    expect(await screen.findByRole("alert")).toHaveTextContent(text);
  });

  it("disables the button while logging in", async () => {
    fetchExams.mockReturnValue(new Promise(() => {}));
    const user = userEvent.setup();
    renderApp();
    await logIn(user);
    expect(await screen.findByRole("button", { name: "Logging in…" })).toBeDisabled();
  });

  it("shows the saved schedule straight away on a later visit", () => {
    saveSession(response());
    renderApp();
    expect(screen.getByRole("heading", { name: "Exam schedule" })).toBeInTheDocument();
    expect(fetchExams).not.toHaveBeenCalled();
  });

  it("does not show a schedule saved more than thirty minutes ago", () => {
    saveSession(response(), Date.now() - SESSION_MS - 1000);
    renderApp();
    expect(screen.getByRole("heading", { name: "Log in" })).toBeInTheDocument();
  });

  it("logs out and clears the saved schedule", async () => {
    saveSession(response());
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole("button", { name: "Log out" }));
    expect(screen.getByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(sessionStorage.getItem("exam-session")).toBeNull();
  });

  it("returns to the login screen with a notice when the thirty minutes run out", async () => {
    vi.useFakeTimers();
    saveSession(response(), Date.now() - SESSION_MS + 20_000);
    renderApp();
    expect(screen.getByRole("heading", { name: "Exam schedule" })).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(30_000);
    });
    expect(screen.getByRole("alert")).toHaveTextContent("You were logged out. Please log in again.");
    expect(sessionStorage.getItem("exam-session")).toBeNull();
  });

  it("returns to the login screen with the same notice when the server refuses the token", async () => {
    saveSession(response());
    server.fail("unauthorized", "GET");
    renderApp();
    expect(await screen.findByRole("alert")).toHaveTextContent("You were logged out. Please log in again.");
    expect(screen.getByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(sessionStorage.getItem("exam-session")).toBeNull();
    expect(sessionStorage.getItem("exam-session-ended")).toBe("1");
  });

  it("goes back to login when a save is refused because the token ran out", async () => {
    saveSession(response());
    const user = userEvent.setup();
    renderApp();
    await user.click(await screen.findByRole("button", { name: "Add an exam" }));
    await user.type(screen.getByLabelText(/Course or exam name/), "Quiz");
    await pickDate(user, "2027-03-20");
    await pickTime(user, "Starts", "09:00");
    await pickTime(user, "Ends", "10:00");
    server.fail("unauthorized", "PUT");
    await user.click(screen.getByRole("button", { name: "Add exam" }));
    expect(await screen.findByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("You were logged out");
  });

  it("still explains the ended session when the browser is opened again later", () => {
    saveSession(response(), Date.now() - SESSION_MS - 1000);
    renderApp();
    expect(screen.getByRole("alert")).toHaveTextContent("You were logged out");
  });

  it("does not show the ended notice after a normal log out", async () => {
    saveSession(response());
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole("button", { name: "Log out" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("clears the ended notice once the student logs in again", async () => {
    saveSession(response(), Date.now() - SESSION_MS - 1000);
    fetchExams.mockResolvedValue(response());
    const user = userEvent.setup();
    renderApp();
    await logIn(user);
    expect(await screen.findByRole("heading", { name: "Exam schedule" })).toBeInTheDocument();
    expect(sessionStorage.getItem("exam-session-ended")).toBeNull();
  });

  it("keeps the username, not the password, when the session ends in this tab", async () => {
    fetchExams.mockResolvedValue(response());
    const user = userEvent.setup();
    renderApp();
    await logIn(user);
    await user.click(await screen.findByRole("button", { name: "Log out" }));
    expect(screen.getByLabelText("Nontri username")).toHaveValue("b6810200000");
    expect(screen.getByLabelText("Password")).toHaveValue("");
    expect(JSON.stringify([...Object.entries(localStorage), ...Object.entries(sessionStorage)])).not.toContain("b6810200000");
  });

  it("says plainly on the login page what the site stores", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByText("What this site keeps"));
    expect(screen.getByText(/Only the exams you add yourself/)).toBeVisible();
    expect(screen.getByText(/No cookies, no trackers/)).toBeVisible();
  });

  it("reveals and hides the password with a button big enough to tap", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.type(screen.getByLabelText("Password"), "hunter2");
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "text");
    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(screen.getByLabelText("Password")).toHaveAttribute("type", "password");
  });

  it("does not end the session under a form with unsaved input, then ends it once the form is closed", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    saveSession(response(), Date.now() - SESSION_MS + 20_000);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderApp();
    await user.click(screen.getByRole("button", { name: "Add an exam" }));
    await user.type(screen.getByLabelText(/Course or exam name/), "Make-up quiz");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(45_000);
    });
    expect(screen.getByLabelText(/Course or exam name/)).toHaveValue("Make-up quiz");
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Cancel" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1_000);
    });
    expect(screen.getByRole("alert")).toHaveTextContent("You were logged out");
  });

  it("still ends the session when a form is open but nothing was typed", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    saveSession(response(), Date.now() - SESSION_MS + 20_000);
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime });
    renderApp();
    await user.click(screen.getByRole("button", { name: "Add an exam" }));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(45_000);
    });
    expect(screen.getByRole("alert")).toHaveTextContent("You were logged out");
  });

  it("moves between the exam and class tabs and starts on exams", async () => {
    saveSession(response({ classes: [classItem({ name_en: "Networking" })] }));
    const user = userEvent.setup();
    renderApp();
    expect(screen.getByRole("heading", { name: "Exam schedule" })).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Classes" })[0]);
    expect(screen.getByRole("heading", { name: "Class schedule" })).toBeInTheDocument();
    expect(screen.getByText("Networking")).toBeInTheDocument();
    await user.click(screen.getAllByRole("button", { name: "Exams" })[0]);
    expect(screen.getByRole("heading", { name: "Exam schedule" })).toBeInTheDocument();
  });

  it("marks the open tab as the current page", async () => {
    saveSession(response());
    const user = userEvent.setup();
    renderApp();
    const [classes] = screen.getAllByRole("button", { name: "Classes" });
    expect(classes).not.toHaveAttribute("aria-current");
    await user.click(classes);
    expect(screen.getAllByRole("button", { name: "Classes" })[0]).toHaveAttribute("aria-current", "page");
  });

  it("has no tabs on the login screen", () => {
    renderApp();
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
  });

  it("switches the whole page to Thai and back with one button that changes in place", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole("button", { name: "เปลี่ยนเป็นภาษาไทย" }));
    expect(screen.getByRole("heading", { name: "เข้าสู่ระบบ" })).toBeInTheDocument();
    expect(document.documentElement.lang).toBe("th");
    expect(screen.queryByRole("button", { name: "เปลี่ยนเป็นภาษาไทย" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Switch to English" }));
    expect(screen.getByRole("heading", { name: "Log in" })).toBeInTheDocument();
  });

  it("stays on the login screen when the name is clicked there", async () => {
    const user = userEvent.setup();
    renderApp();
    await user.type(screen.getByLabelText("Nontri username"), "b6810200000");
    await user.click(screen.getByRole("link", { name: "KU Exam Table" }));
    expect(screen.getByRole("heading", { name: "Log in" })).toBeInTheDocument();
    expect(screen.getByLabelText("Nontri username")).toHaveValue("b6810200000");
  });

  it("takes a logged-in student back to the exams home with everything reset", async () => {
    saveSession(response({ classes: [classItem()] }));
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getAllByRole("button", { name: "Classes" })[0]);
    expect(screen.getByRole("heading", { name: "Class schedule" })).toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "KU Exam Table" }));
    expect(screen.getByRole("heading", { name: "Exam schedule" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Add an exam" }));
    expect(screen.getByRole("dialog", { name: "Add an exam" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
    await user.click(screen.getByRole("link", { name: "KU Exam Table" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("keeps the saved schedule when the name is clicked", async () => {
    saveSession(response());
    const user = userEvent.setup();
    renderApp();
    await user.click(screen.getByRole("link", { name: "KU Exam Table" }));
    expect(sessionStorage.getItem("exam-session")).not.toBeNull();
  });
});
