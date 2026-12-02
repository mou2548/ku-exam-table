import type { ClassItem, DocumentItem, ExamItem, ExamsResponse, MissingItem } from "@/lib/types";

export function exam(overrides: Partial<ExamItem> = {}): ExamItem {
  return {
    course_id: "01419211",
    course_suffix: "67",
    name_en: "Calculus I",
    name_th: "แคลคูลัส 1",
    exam_type: "final",
    section_code: "1",
    section_type: "Lecture",
    exam_date: "2027-03-17",
    start_time: "09:00:00",
    end_time: "11:00:00",
    room: "LH 1 - 331",
    building: null,
    dept_run: false,
    online_in_room: false,
    contact_instructor: false,
    check_again: false,
    document_id: 1,
    ...overrides,
  };
}

export function missing(overrides: Partial<MissingItem> = {}): MissingItem {
  return {
    course_id: "01005101",
    course_suffix: "67",
    name_en: "Thai for Communication",
    name_th: "ภาษาไทยเพื่อการสื่อสาร",
    exam_type: "final",
    needs_check: false,
    document_id: 1,
    ...overrides,
  };
}

export function document(overrides: Partial<DocumentItem> = {}): DocumentItem {
  return {
    id: 1,
    exam_type: "final",
    publisher: "registrar",
    version_label: null,
    is_latest: true,
    fetched_at: "2026-11-28T10:00:00Z",
    ...overrides,
  };
}

export function classItem(overrides: Partial<ClassItem> = {}): ClassItem {
  return {
    course_id: "01419211",
    course_suffix: "67",
    section_code: "1",
    section_type: "Lecture",
    day: "MON",
    time_from: "9:00",
    time_to: "12:00",
    room: "LH4-506",
    name_en: "Calculus I",
    name_th: "แคลคูลัส 1",
    teacher: "A. Teacher",
    ...overrides,
  };
}

export function response(overrides: Partial<ExamsResponse> = {}): ExamsResponse {
  return {
    token: "test-token",
    student_code: "6810200000",
    term: "2569/2",
    exams: [exam()],
    missing: [],
    documents: [document()],
    classes: [],
    ...overrides,
  };
}
