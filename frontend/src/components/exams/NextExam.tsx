import { Clock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { useLang } from "@/hooks/useLang";
import { dayHref } from "@/lib/anchors";
import { courseName } from "@/lib/course";
import { weekdayDayMonth } from "@/lib/dates";
import type { ExamEntry } from "@/lib/exams";

export function NextExam({ entry, draft }: { entry: ExamEntry; draft?: boolean }) {
  const { t } = useTranslation();
  const lang = useLang();
  return (
    <a
      href={dayHref(entry.date)}
      className="mb-3 flex items-start gap-3 rounded-xl border border-line-strong bg-accent-tint px-3.5 py-3 no-underline"
    >
      <Clock className="mt-0.5 size-5 shrink-0 text-accent-text" aria-hidden />
      <span>
        <b className="font-bold">{t("exams.next")}:</b> {courseName(entry, lang, entry.code)},{" "}
        {weekdayDayMonth(entry.date, lang)}, <span className="tabular-nums">{entry.start}</span>
        {entry.rooms.length > 0 && (
          <>
            , <b className="font-bold tabular-nums">{entry.rooms.join(" / ")}</b>
          </>
        )}
        {draft && <span className="mt-0.5 block text-sm font-medium text-warn-ink">{t("exams.nextDraft")}</span>}
      </span>
    </a>
  );
}
