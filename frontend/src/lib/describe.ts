import type { TFunction } from "i18next";
import { courseName } from "./course";
import type { Lang } from "./dates";
import type { ExamEntry } from "./exams";

const SHOWN = 3;

export function describeEntries(entries: ExamEntry[], lang: Lang, t: TFunction) {
  const shown = entries.slice(0, SHOWN).map((entry) => `${courseName(entry, lang, entry.code)} ${entry.start}–${entry.end}`);
  const rest = entries.length - shown.length;
  return rest > 0 ? `${shown.join(", ")} ${t("own.andMore", { count: rest })}` : shown.join(", ");
}
