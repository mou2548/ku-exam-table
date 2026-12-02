import { buildWeeks } from "./calendar";
import { courseCode, courseName } from "./course";
import type { Lang } from "./dates";
import { courseSlot, defaultExamType, findOverlaps, groupExams, nextExam, overlapPartners, selectDocuments, visibleMissing, type ExamEntry, type OfficialEntry } from "./exams";
import { coversMissing, ownToEntry, type CourseChoice, type OwnExam } from "./own";
import type { ExamsResponse, ExamType } from "./types";

interface Input {
  data: ExamsResponse;
  chosen: Record<string, number>;
  own: OwnExam[];
  ownLoading?: boolean;
  type: ExamType;
  today: string;
  time?: string;
  lang: Lang;
}

function entriesByType(data: ExamsResponse, chosen: Record<string, number>) {
  const selected = selectDocuments(data.documents, chosen);
  const selectedIds = new Set(selected.map((document) => document.id));
  const entries = groupExams(data.exams.filter((item) => selectedIds.has(item.document_id)));
  const byType = {
    midterm: entries.filter((entry) => entry.examType === "midterm"),
    final: entries.filter((entry) => entry.examType === "final"),
  };
  return { selected, selectedIds, byType };
}

export function initialExamType(data: ExamsResponse, today: string): ExamType {
  return defaultExamType(entriesByType(data, {}).byType, today);
}

function byTime(a: ExamEntry, b: ExamEntry) {
  return a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.code.localeCompare(b.code);
}

function withOwn(official: OfficialEntry[], own: OwnExam[]) {
  const slots = new Map<string, OfficialEntry>();
  for (const entry of official) if (entry.soleSlot) slots.set(courseSlot(entry), entry);
  const replaced = new Set<string>();
  const mine = own.map((exam) => {
    const original = exam.courseId ? slots.get(courseSlot({ courseId: exam.courseId, suffix: exam.suffix ?? null, examType: exam.examType })) : undefined;
    if (original) replaced.add(original.key);
    return ownToEntry(exam, original);
  });
  return [...official.filter((entry) => !replaced.has(entry.key)), ...mine].sort(byTime);
}

export function buildExamView({ data, chosen, own, ownLoading, type, today, time, lang }: Input) {
  const { selected, selectedIds, byType } = entriesByType(data, chosen);
  const ownForTerm = own.filter((item) => item.term === data.term);
  const scheduled = {
    midterm: withOwn(byType.midterm, ownForTerm.filter((item) => item.examType === "midterm")),
    final: withOwn(byType.final, ownForTerm.filter((item) => item.examType === "final")),
  };
  const current = scheduled[type];
  const upcoming = current.filter((entry) => entry.date >= today);
  const overlaps = findOverlaps(upcoming);
  const days = [...new Set(current.map((entry) => entry.date))];
  const earlierDays = days.filter((iso) => iso < today);
  const documents = data.documents.filter((document) => document.exam_type === type);
  const unscheduled = ownLoading ? [] : visibleMissing(data.missing, selected).filter((item) => !coversMissing(own, item, data.term));
  const choices: CourseChoice[] = unscheduled.map((item) => ({
    courseId: item.course_id,
    suffix: item.course_suffix,
    code: courseCode(item.course_id, item.course_suffix),
    title: courseName({ nameEn: item.name_en, nameTh: item.name_th }, lang, item.course_id),
    examType: item.exam_type,
  }));

  return {
    selectedIds,
    ownForTerm,
    current,
    scheduled,
    upcoming,
    overlaps,
    partners: overlapPartners(overlaps),
    next: nextExam(current, today, time),
    weeks: buildWeeks(current),
    days,
    earlierDays,
    hasUpcomingDays: earlierDays.length < days.length,
    documents,
    missing: unscheduled.filter((item) => item.exam_type === type),
    choices,
  };
}
