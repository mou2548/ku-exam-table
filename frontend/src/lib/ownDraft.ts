import { storageKey, type OwnExamDraft } from "./own";

const PREFIX = "own-draft";
const KEEP_MS = 3 * 24 * 60 * 60 * 1000;

export interface SavedDraft {
  courseKey: string;
  draft: OwnExamDraft;
  endTouched: boolean;
  at: number;
}

const TEXT_FIELDS = ["title", "code", "date", "start", "end", "room", "note"] as const;

function isSavedDraft(value: unknown): value is SavedDraft {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  const draft = item.draft as Record<string, unknown> | undefined;
  return (
    typeof item.courseKey === "string" &&
    typeof item.endTouched === "boolean" &&
    typeof item.at === "number" &&
    typeof draft === "object" &&
    draft !== null &&
    (draft.examType === "midterm" || draft.examType === "final") &&
    TEXT_FIELDS.every((field) => typeof draft[field] === "string")
  );
}

export function loadDraft(owner: string, now = Date.now()): SavedDraft | null {
  try {
    const raw = localStorage.getItem(storageKey(PREFIX, owner));
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    return isSavedDraft(parsed) && now - parsed.at < KEEP_MS ? parsed : null;
  } catch {
    return null;
  }
}

export function saveDraft(owner: string, value: Omit<SavedDraft, "at">, now = Date.now()) {
  try {
    localStorage.setItem(storageKey(PREFIX, owner), JSON.stringify({ ...value, at: now }));
  } catch {
    // A draft is a convenience; losing it when storage is blocked is acceptable.
  }
}

export function clearDraft(owner: string) {
  try {
    localStorage.removeItem(storageKey(PREFIX, owner));
  } catch {
    // Nothing to clear when storage is unavailable.
  }
}
