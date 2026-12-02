import { CircleAlert, MapPin, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Card } from "@/components/ui/card";
import { useLang } from "@/hooks/useLang";
import { cn } from "@/lib/cn";
import { dayHref } from "@/lib/anchors";
import type { CalendarDay } from "@/lib/calendar";
import { courseName } from "@/lib/course";
import { dayMonth, longDate, weekdayShort } from "@/lib/dates";
import { canEdit, needsCheck, type ExamEntry } from "@/lib/exams";

interface Props {
  weeks: CalendarDay[][];
  overlapKeys: Set<string>;
  today: string;
  onDay?: (iso: string) => void;
  onEntry?: (entry: ExamEntry) => void;
}

const MARK = "size-[13px]";

function Chip({ entry, overlapping, onEdit }: { entry: ExamEntry; overlapping: boolean; onEdit?: (entry: ExamEntry) => void }) {
  const { t } = useTranslation();
  const lang = useLang();
  const name = courseName(entry, lang, entry.code);
  const body = (
    <>
      <span className="line-clamp-2 text-xs font-bold leading-[1.3]">{name}</span>
      <span className="mt-0.5 flex items-center justify-between gap-1 whitespace-nowrap font-medium">
        {entry.start}–{entry.end}
        {overlapping ? (
          <CircleAlert className={cn(MARK, "shrink-0 text-clash-ink")} aria-hidden />
        ) : (
          needsCheck(entry) && <TriangleAlert className={cn(MARK, "shrink-0 text-warn-ink")} aria-hidden />
        )}
      </span>
      {entry.rooms.length > 0 && (
        <span className="mt-0.5 flex items-center gap-0.5 font-normal">
          <MapPin className="size-[11px] shrink-0" aria-hidden />
          <span className="truncate">{entry.rooms.join(" / ")}</span>
        </span>
      )}
    </>
  );
  const style = `tint-${entry.tint} flex flex-col overflow-hidden rounded-[5px] bg-[var(--tb)] px-1 py-1 text-left text-[11px] leading-[1.4] tabular-nums text-[var(--ti)]`;
  if (!onEdit || !canEdit(entry)) return <span className={style}>{body}</span>;
  return (
    <button
      type="button"
      onClick={() => onEdit(entry)}
      aria-label={t("calendar.editExam", { name, start: entry.start, end: entry.end })}
      className={cn(style, "press pointer-events-auto w-full hover:shadow-[inset_0_0_0_1.5px_var(--ti)]")}
    >
      {body}
    </button>
  );
}

export function Calendar({ weeks, overlapKeys, today, onDay, onEntry }: Props) {
  const { t } = useTranslation();
  const lang = useLang();
  if (!weeks.length) return null;
  const firstIso = weeks[0][0].iso;
  return (
    <Card role="group" aria-label={t("calendar.label")} className="mb-3.5 overflow-clip">
      <div className="grid grid-cols-7 border-b border-line bg-surface-2">
        {weeks[0].map((day) => (
          <span key={day.iso} className="px-1.5 py-2 text-center text-[13px] font-semibold text-muted">
            {weekdayShort(day.iso, lang)}
          </span>
        ))}
      </div>
      {weeks.map((week) => (
        <div key={week[0].iso} className="grid grid-cols-7 border-t border-line first:border-t-0">
          {week.map((day) => {
            const has = day.entries.length > 0;
            const hasOverlap = day.entries.some((entry) => overlapKeys.has(entry.key));
            const hasCheck = day.entries.some(needsCheck);
            const isToday = day.iso === today;
            const dayNumber = Number(day.iso.slice(8));
            const label = dayNumber === 1 || day.iso === firstIso ? dayMonth(day.iso, lang) : dayNumber;
            return (
              <div
                key={day.iso}
                className={cn(
                  "relative flex min-h-[68px] min-w-0 flex-col gap-[5px] border-l border-line p-1.5 text-ink first:border-l-0 md:min-h-28 md:p-1",
                  !has && "text-muted",
                  has && "hover:bg-surface-2",
                  day.iso < today && "bg-surface-2 text-muted",
                )}
              >
                {has && (
                  <a
                    href={dayHref(day.iso)}
                    onClick={() => onDay?.(day.iso)}
                    aria-label={`${longDate(day.iso, lang)}, ${t("exams.exam", { count: day.entries.length })}${hasOverlap ? `, ${t("calendar.overlap")}` : ""}${hasCheck ? `, ${t("calendar.check")}` : ""}`}
                    className="absolute inset-0"
                  />
                )}
                <span
                  className={cn(
                    "pointer-events-none relative min-w-[22px] self-start rounded-full px-[5px] text-center text-[13px] font-semibold tabular-nums",
                    !has && "font-normal",
                    isToday && "bg-accent font-bold text-accent-ink",
                  )}
                >
                  {label}
                </span>
                {has && (
                  <>
                    <span className={cn("pointer-events-none relative flex flex-wrap items-center gap-1 md:hidden", day.iso < today && "grayscale")}>
                      {day.entries.map((entry) => (
                        <span key={entry.key} className={`tint-${entry.tint} block size-2.5 rounded-[3px] bg-[var(--ti)]`} />
                      ))}
                    </span>
                    <span className={cn("pointer-events-none relative hidden flex-col gap-1 md:flex", day.iso < today && "grayscale")}>
                      {day.entries.map((entry) => (
                        <Chip key={entry.key} entry={entry} overlapping={overlapKeys.has(entry.key)} onEdit={onEntry} />
                      ))}
                    </span>
                    {(hasOverlap || hasCheck) && (
                      <span className="pointer-events-none relative flex gap-[3px] md:hidden">
                        {hasOverlap && <CircleAlert className={cn(MARK, "text-clash-ink")} aria-hidden />}
                        {hasCheck && <TriangleAlert className={cn(MARK, "text-warn-ink")} aria-hidden />}
                      </span>
                    )}
                  </>
                )}
              </div>
            );
          })}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-x-[18px] gap-y-1.5 border-t border-line px-3.5 py-2.5 text-[13px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <CircleAlert className="size-[15px] text-clash-ink" aria-hidden />
          {t("calendar.overlap")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <TriangleAlert className="size-[15px] text-warn-ink" aria-hidden />
          {t("calendar.check")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden className="inline-block size-4 rounded-full bg-accent" />
          {t("calendar.today")}
        </span>
      </div>
    </Card>
  );
}
