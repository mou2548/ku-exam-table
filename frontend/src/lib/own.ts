import { clockTime, minutes } from "./dates";
import { tintFor } from "./course";
import type { OfficialEntry, OwnEntry } from "./exams";
import type { ExamType, MissingItem } from "./types";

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
  courseId?: string;
  suffix?: string | null;
}

export interface CourseChoice {
  courseId: string;
  suffix: string | null;
  code: string;
  title: string;
  examType: ExamType;
}

export type OwnExamDraft = Omit<OwnExam, "id" | "term">;

export const MANUAL_COURSE = "";

export function matchChoice(choices: CourseChoice[], code: string, type: ExamType) {
  const parts = /^(\d{8})(?:-(\d{2}))?$/.exec(code.trim());
  if (!parts) return undefined;
  const found = choices.filter(
    (choice) => choice.courseId === parts[1] && choice.examType === type && (parts[2] ? choice.suffix === parts[2] : true),
  );
  return found.length === 1 ? found[0] : undefined;
}

export function switchExamType(
  choices: CourseChoice[],
  draft: Pick<OwnExamDraft, "title" | "code">,
  chosen: CourseChoice | undefined,
  examType: ExamType,
) {
  const typedByHand = !chosen && Boolean(draft.title.trim() || draft.code.trim());
  const next = typedByHand ? undefined : choices.find((choice) => choice.examType === examType);
  return {
    courseKey: next?.code ?? MANUAL_COURSE,
    title: next ? next.title : chosen ? "" : draft.title,
    code: next ? next.code : chosen ? "" : draft.code,
  };
}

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

export function isOwnExam(value: unknown): value is OwnExam {
  if (typeof value !== "object" || value === null) return false;
  const item = value as Record<string, unknown>;
  const strings = ["id", "term", "title", "code", "date", "start", "end", "room", "note"];
  if (!strings.every((key) => typeof item[key] === "string")) return false;
  if (item.examType !== "midterm" && item.examType !== "final") return false;
  if (item.courseId !== undefined && typeof item.courseId !== "string") return false;
  if (item.suffix !== undefined && item.suffix !== null && typeof item.suffix !== "string") return false;
  const draft = item as unknown as OwnExam;
  return Object.keys(validateDraft(draft)).length === 0;
}

const LEGACY_PREFIX = "own-exams";

function hash(text: string) {
  let value = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    value ^= text.charCodeAt(index);
    value = Math.imul(value, 0x01000193);
  }
  return (value >>> 0).toString(36);
}

export function storageKey(prefix: string, owner: string) {
  return `${prefix}-${hash(owner)}`;
}

function readList(key: string): OwnExam[] {
  try {
    const raw = localStorage.getItem(key);
    const parsed: unknown = raw === null ? [] : JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter(isOwnExam) : [];
  } catch {
    return [];
  }
}

export function readLegacyExams(owner: string) {
  const keys = [storageKey(LEGACY_PREFIX, owner), LEGACY_PREFIX];
  const present = keys.filter((key) => {
    try {
      return localStorage.getItem(key) !== null;
    } catch {
      return false;
    }
  });
  const seen = new Set<string>();
  const exams = present
    .flatMap(readList)
    .filter((exam) => !seen.has(exam.id) && seen.add(exam.id));
  return { exams, keys: present };
}

export function clearLegacyKeys(keys: string[]) {
  try {
    for (const key of keys) localStorage.removeItem(key);
  } catch {
    // Left in place, the next login tries again.
  }
}

export function ownToEntry(exam: OwnExam, original?: OfficialEntry): OwnEntry {
  const code = exam.code.trim();
  return {
    kind: "own",
    key: `own-${exam.id}`,
    courseId: exam.courseId ?? `own-${exam.id}`,
    suffix: exam.suffix ?? null,
    code,
    nameEn: original ? original.nameEn : exam.title.trim(),
    nameTh: original ? original.nameTh : exam.title.trim(),
    examType: exam.examType,
    date: exam.date,
    start: clockTime(exam.start),
    end: clockTime(exam.end),
    rooms: exam.room.trim() ? [exam.room.trim()] : [],
    tint: exam.courseId ? tintFor(exam.courseId) : "slate",
    note: exam.note.trim(),
    ownId: exam.id,
    ...(original ? { original } : {}),
  };
}

export function overrideFrom(entry: OfficialEntry, term: string, title: string): OwnExam {
  return {
    id: newId(),
    term,
    examType: entry.examType,
    title,
    code: entry.code,
    date: entry.date,
    start: entry.start,
    end: entry.end,
    room: entry.rooms.join(" / "),
    note: "",
    courseId: entry.courseId,
    suffix: entry.suffix,
  };
}

export function coversMissing(own: OwnExam[], item: MissingItem, term: string) {
  return own.some(
    (exam) =>
      exam.term === term &&
      exam.examType === item.exam_type &&
      exam.courseId === item.course_id &&
      (exam.suffix ?? null) === item.course_suffix,
  );
}
