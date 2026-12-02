import { CircleAlert, MapPin, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import type { CalendarDay } from "@/lib/calendar";
import { dayMonth, longDate, weekdayShort, type Lang } from "@/lib/dates";
import { needsCheck } from "@/lib/exams";
import { courseName } from "@/lib/names";

interface Props {
  weeks: CalendarDay[][];
  overlapKeys: Set<string>;
  today: string;
  lang: Lang;
  onDay?: (iso: string) => void;
}

const MARK = "size-[13px]";

export function Calendar({ weeks, overlapKeys, today, lang, onDay }: Props) {
  const { t } = useTranslation();
  if (!weeks.length) return null;
  const firstIso = weeks[0][0].iso;
  return (
    <div
      role="group"
      aria-label={t("calendar.label")}
      className="mb-3.5 overflow-clip rounded-[14px] border border-line bg-surface shadow-card"
    >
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
            const Cell = has ? "a" : "div";
            return (
              <Cell
                key={day.iso}
                {...(has
                  ? {
                      href: `#day-${day.iso}`,
                      onClick: () => onDay?.(day.iso),
                      "aria-label": `${longDate(day.iso, lang)}, ${t("exams.exam", { count: day.entries.length })}${hasOverlap ? `, ${t("calendar.overlap")}` : ""}${hasCheck ? `, ${t("calendar.check")}` : ""}`,
                    }
                  : {})}
                className={cn(
                  "flex min-h-[68px] min-w-0 flex-col gap-[5px] border-l border-line p-1.5 text-ink no-underline first:border-l-0 md:min-h-28 md:p-1",
                  !has && "text-muted",
                  has && "hover:bg-surface-2",
                  day.iso < today && "bg-surface-2 text-muted",
                )}
              >
                <span
                  className={cn(
                    "min-w-[22px] self-start rounded-full px-[5px] text-center text-[13px] font-semibold tabular-nums",
                    !has && "font-normal",
                    isToday && "bg-accent font-bold text-accent-ink",
                  )}
                >
                  {label}
                </span>
                {has && (
                  <>
                    <span className={cn("flex flex-wrap items-center gap-1 md:hidden", day.iso < today && "grayscale")}>
                      {day.entries.map((entry) => (
                        <span key={entry.key} className={`tint-${entry.tint} block size-2.5 rounded-[3px] bg-[var(--ti)]`} />
                      ))}
                    </span>
                    <span className={cn("hidden flex-col gap-1 md:flex", day.iso < today && "grayscale")}>
                      {day.entries.map((entry) => (
                        <span
                          key={entry.key}
                          className={`tint-${entry.tint} flex flex-col overflow-hidden rounded-[5px] bg-[var(--tb)] px-1 py-1 text-[11px] leading-[1.4] tabular-nums text-[var(--ti)]`}
                        >
                          <span className="line-clamp-2 text-xs font-bold leading-[1.3]">{courseName(entry, lang, entry.code)}</span>
                          <span className="mt-0.5 flex items-center justify-between gap-1 whitespace-nowrap font-medium">
                            {entry.start}–{entry.end}
                            {overlapKeys.has(entry.key) ? (
                              <CircleAlert className={cn(MARK, "shrink-0 text-clash-ink")} strokeWidth={1.75} aria-hidden />
                            ) : (
                              needsCheck(entry) && <TriangleAlert className={cn(MARK, "shrink-0 text-warn-ink")} strokeWidth={1.75} aria-hidden />
                            )}
                          </span>
                          {entry.rooms.length > 0 && (
                            <span className="mt-0.5 flex items-center gap-0.5 font-normal opacity-80">
                              <MapPin className="size-[11px] shrink-0" strokeWidth={1.75} aria-hidden />
                              <span className="truncate">{entry.rooms.join(" / ")}</span>
                            </span>
                          )}
                        </span>
                      ))}
                    </span>
                    {(hasOverlap || hasCheck) && (
                      <span className="flex gap-[3px] md:hidden">
                        {hasOverlap && <CircleAlert className={cn(MARK, "text-clash-ink")} strokeWidth={1.75} aria-hidden />}
                        {hasCheck && <TriangleAlert className={cn(MARK, "text-warn-ink")} strokeWidth={1.75} aria-hidden />}
                      </span>
                    )}
                  </>
                )}
              </Cell>
            );
          })}
        </div>
      ))}
      <div className="flex flex-wrap items-center gap-x-[18px] gap-y-1.5 border-t border-line px-3.5 py-2.5 text-[13px] text-muted">
        <span className="inline-flex items-center gap-1.5">
          <CircleAlert className="size-[15px] text-clash-ink" strokeWidth={1.75} aria-hidden />
          {t("calendar.overlap")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <TriangleAlert className="size-[15px] text-warn-ink" strokeWidth={1.75} aria-hidden />
          {t("calendar.check")}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <i aria-hidden className="inline-block size-4 rounded-full bg-accent" />
          {t("calendar.today")}
        </span>
      </div>
    </div>
  );
}
