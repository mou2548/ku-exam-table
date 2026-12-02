import { Info } from "lucide-react";
import { useEffect, useId, useMemo, useRef, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { Collapse } from "@/components/ui/collapse";
import { DateButton, DatePanel } from "@/components/ui/date-field";
import { Field } from "@/components/ui/field";
import { useLang } from "@/hooks/useLang";
import { dayMonth } from "@/lib/dates";
import { describeEntries } from "@/lib/describe";
import { examsOnDay, type ExamEntry } from "@/lib/exams";

interface Props {
  value: string;
  error?: string;
  open: boolean;
  today: string;
  monthHint: string;
  others: ExamEntry[];
  triggerRef: Ref<HTMLButtonElement>;
  onToggle: () => void;
  onSelect: (iso: string) => void;
  onClose: () => void;
}

export function DateSection({ value, error, open, today, monthHint, others, triggerRef, onToggle, onSelect, onClose }: Props) {
  const { t } = useTranslation();
  const lang = useLang();
  const marked = useMemo(() => new Map([...new Set(others.map((entry) => entry.date))].map((date) => [date, examsOnDay(others, date).length])), [others]);
  const sameDay = examsOnDay(others, value);
  const panelId = useId();
  const panel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const timer = setTimeout(() => panel.current?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 240);
    return () => clearTimeout(timer);
  }, [open]);

  return (
    <div>
      <Field label={t("own.date")} error={error}>
        {(control) => <DateButton {...control} ref={triggerRef} name="date" value={value} open={open} aria-controls={panelId} onClick={onToggle} />}
      </Field>
      {sameDay.length > 0 && !open && (
        <p className="mt-1.5 flex items-start gap-2 text-sm text-muted">
          <Info className="mt-0.5 size-4 shrink-0" aria-hidden />
          {t("own.alsoOn", { date: dayMonth(value, lang), list: describeEntries(sameDay, lang, t) })}
        </p>
      )}
      <Collapse open={open} id={panelId}>
        <div ref={panel} className="mt-2 rounded-xl border border-line bg-surface-2">
          <DatePanel value={value} onChange={onSelect} today={today} monthHint={monthHint} marked={marked} onClose={onClose} />
        </div>
      </Collapse>
    </div>
  );
}
