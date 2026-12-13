import type { ClassItem, DocumentItem, ExamItem, ExamsResponse, MissingItem } from "@/lib/types";

/* Sample data for /demo and VITE_DEMO=1: one invented third-year Computer Engineering student. */

type Row = [
  course: string,
  suffix: string,
  en: string,
  th: string,
  section: string,
  type: string,
  date: string,
  from: string,
  to: string,
  room: string | null,
  doc: number,
  flags?: Partial<ExamItem>,
];

const final: Row[] = [
  ["01204321", "65", "Computer Networks", "เครือข่ายคอมพิวเตอร์", "1", "Lecture", "2027-03-15", "09:00", "12:00", "E11-S603", 2],
  ["01204437", "65", "Computer System Security", "ความมั่นคงของระบบคอมพิวเตอร์", "1", "Lecture", "2027-03-16", "13:00", "16:00", "E11-S604", 2],
  ["01355112", "67", "Academic English", "ภาษาอังกฤษเชิงวิชาการ", "1", "Lecture", "2027-03-18", "12:00", "14:00", "LH 4 - 506", 1],
  ["01204434", "65", "Parallel and Distributed Computing", "การคำนวณแบบขนานและแบบกระจาย", "1", "Lecture", "2027-03-18", "13:00", "16:00", "E703", 2],
  ["01204322", "65", "Embedded Systems", "ระบบสมองกลฝังตัว", "1", "Lecture", "2027-03-19", "09:00", "12:00", "E11-S601", 2],
];

const midterm: Row[] = [
  ["01204321", "65", "Computer Networks", "เครือข่ายคอมพิวเตอร์", "1", "Lecture", "2027-01-11", "09:00", "12:00", "E11-S603", 4],
  ["01355112", "67", "Academic English", "ภาษาอังกฤษเชิงวิชาการ", "1", "Lecture", "2027-01-12", "09:00", "11:00", "LH 4 - 1002", 3],
  ["01204437", "65", "Computer System Security", "ความมั่นคงของระบบคอมพิวเตอร์", "1", "Lecture", "2027-01-13", "13:00", "16:00", "E11-S604", 4],
  ["01204322", "65", "Embedded Systems", "ระบบสมองกลฝังตัว", "1", "Lecture", "2027-01-14", "09:00", "12:00", "E11-S601", 4],
  ["01204434", "65", "Parallel and Distributed Computing", "การคำนวณแบบขนานและแบบกระจาย", "1", "Lecture", "2027-01-15", "13:00", "16:00", "E703", 4],
];

function toItem(type: "midterm" | "final", row: Row): ExamItem {
  const [course, suffix, en, th, section, sectionType, date, from, to, room, doc, flags] = row;
  return {
    course_id: course,
    course_suffix: suffix,
    name_en: en,
    name_th: th,
    exam_type: type,
    section_code: section,
    section_type: sectionType,
    exam_date: date,
    start_time: `${from}:00`,
    end_time: `${to}:00`,
    room,
    building: null,
    dept_run: false,
    online_in_room: false,
    contact_instructor: false,
    check_again: false,
    document_id: doc,
    ...flags,
  };
}

const documents: DocumentItem[] = [
  { id: 1, exam_type: "final", publisher: "registrar", version_label: null, is_latest: true, fetched_at: "2026-11-28T10:00:00Z" },
  { id: 2, exam_type: "final", publisher: "eng", version_label: null, is_latest: true, fetched_at: "2026-12-01T09:00:00Z" },
  { id: 3, exam_type: "midterm", publisher: "registrar", version_label: null, is_latest: true, fetched_at: "2026-11-20T10:00:00Z" },
  { id: 4, exam_type: "midterm", publisher: "eng", version_label: null, is_latest: true, fetched_at: "2026-11-24T10:00:00Z" },
];

const unlisted: [string, string, string, string][] = [["01999111", "67", "Knowledge of the Land", "ศาสตร์แห่งแผ่นดิน"]];

function missingFor(type: "midterm" | "final", rows: Row[]): MissingItem[] {
  const courses = new Map<string, [string, string, string, string]>();
  for (const [course, suffix, en, th] of rows) courses.set(`${course}|${suffix}`, [course, suffix, en, th]);
  if (type === "final") for (const item of unlisted) courses.set(`${item[0]}|${item[1]}`, item);
  return documents
    .filter((document) => document.exam_type === type)
    .flatMap((document) =>
      [...courses.values()]
        .filter(([course, suffix]) => !rows.some((row) => row[10] === document.id && row[0] === course && row[1] === suffix))
        .map(([course, suffix, en, th]) => ({
          course_id: course,
          course_suffix: suffix,
          name_en: en,
          name_th: th,
          exam_type: type,
          needs_check: false,
          document_id: document.id,
        })),
    );
}

const missing: MissingItem[] = [...missingFor("midterm", midterm), ...missingFor("final", final)];

const classes: ClassItem[] = [
  ["01355112", "67", "Academic English", "ภาษาอังกฤษเชิงวิชาการ", "1", "Lecture", "MON", "9:00", "12:00", "LH4-506"],
  ["01204437", "65", "Computer System Security", "ความมั่นคงของระบบคอมพิวเตอร์", "1", "Lecture", "MON", "13:00", "16:00", "E11-S604"],
  ["01204321", "65", "Computer Networks", "เครือข่ายคอมพิวเตอร์", "1", "Lecture", "TUE", "9:30", "11:30", "E11-S603"],
  ["01204321", "65", "Computer Networks", "เครือข่ายคอมพิวเตอร์", "11", "Laboratory", "TUE", "12:30", "15:30", "E603"],
  ["01204322", "65", "Embedded Systems", "ระบบสมองกลฝังตัว", "1", "Lecture", "WED", "9:00", "12:00", "E11-S601"],
  ["01999111", "67", "Knowledge of the Land", "ศาสตร์แห่งแผ่นดิน", "1", "Lecture", "THU", "13:00", "15:00", "LH 2 - 101"],
  ["01204434", "65", "Parallel and Distributed Computing", "การคำนวณแบบขนานและแบบกระจาย", "1", "Lecture", "FRI", "13:00", "16:00", "E703"],
].map(([id, suffix, en, th, section, type, day, from, to, room]) => ({
  course_id: id,
  course_suffix: suffix,
  section_code: section,
  section_type: type,
  day,
  time_from: from,
  time_to: to,
  room,
  name_en: en,
  name_th: th,
  teacher: null,
}));

export function sampleResponse(): ExamsResponse {
  return {
    token: "demo-token",
    student_code: "6700000000",
    term: "2569/2",
    exams: [...midterm.map((row) => toItem("midterm", row)), ...final.map((row) => toItem("final", row))],
    missing,
    documents,
    classes,
  };
}
