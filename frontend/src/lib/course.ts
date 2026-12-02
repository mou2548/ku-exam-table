import type { TFunction } from "i18next";
import type { Lang } from "./dates";

export const TINTS = ["blue", "sky", "teal", "indigo", "violet", "slate"] as const;
export type Tint = (typeof TINTS)[number];

export function tintFor(courseId: string): Tint {
  let sum = 0;
  for (const char of courseId) sum = (sum * 31 + char.charCodeAt(0)) % 997;
  return TINTS[sum % TINTS.length];
}

export function courseCode(courseId: string, suffix: string | null) {
  return suffix ? `${courseId}-${suffix}` : courseId;
}

export function courseName(names: { nameEn: string | null; nameTh: string | null }, lang: Lang, fallback: string) {
  const preferred = lang === "th" ? names.nameTh : names.nameEn;
  const other = lang === "th" ? names.nameEn : names.nameTh;
  return preferred || other || fallback;
}

export function sectionLabel(sectionType: string, t: TFunction) {
  return sectionType.toLowerCase().startsWith("lab") ? t("exams.laboratory") : t("exams.lecture");
}
