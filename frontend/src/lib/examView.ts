import { buildWeeks } from "./calendar";
import { courseCode, courseName } from "./course";
import type { Lang } from "./dates";
import { defaultExamType, findOverlaps, groupExams, nextExam, overlapPartners, selectDocuments, visibleMissing, type ExamEntry } from "./exams";
import { coversMissing, ownToEntry, type CourseChoice, type OwnExam } from "./own";
import type { ExamsResponse, ExamType } from "./types";

interface Input {
  data: ExamsResponse;
  chosen: Record<string, number>;
  own: OwnExam[];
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

export function buildExamView({ data, chosen, own, type, today, time, lang }: Input) {
  const { selected, selectedIds, byType } = entriesByType(data, chosen);
  const ownForTerm = own.filter((item) => item.term === data.term);
  const mine = ownForTerm.filter((item) => item.examType === type).map(ownToEntry);
  const current = [...byType[type], ...mine].sort(byTime);
  const scheduled = {
    midterm: [...byType.midterm, ...ownForTerm.filter((item) => item.examType === "midterm").map(ownToEntry)].sort(byTime),
    final: [...byType.final, ...ownForTerm.filter((item) => item.examType === "final").map(ownToEntry)].sort(byTime),
  };
  const upcoming = current.filter((entry) => entry.date >= today);
  const overlaps = findOverlaps(upcoming);
  const days = [...new Set(current.map((entry) => entry.date))];
  const earlierDays = days.filter((iso) => iso < today);
  const documents = data.documents.filter((document) => document.exam_type === type);
  const unscheduled = visibleMissing(data.missing, selected).filter((item) => !coversMissing(own, item, data.term));
  const draftIds = new Set(selected.filter((document) => document.exam_type === type && document.is_draft).map((document) => document.id));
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
    draftIds,
    choices,
  };
}
