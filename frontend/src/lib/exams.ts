import { clockTime, minutes } from "./dates";
import type { DocumentItem, ExamItem, ExamType, MissingItem } from "./types";

export const TINTS = ["blue", "sky", "teal", "indigo", "violet", "slate"] as const;
export type Tint = (typeof TINTS)[number];

export interface ExamEntry {
  key: string;
  courseId: string;
  suffix: string | null;
  code: string;
  nameEn: string | null;
  nameTh: string | null;
  examType: ExamType;
  sectionCode: string;
  sectionType: string;
  date: string;
  start: string;
  end: string;
  rooms: string[];
  deptRun: boolean;
  onlineInRoom: boolean;
  contactInstructor: boolean;
  checkAgain: boolean;
  documentIds: number[];
  tint: Tint;
  own: boolean;
  note: string;
  ownId?: string;
}

export function tintFor(courseId: string): Tint {
  let sum = 0;
  for (const char of courseId) sum = (sum * 31 + char.charCodeAt(0)) % 997;
  return TINTS[sum % TINTS.length];
}

export function courseCode(courseId: string, suffix: string | null) {
  return suffix ? `${courseId}-${suffix}` : courseId;
}

export function needsCheck(entry: ExamEntry) {
  return entry.checkAgain || entry.rooms.length > 1 || entry.contactInstructor;
}

function slotKey(item: ExamItem) {
  return [item.course_id, item.course_suffix, item.exam_date, item.start_time, item.end_time].join("|");
}

export function groupExams(items: ExamItem[]): ExamEntry[] {
  const entries = new Map<string, ExamEntry>();
  for (const item of items) {
    const key = slotKey(item);
    const existing = entries.get(key);
    if (existing) {
      if (item.room && !existing.rooms.includes(item.room)) existing.rooms.push(item.room);
      existing.checkAgain ||= item.check_again;
      existing.deptRun ||= item.dept_run;
      existing.onlineInRoom ||= item.online_in_room;
      existing.contactInstructor ||= item.contact_instructor;
      if (!existing.documentIds.includes(item.document_id)) existing.documentIds.push(item.document_id);
      continue;
    }
    entries.set(key, {
      key,
      courseId: item.course_id,
      suffix: item.course_suffix,
      code: courseCode(item.course_id, item.course_suffix),
      nameEn: item.name_en,
      nameTh: item.name_th,
      examType: item.exam_type,
      sectionCode: item.section_code,
      sectionType: item.section_type,
      date: item.exam_date,
      start: clockTime(item.start_time),
      end: clockTime(item.end_time),
      rooms: item.room ? [item.room] : [],
      deptRun: item.dept_run,
      onlineInRoom: item.online_in_room,
      contactInstructor: item.contact_instructor,
      checkAgain: item.check_again,
      documentIds: [item.document_id],
      tint: tintFor(item.course_id),
      own: false,
      note: "",
    });
  }
  return [...entries.values()].sort(
    (a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.code.localeCompare(b.code),
  );
}

export interface Overlaps {
  pairs: [ExamEntry, ExamEntry][];
  keys: Set<string>;
}

export function findOverlaps(entries: ExamEntry[]): Overlaps {
  const pairs: [ExamEntry, ExamEntry][] = [];
  const keys = new Set<string>();
  entries.forEach((a, index) => {
    for (const b of entries.slice(index + 1)) {
      if (a.date !== b.date || a.courseId === b.courseId) continue;
      if (minutes(a.start) < minutes(b.end) && minutes(b.start) < minutes(a.end)) {
        pairs.push([a, b]);
        keys.add(a.key);
        keys.add(b.key);
      }
    }
  });
  return { pairs, keys };
}

export function nextExam(entries: ExamEntry[], today: string, time = "00:00") {
  return entries.find((entry) => entry.date > today || (entry.date === today && entry.end > time));
}

export function defaultTerm(byType: Record<ExamType, ExamEntry[]>, today: string): ExamType {
  const upcoming = (type: ExamType) => byType[type].some((entry) => entry.date >= today);
  if (upcoming("midterm")) return "midterm";
  if (upcoming("final")) return "final";
  return byType.final.length || !byType.midterm.length ? "final" : "midterm";
}

export function versionKey(document: DocumentItem) {
  return `${document.exam_type}|${document.publisher}`;
}

export function selectDocuments(documents: DocumentItem[], chosen: Record<string, number>) {
  const groups = new Map<string, DocumentItem[]>();
  for (const document of documents) {
    const key = versionKey(document);
    groups.set(key, [...(groups.get(key) ?? []), document]);
  }
  return [...groups].map(
    ([key, versions]) =>
      versions.find((document) => document.id === chosen[key]) ??
      versions.find((document) => document.is_latest) ??
      versions[0],
  );
}

export function visibleMissing(missing: MissingItem[], selected: DocumentItem[]): MissingItem[] {
  const chosen = new Set(selected.map((document) => document.id));
  const perType = new Map<ExamType, number>();
  for (const document of selected) perType.set(document.exam_type, (perType.get(document.exam_type) ?? 0) + 1);
  const courses = new Map<string, { item: MissingItem; count: number }>();
  for (const item of missing) {
    if (!chosen.has(item.document_id)) continue;
    const key = [item.exam_type, item.course_id, item.course_suffix].join("|");
    const seen = courses.get(key);
    if (seen) {
      seen.count += 1;
      seen.item = { ...seen.item, needs_check: seen.item.needs_check || item.needs_check };
    } else courses.set(key, { item, count: 1 });
  }
  return [...courses.values()]
    .filter(({ item, count }) => count === perType.get(item.exam_type))
    .map(({ item }) => item);
}

export function overlapPartners(overlaps: Overlaps) {
  const partners = new Map<string, ExamEntry[]>();
  for (const [a, b] of overlaps.pairs) {
    partners.set(a.key, [...(partners.get(a.key) ?? []), b]);
    partners.set(b.key, [...(partners.get(b.key) ?? []), a]);
  }
  return partners;
}
