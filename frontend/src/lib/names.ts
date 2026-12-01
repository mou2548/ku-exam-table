import type { Lang } from "./dates";

export function courseName(
  names: { nameEn: string | null; nameTh: string | null },
  lang: Lang,
  fallback: string,
) {
  const preferred = lang === "th" ? names.nameTh : names.nameEn;
  const other = lang === "th" ? names.nameEn : names.nameTh;
  return preferred || other || fallback;
}
