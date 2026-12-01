import type { ExamsResponse } from "./types";

const KEY = "exam-session";
export const SESSION_MS = 30 * 60 * 1000;
export const WARNING_MS = 5 * 60 * 1000;

interface Stored {
  expiresAt: number;
  data: ExamsResponse;
}

export interface Session extends Stored {
  loggedInAt: number;
}

export function saveSession(data: ExamsResponse, now = Date.now()): Session {
  const stored: Stored = { expiresAt: now + SESSION_MS, data };
  try {
    localStorage.setItem(KEY, JSON.stringify(stored));
  } catch {
    // Storage can be blocked; the schedule then lives in memory for this visit only.
  }
  return { ...stored, loggedInAt: now };
}

export function loadSession(now = Date.now()): Session | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as Stored;
    if (typeof stored.expiresAt !== "number" || !stored.data || stored.expiresAt <= now) {
      clearSession();
      return null;
    }
    const data = { ...stored.data, classes: stored.data.classes ?? [] };
    return { ...stored, data, loggedInAt: stored.expiresAt - SESSION_MS };
  } catch {
    clearSession();
    return null;
  }
}

export function clearSession() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

export function remainingMs(session: Session, now = Date.now()) {
  return session.expiresAt - now;
}
