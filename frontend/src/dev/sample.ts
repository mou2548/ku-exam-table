import type { ClassItem, DocumentItem, ExamItem, ExamsResponse, MissingItem } from "@/lib/types";

/* Sample data for the demo mode (VITE_DEMO=1). Names, rooms and dates are invented. */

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
  ["01204437", "65", "Computer System Security", "ความมั่นคงของระบบคอมพิวเตอร์", "1", "Lecture", "2027-03-15", "13:00", "16:00", "E11-S604", 2],
  ["01403111", "67", "General Chemistry", "เคมีทั่วไป", "12", "Lecture", "2027-03-15", "14:30", "16:30", "LH 3 - 303", 1],
  ["01419211", "67", "Calculus I", "แคลคูลัส 1", "2", "Lecture", "2027-03-17", "09:00", "11:00", "LH 4 - 1002", 1, { check_again: true }],
  ["01419211", "67", "Calculus I", "แคลคูลัส 1", "2", "Lecture", "2027-03-17", "09:00", "11:00", "LH 4 - 505", 1, { check_again: true }],
  ["01355208", "67", "Reading Skills", "ทักษะการอ่าน", "2", "Lecture", "2027-03-18", "12:00", "14:00", null, 1, { dept_run: true }],
  ["01402313", "67", "Biochemistry", "ชีวเคมี", "1", "Lecture", "2027-03-19", "14:30", "16:30", "LH 4 - 506", 1, { check_again: true }],
  ["01123111", "67", "Physics Laboratory", "ปฏิบัติการฟิสิกส์", "11", "Laboratory", "2027-03-22", "09:00", "11:00", null, 1, { contact_instructor: true }],
  ["01417112", "67", "Calculus II", "แคลคูลัส 2", "1", "Lecture", "2027-03-23", "12:00", "14:00", "SC 45 - 301", 1],
  ["01403111", "67", "General Chemistry", "เคมีทั่วไป", "12", "Lecture", "2027-03-15", "14:30", "16:30", "LH 3 - 301", 5],
  ["01419211", "67", "Calculus I", "แคลคูลัส 1", "2", "Lecture", "2027-03-16", "09:00", "11:00", "LH 4 - 1001", 5],
  ["01417112", "67", "Calculus II", "แคลคูลัส 2", "1", "Lecture", "2027-03-23", "12:00", "14:00", "SC 45 - 301", 5],
];

const midterm: Row[] = [
  ["01204321", "65", "Computer Networks", "เครือข่ายคอมพิวเตอร์", "1", "Lecture", "2027-01-09", "08:00", "11:00", "E11-S603", 4],
  ["01419211", "67", "Calculus I", "แคลคูลัส 1", "2", "Lecture", "2027-01-11", "09:00", "11:00", "LH 1 - 331", 3],
  ["01403111", "67", "General Chemistry", "เคมีทั่วไป", "12", "Lecture", "2027-01-12", "14:30", "16:30", "LH 3 - 303", 3],
  ["01417112", "67", "Calculus II", "แคลคูลัส 2", "1", "Lecture", "2027-01-14", "12:00", "14:00", "SC 45 - 301", 3],
  ["01204437", "65", "Computer System Security", "ความมั่นคงของระบบคอมพิวเตอร์", "1", "Lecture", "2027-01-15", "16:00", "19:00", "E11-S604", 4],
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
  { id: 1, exam_type: "final", publisher: "registrar", version_label: null, is_draft: true, is_latest: true, fetched_at: "2026-11-28T10:00:00Z" },
  { id: 5, exam_type: "final", publisher: "registrar", version_label: null, is_draft: true, is_latest: false, fetched_at: "2026-11-20T10:00:00Z" },
  { id: 2, exam_type: "final", publisher: "eng", version_label: null, is_draft: false, is_latest: true, fetched_at: "2026-12-01T09:00:00Z" },
  { id: 3, exam_type: "midterm", publisher: "registrar", version_label: null, is_draft: false, is_latest: true, fetched_at: "2026-11-20T10:00:00Z" },
  { id: 4, exam_type: "midterm", publisher: "eng", version_label: null, is_draft: false, is_latest: true, fetched_at: "2026-11-24T10:00:00Z" },
];

const unlisted: [string, string, string, string][] = [
  ["01101371", "67", "Statistics for Life Sciences", "สถิติสำหรับวิทยาศาสตร์ชีวภาพ"],
  ["01005101", "67", "Thai for Communication", "ภาษาไทยเพื่อการสื่อสาร"],
];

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
          needs_check: document.id === 1 && course === "01101371",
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
    student_code: "6800000000",
    term: "2569/2",
    exams: [...midterm.map((row) => toItem("midterm", row)), ...final.map((row) => toItem("final", row))],
    missing,
    documents,
    classes,
  };
}
