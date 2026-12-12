import type { ExamsResponse } from "./types";

const KEY = "exam-session";
const ENDED = "exam-session-ended";
export const SESSION_MS = 30 * 60 * 1000;

interface Stored {
  expiresAt: number;
  data: ExamsResponse;
}

export type Session = Stored;

export function saveSession(data: ExamsResponse, now = Date.now()): Session {
  const stored: Stored = { expiresAt: now + SESSION_MS, data };
  try {
    sessionStorage.setItem(KEY, JSON.stringify(stored));
  } catch {
    // Storage can be blocked; the schedule then lives in memory for this visit only.
  }
  return stored;
}

export function loadSession(now = Date.now()): Session | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const stored = JSON.parse(raw) as Stored;
    if (typeof stored.expiresAt !== "number" || !stored.data) {
      clearSession();
      return null;
    }
    if (stored.expiresAt <= now) {
      clearSession();
      markEnded();
      return null;
    }
    const { documents, exams, missing, classes } = stored.data;
    if (![documents, exams, missing].every(Array.isArray) || typeof stored.data.term !== "string" || typeof stored.data.token !== "string") {
      clearSession();
      return null;
    }
    const data = { ...stored.data, classes: Array.isArray(classes) ? classes : [] };
    return { ...stored, data };
  } catch {
    clearSession();
    return null;
  }
}

export function clearSession() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

export function markEnded() {
  try {
    sessionStorage.setItem(ENDED, "1");
  } catch {
    // Without storage the notice only shows while this tab stays open.
  }
}

export function clearEnded() {
  try {
    sessionStorage.removeItem(ENDED);
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}

export function hasEnded() {
  try {
    return sessionStorage.getItem(ENDED) === "1";
  } catch {
    return false;
  }
}

export function remainingMs(session: Session, now = Date.now()) {
  return session.expiresAt - now;
}
