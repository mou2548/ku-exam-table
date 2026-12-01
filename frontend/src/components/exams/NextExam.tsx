import { Clock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { weekdayDayMonth, type Lang } from "@/lib/dates";
import type { ExamEntry } from "@/lib/exams";
import { courseName } from "@/lib/names";

export function NextExam({ entry, lang }: { entry: ExamEntry; lang: Lang }) {
  const { t } = useTranslation();
  return (
    <a
      href={`#day-${entry.date}`}
      className="mb-3 flex items-start gap-3 rounded-xl border border-line-strong bg-accent-tint px-3.5 py-3 no-underline"
    >
      <Clock className="mt-0.5 size-5 shrink-0 text-accent-text" strokeWidth={1.75} aria-hidden />
      <span>
        <b className="font-bold">{t("exams.next")}:</b> {courseName(entry, lang, entry.code)},{" "}
        {weekdayDayMonth(entry.date, lang)}, <span className="tabular-nums">{entry.start}</span>
        {entry.rooms.length > 0 && (
          <>
            , <b className="font-bold tabular-nums">{entry.rooms.join(" / ")}</b>
          </>
        )}
      </span>
    </a>
  );
}
