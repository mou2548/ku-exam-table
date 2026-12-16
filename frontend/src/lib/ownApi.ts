import { isOwnExam, type ExamPart, type OwnExam } from "./own";
import type { ExamType } from "./types";
import { isDemo } from "./demo";

export type OwnApiErrorKind = "unauthorized" | "too_many" | "network" | "unknown";

export class OwnApiError extends Error {
  readonly kind: OwnApiErrorKind;

  constructor(kind: OwnApiErrorKind) {
    super(kind);
    this.kind = kind;
  }
}

export const DEMO_KEY = "demo-own-exams";
export const MAX_OWN = 200;

interface OwnExamJson {
  id: string;
  term: string;
  exam_type: ExamType;
  title: string;
  code: string;
  exam_date: string;
  start_time: string;
  end_time: string;
  room: string;
  note: string;
  course_id: string | null;
  course_suffix: string | null;
  sections?: string[];
  part?: ExamPart | null;
}

type OwnBody = Omit<OwnExamJson, "id">;

function toBody(exam: OwnExam): OwnBody {
  return {
    term: exam.term,
    exam_type: exam.examType,
    title: exam.title,
    code: exam.code,
    exam_date: exam.date,
    start_time: exam.start,
    end_time: exam.end,
    room: exam.room,
    note: exam.note,
    course_id: exam.courseId ?? null,
    course_suffix: exam.courseId ? (exam.suffix ?? null) : null,
    sections: exam.courseId ? (exam.sections ?? []) : [],
    part: exam.courseId ? (exam.part ?? null) : null,
  };
}

function fromJson(json: OwnExamJson): OwnExam {
  return {
    id: json.id,
    term: json.term,
    examType: json.exam_type,
    title: json.title,
    code: json.code,
    date: json.exam_date,
    start: json.start_time.slice(0, 5),
    end: json.end_time.slice(0, 5),
    room: json.room,
    note: json.note,
    ...(json.course_id ? { courseId: json.course_id, suffix: json.course_suffix } : {}),
    ...(json.course_id && json.sections?.length ? { sections: json.sections } : {}),
    ...(json.course_id && json.part ? { part: json.part } : {}),
  };
}

async function call(path: string, token: string, init: RequestInit = {}) {
  let response: Response;
  try {
    response = await fetch(path, {
      ...init,
      headers: { ...(init.body ? { "Content-Type": "application/json" } : {}), Authorization: `Bearer ${token}` },
    });
  } catch {
    throw new OwnApiError("network");
  }
  if (response.ok) return response;
  if (response.status === 401) throw new OwnApiError("unauthorized");
  let detail: unknown;
  try {
    detail = ((await response.json()) as { detail?: unknown }).detail;
  } catch {
    detail = undefined;
  }
  throw new OwnApiError(detail === "too_many" ? "too_many" : "unknown");
}

function readDemo(): OwnExam[] {
  try {
    const parsed: unknown = JSON.parse(localStorage.getItem(DEMO_KEY) ?? "[]");
    return Array.isArray(parsed) ? parsed.filter(isOwnExam) : [];
  } catch {
    return [];
  }
}

function writeDemo(list: OwnExam[]) {
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify(list));
  } catch {
    // Without storage the demo list lasts until the page is reloaded.
  }
}

export async function fetchOwnExams(token: string): Promise<OwnExam[]> {
  if (isDemo()) return readDemo();
  const body = (await (await call("/api/own", token)).json()) as { exams?: OwnExamJson[] };
  return (body.exams ?? []).map(fromJson).filter(isOwnExam);
}

export async function saveOwnExam(token: string, exam: OwnExam): Promise<OwnExam> {
  if (isDemo()) {
    const list = readDemo();
    const exists = list.some((item) => item.id === exam.id);
    if (!exists && list.length >= MAX_OWN) throw new OwnApiError("too_many");
    writeDemo(exists ? list.map((item) => (item.id === exam.id ? exam : item)) : [...list, exam]);
    return exam;
  }
  const response = await call(`/api/own/${encodeURIComponent(exam.id)}`, token, { method: "PUT", body: JSON.stringify(toBody(exam)) });
  return fromJson((await response.json()) as OwnExamJson);
}

export async function deleteOwnExam(token: string, id: string): Promise<void> {
  if (isDemo()) {
    writeDemo(readDemo().filter((item) => item.id !== id));
    return;
  }
  await call(`/api/own/${encodeURIComponent(id)}`, token, { method: "DELETE" });
}

export async function deleteOwnExamsForTerm(token: string, term: string): Promise<void> {
  if (isDemo()) {
    writeDemo(readDemo().filter((item) => item.term !== term));
    return;
  }
  await call(`/api/own?term=${encodeURIComponent(term)}`, token, { method: "DELETE" });
}
