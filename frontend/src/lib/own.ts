import { clockTime, minutes } from "./dates";
import type { ExamEntry } from "./exams";
import type { ExamType } from "./types";

const KEY = "own-exams";

export interface OwnExam {
  id: string;
  term: string;
  examType: ExamType;
  title: string;
  code: string;
  date: string;
  start: string;
  end: string;
  room: string;
  note: string;
}

export type OwnExamDraft = Omit<OwnExam, "id" | "term">;

export type OwnField = "title" | "date" | "start" | "end";
export type OwnErrors = Partial<Record<OwnField, "required" | "invalid" | "order">>;

export const LIMITS = { title: 80, code: 20, room: 40, note: 200 } as const;

function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

function validTime(value: string) {
  const match = /^(\d{2}):(\d{2})$/.exec(value);
  return match !== null && Number(match[1]) < 24 && Number(match[2]) < 60;
}

export function validateDraft(draft: OwnExamDraft): OwnErrors {
  const errors: OwnErrors = {};
  if (!draft.title.trim()) errors.title = "required";
  if (!draft.date) errors.date = "required";
  else if (!validDate(draft.date)) errors.date = "invalid";
  if (!draft.start) errors.start = "required";
  else if (!validTime(draft.start)) errors.start = "invalid";
  if (!draft.end) errors.end = "required";
  else if (!validTime(draft.end)) errors.end = "invalid";
  else if (!errors.start && minutes(draft.end) <= minutes(draft.start)) errors.end = "order";
  return errors;
}

export function newId() {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

function isOwnExam(value: unknown): value is OwnExam {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  const strings = ["id", "term", "title", "code", "date", "start", "end", "room", "note"];
  if (!strings.every((key) => typeof item[key] === "string")) return false;
  if (item.examType !== "midterm" && item.examType !== "final") return false;
  const draft = item as unknown as OwnExam;
  return Object.keys(validateDraft(draft)).length === 0;
}

export function loadOwnExams(): OwnExam[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isOwnExam) : [];
  } catch {
    return [];
  }
}

export function saveOwnExams(list: OwnExam[]) {
  try {
    if (list.length) localStorage.setItem(KEY, JSON.stringify(list));
    else localStorage.removeItem(KEY);
  } catch {
    // The list still works for this visit when storage is blocked.
  }
}

export function ownToEntry(exam: OwnExam): ExamEntry {
  const code = exam.code.trim();
  return {
    key: `own-${exam.id}`,
    courseId: `own-${exam.id}`,
    suffix: null,
    code,
    nameEn: exam.title.trim(),
    nameTh: exam.title.trim(),
    examType: exam.examType,
    sectionCode: "",
    sectionType: "",
    date: exam.date,
    start: clockTime(exam.start),
    end: clockTime(exam.end),
    rooms: exam.room.trim() ? [exam.room.trim()] : [],
    deptRun: false,
    onlineInRoom: false,
    contactInstructor: false,
    checkAgain: false,
    documentIds: [],
    tint: "slate",
    own: true,
    note: exam.note.trim(),
    ownId: exam.id,
  };
}
