import { addDays, parseISO } from "./dates";
import { courseCode, tintFor, type Tint } from "./exams";
import type { ClassItem } from "./types";

const DAY_CODES = ["MON", "TUE", "WED", "THU", "FRI", "SAT", "SUN"];
const REFERENCE_MONDAY = "2027-03-15";

export interface ClassEntry {
  key: string;
  courseId: string;
  suffix: string | null;
  code: string;
  nameEn: string | null;
  nameTh: string | null;
  sectionCode: string;
  sectionType: string;
  day: number | null;
  start: string;
  end: string;
  room: string | null;
  contactInstructor: boolean;
  teacher: string | null;
  tint: Tint;
}

export interface ClassDay {
  day: number | null;
  entries: ClassEntry[];
}

export function normalizeTime(value: string) {
  const [hours, minutes] = value.trim().split(":");
  return `${hours.padStart(2, "0")}:${(minutes ?? "00").padStart(2, "0")}`;
}

function dayIndex(code: string) {
  const index = DAY_CODES.indexOf(code.trim().toUpperCase().slice(0, 3));
  return index === -1 ? null : index;
}

function isContactRoom(room: string | null) {
  return /^contact\s+(teacher|instructor|lecturer)$/i.test(room?.trim() ?? "");
}

export function parseClasses(items: ClassItem[]): ClassEntry[] {
  return items
    .map((item) => ({
      key: [item.course_id, item.course_suffix, item.section_code, item.section_type, item.day, item.time_from].join("|"),
      courseId: item.course_id,
      suffix: item.course_suffix,
      code: courseCode(item.course_id, item.course_suffix),
      nameEn: item.name_en,
      nameTh: item.name_th,
      sectionCode: item.section_code,
      sectionType: item.section_type,
      day: dayIndex(item.day),
      start: normalizeTime(item.time_from),
      end: normalizeTime(item.time_to),
      room: isContactRoom(item.room) ? null : item.room?.trim() || null,
      contactInstructor: isContactRoom(item.room),
      teacher: item.teacher?.trim() || null,
      tint: tintFor(item.course_id),
    }))
    .sort((a, b) => a.start.localeCompare(b.start) || a.code.localeCompare(b.code));
}

export function groupByDay(entries: ClassEntry[]): ClassDay[] {
  const days: ClassDay[] = [];
  for (let day = 0; day < 7; day++) {
    const matching = entries.filter((entry) => entry.day === day);
    if (matching.length || day < 5) days.push({ day, entries: matching });
  }
  const unknown = entries.filter((entry) => entry.day === null);
  if (unknown.length) days.push({ day: null, entries: unknown });
  return days;
}

export function weekdayIndex(iso: string) {
  return (parseISO(iso).getUTCDay() + 6) % 7;
}

export function referenceDay(day: number) {
  return addDays(REFERENCE_MONDAY, day);
}
