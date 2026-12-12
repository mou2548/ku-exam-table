import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { useEffect, useRef, useState, type ComponentProps, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { PickerTrigger } from "@/components/ui/picker-trigger";
import { useLang } from "@/hooks/useLang";
import { cn } from "@/lib/cn";
import { addDays, formatDate, longDate, monthName, weekdayShort } from "@/lib/dates";
import { monthGrid, monthStart, sameDayInMonth } from "@/lib/pickers";

interface ButtonProps extends Omit<ComponentProps<typeof PickerTrigger>, "icon" | "text" | "placeholder"> {
  value: string;
}

interface PanelProps {
  value: string;
  onChange: (iso: string) => void;
  today: string;
  monthHint: string;
  marked?: ReadonlyMap<string, number>;
  onClose: () => void;
}

const SUNDAY = "2027-03-14";

export function DateButton({ value, ...props }: ButtonProps) {
  const { t } = useTranslation();
  const lang = useLang();
  const text = value ? formatDate(value, lang, { weekday: "short", day: "numeric", month: "short", year: "numeric" }) : "";
  return <PickerTrigger icon={CalendarDays} text={text} placeholder={t("own.chooseDate")} {...props} />;
}

export function DatePanel({ value, onChange, today, monthHint, marked, onClose }: PanelProps) {
  const { t } = useTranslation();
  const lang = useLang();
  const [cursor, setCursor] = useState(value || monthHint);
  const root = useRef<HTMLDivElement>(null);
  const movedByKeys = useRef(true);
  const view = monthStart(cursor);
  const cells = monthGrid(view);

  useEffect(() => {
    if (!movedByKeys.current) return;
    root.current?.querySelector<HTMLButtonElement>(`[data-iso="${cursor}"]`)?.focus({ preventScroll: true });
  }, [cursor]);

  function turnMonth(step: number) {
    movedByKeys.current = false;
    setCursor(sameDayInMonth(cursor, step));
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
      event.stopPropagation();
      onClose();
      return;
    }
    if (moves[event.key]) {
      event.preventDefault();
      movedByKeys.current = true;
      setCursor(moves[event.key]);
    }
  }

  return (
    <div ref={root} role="group" aria-label={t("own.date")} onKeyDown={keys} className="px-2 pb-1 pt-2">
      <div className="mb-1 flex items-center justify-between">
        <Button variant="bare" size="icon" className="rounded-lg" aria-label={t("own.prevMonth")} onClick={() => turnMonth(-1)}>
          <ChevronLeft className="size-5" aria-hidden />
        </Button>
        <span aria-live="polite" className="font-bold">
          {monthName(view, lang)}
        </span>
        <Button variant="bare" size="icon" className="rounded-lg" aria-label={t("own.nextMonth")} onClick={() => turnMonth(1)}>
          <ChevronRight className="size-5" aria-hidden />
        </Button>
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
          const count = marked?.get(cell.iso) ?? 0;
          return (
            <button
              key={cell.iso}
              type="button"
              data-iso={cell.iso}
              tabIndex={cell.iso === cursor ? 0 : -1}
              aria-label={count ? `${longDate(cell.iso, lang)}, ${t("exams.exam", { count })}` : longDate(cell.iso, lang)}
              aria-pressed={selected}
              aria-current={cell.iso === today ? "date" : undefined}
              onClick={() => onChange(cell.iso)}
              className={cn(
                "press relative flex min-h-11 items-center justify-center rounded-lg tabular-nums hover:bg-surface-2",
                !cell.inMonth && "text-muted",
                cell.iso === today && "font-bold shadow-[inset_0_0_0_1.5px_var(--field-line)]",
                selected && "bg-accent font-bold text-accent-ink opacity-100 shadow-none hover:bg-accent",
              )}
            >
              {cell.day}
              {count > 0 && <i aria-hidden className="absolute bottom-1.5 size-1.5 rounded-full bg-current" />}
            </button>
          );
        })}
      </div>
      <div className="flex justify-between px-1 pt-1">
        <Button variant="link" className="px-3 hover:bg-surface-2" onClick={() => onChange(today)}>
          {t("calendar.today")}
        </Button>
      </div>
    </div>
  );
}
