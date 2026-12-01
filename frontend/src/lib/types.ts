export type ExamType = "midterm" | "final";

export interface ExamItem {
  course_id: string;
  course_suffix: string | null;
  name_en: string | null;
  name_th: string | null;
  exam_type: ExamType;
  section_code: string;
  section_type: string;
  exam_date: string;
  start_time: string;
  end_time: string;
  room: string | null;
  building: string | null;
  dept_run: boolean;
  online_in_room: boolean;
  contact_instructor: boolean;
  check_again: boolean;
  document_id: number;
}

export interface MissingItem {
  course_id: string;
  course_suffix: string | null;
  name_en: string | null;
  name_th: string | null;
  exam_type: ExamType;
  needs_check: boolean;
  document_id: number;
}

export interface DocumentItem {
  id: number;
  exam_type: ExamType;
  publisher: string;
  version_label: string | null;
  is_draft: boolean;
  is_latest: boolean;
  fetched_at: string;
}

export interface ClassItem {
  course_id: string;
  course_suffix: string | null;
  section_code: string;
  section_type: string;
  day: string;
  time_from: string;
  time_to: string;
  room: string | null;
  name_en: string | null;
  name_th: string | null;
  teacher: string | null;
}

export interface ExamsResponse {
  student_code: string;
  term: string;
  exams: ExamItem[];
  missing: MissingItem[];
  documents: DocumentItem[];
  classes: ClassItem[];
}
