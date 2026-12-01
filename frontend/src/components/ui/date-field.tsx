import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import { addDays, formatDate, longDate, monthName, weekdayShort, type Lang } from "@/lib/dates";
import { monthGrid, monthStart, sameDayInMonth } from "@/lib/pickers";

interface Props {
  id: string;
  name: string;
  value: string;
  onChange: (iso: string) => void;
  lang: Lang;
  today: string;
  monthHint: string;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}

const SUNDAY = "2027-03-14";

export function DateField({ id, name, value, onChange, lang, today, monthHint, invalid, describedBy, className }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [cursor, setCursor] = useState(value || monthHint);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const view = monthStart(cursor);
  const cells = monthGrid(view);

  useEffect(() => {
    if (!open) return;
    root.current?.querySelector<HTMLButtonElement>(`[data-iso="${cursor}"]`)?.focus();
  }, [open, cursor]);

  useEffect(() => {
    if (!open) return;
    function outside(event: MouseEvent) {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  function toggle() {
    if (!open) setCursor(value || monthHint);
    setOpen((now) => !now);
  }

  function choose(iso: string) {
    onChange(iso);
    setOpen(false);
    trigger.current?.focus();
  }

  function keys(event: KeyboardEvent) {
    const moves: Record<string, string> = {
      ArrowLeft: addDays(cursor, -1),
      ArrowRight: addDays(cursor, 1),
      ArrowUp: addDays(cursor, -7),
      ArrowDown: addDays(cursor, 7),
      PageUp: sameDayInMonth(cursor, -1),
      PageDown: sameDayInMonth(cursor, 1),
    };
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
      return;
    }
    if (moves[event.key]) {
      event.preventDefault();
      setCursor(moves[event.key]);
    }
  }

  return (
    <div ref={root} className={cn("relative", className)}>
      <button
        ref={trigger}
        type="button"
        id={id}
        name={name}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-invalid={invalid}
        aria-describedby={describedBy}
        onClick={toggle}
        className="press flex min-h-11 w-full items-center justify-between gap-2 rounded-[10px] border border-field-line bg-surface px-3 text-left hover:bg-surface-2 aria-[invalid=true]:border-clash-ink"
      >
        <span className={cn("tabular-nums", !value && "text-muted")}>
          {value ? formatDate(value, lang, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : t("own.chooseDate")}
        </span>
        <CalendarDays className="size-5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
      </button>
      {open && (
        <div role="dialog" aria-label={t("own.date")} onKeyDown={keys} className="rise mt-2 rounded-xl border border-line-strong bg-surface p-2 shadow-card md:absolute md:left-0 md:top-full md:z-30 md:w-[340px]">
          <div className="mb-1 flex items-center justify-between">
            <button
              type="button"
              aria-label={t("own.prevMonth")}
              onClick={() => setCursor(sameDayInMonth(cursor, -1))}
              className="press flex size-11 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
            >
              <ChevronLeft className="size-5" strokeWidth={1.75} aria-hidden />
            </button>
            <span aria-live="polite" className="font-bold">
              {monthName(view, lang)}
            </span>
            <button
              type="button"
              aria-label={t("own.nextMonth")}
              onClick={() => setCursor(sameDayInMonth(cursor, 1))}
              className="press flex size-11 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-ink"
            >
              <ChevronRight className="size-5" strokeWidth={1.75} aria-hidden />
            </button>
          </div>
          <div className="grid grid-cols-7 text-center text-[13px] font-semibold text-muted">
            {Array.from({ length: 7 }, (_, index) => (
              <span key={index} className="py-1">
                {weekdayShort(addDays(SUNDAY, index), lang)}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-7">
            {cells.map((cell) => {
              const selected = cell.iso === value;
              return (
                <button
                  key={cell.iso}
                  type="button"
                  data-iso={cell.iso}
                  tabIndex={cell.iso === cursor ? 0 : -1}
                  aria-label={longDate(cell.iso, lang)}
                  aria-pressed={selected}
                  aria-current={cell.iso === today ? "date" : undefined}
                  onClick={() => choose(cell.iso)}
                  className={cn(
                    "press flex min-h-11 items-center justify-center rounded-lg tabular-nums hover:bg-surface-2",
                    !cell.inMonth && "text-muted opacity-60",
                    cell.iso === today && "font-bold shadow-[inset_0_0_0_1.5px_var(--field-line)]",
                    selected && "bg-accent font-bold text-accent-ink opacity-100 shadow-none hover:bg-accent",
                  )}
                >
                  {cell.day}
                </button>
              );
            })}
          </div>
          <div className="flex justify-between px-1 pt-1">
            <button
              type="button"
              onClick={() => choose(today)}
              className="press min-h-11 rounded-lg px-3 font-semibold underline underline-offset-[3px] hover:bg-surface-2"
            >
              {t("calendar.today")}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
