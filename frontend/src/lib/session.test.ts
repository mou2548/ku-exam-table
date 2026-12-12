import { describe, expect, it } from "vitest";
import { response } from "@/test/factories";
import { clearSession, loadSession, remainingMs, saveSession, SESSION_MS } from "./session";

const NOW = 1_800_000_000_000;

describe("session", () => {
  it("keeps the schedule for thirty minutes from login", () => {
    saveSession(response(), NOW);
    expect(loadSession(NOW + SESSION_MS - 1)?.data.student_code).toBe("6810200000");
  });

  it("clears the schedule once the thirty minutes are over", () => {
    saveSession(response(), NOW);
    expect(loadSession(NOW + SESSION_MS)).toBeNull();
    expect(sessionStorage.getItem("exam-session")).toBeNull();
  });

  it("does not extend the window when the schedule is read again", () => {
    saveSession(response(), NOW);
    loadSession(NOW + SESSION_MS - 1000);
    expect(loadSession(NOW + SESSION_MS + 1)).toBeNull();
  });

  it("drops a stored schedule whose shape no longer fits, instead of crashing the page", () => {
    sessionStorage.setItem("exam-session", JSON.stringify({ expiresAt: NOW + 1000, data: { term: "2569/2", exams: [] } }));
    expect(loadSession(NOW)).toBeNull();
    expect(sessionStorage.getItem("exam-session")).toBeNull();
  });

  it("reports the time left", () => {
    const session = saveSession(response(), NOW);
    expect(remainingMs(session, NOW + 10 * 60 * 1000)).toBe(20 * 60 * 1000);
  });

  it("returns nothing when no schedule was saved", () => {
    expect(loadSession(NOW)).toBeNull();
  });

  it("drops stored data that is not valid", () => {
    sessionStorage.setItem("exam-session", "{not json");
    expect(loadSession(NOW)).toBeNull();
    expect(sessionStorage.getItem("exam-session")).toBeNull();
  });

  it("drops stored data of the wrong shape", () => {
    sessionStorage.setItem("exam-session", JSON.stringify({ hello: "world" }));
    expect(loadSession(NOW)).toBeNull();
  });

  it("reads a schedule saved before classes were included", () => {
    const { classes: _classes, ...older } = response();
    sessionStorage.setItem("exam-session", JSON.stringify({ expiresAt: NOW + 1000, data: older }));
    expect(loadSession(NOW)?.data.classes).toEqual([]);
  });

  it("clears on request", () => {
    saveSession(response(), NOW);
    clearSession();
    expect(loadSession(NOW)).toBeNull();
  });

  it("keeps the saving token with the schedule", () => {
    saveSession(response({ token: "abc" }), NOW);
    expect(loadSession(NOW)?.data.token).toBe("abc");
  });

  it("drops a stored schedule that has no token, so the student logs in again", () => {
    const { token: _token, ...older } = response();
    sessionStorage.setItem("exam-session", JSON.stringify({ expiresAt: NOW + 1000, data: older }));
    expect(loadSession(NOW)).toBeNull();
    expect(sessionStorage.getItem("exam-session")).toBeNull();
  });

  it("never stores a password", () => {
    saveSession(response(), NOW);
    const raw = sessionStorage.getItem("exam-session") ?? "";
    expect(raw).not.toMatch(/password/i);
  });
});
