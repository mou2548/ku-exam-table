import { courseCode, tintFor, type Tint } from "./course";
import { clockTime, minutes } from "./dates";
import type { DocumentItem, ExamItem, ExamType, MissingItem } from "./types";

interface EntryBase {
  key: string;
  courseId: string;
  suffix: string | null;
  code: string;
  nameEn: string | null;
  nameTh: string | null;
  examType: ExamType;
  date: string;
  start: string;
  end: string;
  rooms: string[];
  tint: Tint;
  note: string;
}

export interface OfficialEntry extends EntryBase {
  kind: "official";
  sectionCode: string;
  sectionType: string;
  deptRun: boolean;
  onlineInRoom: boolean;
  contactInstructor: boolean;
  checkAgain: boolean;
  documentIds: number[];
  soleSlot: boolean;
}

export interface OwnEntry extends EntryBase {
  kind: "own";
  ownId: string;
  original?: OfficialEntry;
  part?: "lect" | "lab";
}

export type ExamEntry = OfficialEntry | OwnEntry;

export function byTime(a: ExamEntry, b: ExamEntry) {
  return a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.code.localeCompare(b.code);
}

export function canEdit(entry: ExamEntry) {
  return entry.kind === "own" || entry.soleSlot;
}

export function needsCheck(entry: ExamEntry) {
  return entry.kind === "official" && (entry.checkAgain || entry.rooms.length > 1 || entry.contactInstructor);
}

function slotKey(item: ExamItem) {
  return [item.course_id, item.course_suffix, item.exam_date, item.start_time, item.end_time].join("|");
}

export function groupExams(items: ExamItem[]): OfficialEntry[] {
  const entries = new Map<string, OfficialEntry>();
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
      kind: "official",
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
      soleSlot: true,
      tint: tintFor(item.course_id),
      note: "",
    });
  }
  const all = [...entries.values()];
  const perCourse = new Map<string, number>();
  for (const entry of all) perCourse.set(courseSlot(entry), (perCourse.get(courseSlot(entry)) ?? 0) + 1);
  for (const entry of all) entry.soleSlot = perCourse.get(courseSlot(entry)) === 1;
  return all.sort(byTime);
}

export function courseSlot(entry: Pick<EntryBase, "courseId" | "suffix" | "examType">) {
  return [entry.courseId, entry.suffix, entry.examType].join("|");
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

export function examsOnDay(entries: ExamEntry[], date: string) {
  return date ? entries.filter((entry) => entry.date === date) : [];
}

interface Proposal {
  date: string;
  start: string;
  end: string;
  courseId?: string;
}

const CLOCK = /^\d{2}:\d{2}$/;

export function clashesWith(entries: ExamEntry[], { date, start, end, courseId }: Proposal) {
  if (!date || !CLOCK.test(start) || !CLOCK.test(end) || minutes(end) <= minutes(start)) return [];
  return examsOnDay(entries, date).filter(
    (entry) => entry.courseId !== courseId && minutes(start) < minutes(entry.end) && minutes(entry.start) < minutes(end),
  );
}

export function nextExam(entries: ExamEntry[], today: string, time = "00:00") {
  return entries.find((entry) => entry.date > today || (entry.date === today && entry.end > time));
}

export function defaultExamType(byType: Record<ExamType, ExamEntry[]>, today: string): ExamType {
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
