import { CircleAlert } from "lucide-react";
import { useState, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Field } from "@/components/ui/field";
import { TimeButton, TimePicker } from "@/components/ui/time-field";
import { useLang } from "@/hooks/useLang";
import { describeEntries } from "@/lib/describe";
import type { ExamEntry } from "@/lib/exams";
import { addMinutes, parseTime, SLOTS } from "@/lib/pickers";

type Which = "start" | "end";

interface Props {
  start: string;
  end: string;
  errors: { start?: string; end?: string };
  clashes: ExamEntry[];
  open: Which | null;
  startRef: Ref<HTMLButtonElement>;
  endRef: Ref<HTMLButtonElement>;
  onOpenChange: (open: Which | null) => void;
  onStart: (value: string) => void;
  onEnd: (value: string) => void;
  onSlot: (slot: { start: string; end: string }) => void;
}

export function TimeRangeSection({ start, end, errors, clashes, open, startRef, endRef, onOpenChange, onStart, onEnd, onSlot }: Props) {
  const { t } = useTranslation();
  const lang = useLang();
  const warning = clashes.length > 0 ? t("own.clash", { list: describeEntries(clashes, lang, t) }) : null;
  const [target, setTarget] = useState<Which>("start");

  function activate(which: Which) {
    if (which === "end" && !end) onEnd(addMinutes(start, 120) ?? "11:00");
    setTarget(which);
    onOpenChange(which);
  }

  function toggle(which: Which) {
    if (open === which) return onOpenChange(null);
    if (which === "start" && !start) onStart("09:00");
    activate(which);
  }

  return (
    <>
      <div>
        <div className="grid grid-cols-2 gap-3.5">
          <Field label={t("own.start")} error={errors.start}>
            {(control) => <TimeButton {...control} ref={startRef} name="start" value={start} open={open === "start"} onClick={() => toggle("start")} />}
          </Field>
          <Field label={t("own.end")} error={errors.end}>
            {(control) => <TimeButton {...control} ref={endRef} name="end" value={end} open={open === "end"} onClick={() => toggle("end")} />}
          </Field>
        </div>
        <TimePicker
          open={open !== null}
          onOpenChange={(next) => !next && onOpenChange(null)}
          active={target}
          start={start}
          end={end}
          onActive={activate}
          onStart={onStart}
          onEnd={onEnd}
          warning={warning}
        />
        {warning && (
          <p role="status" className="mt-1.5 flex items-start gap-2 text-sm font-medium text-clash-ink">
            <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {warning}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm text-muted">{t("own.usualSlots")}</span>
        {SLOTS.map((slot) => {
          const active = parseTime(start) === slot.start && parseTime(end) === slot.end;
          return (
            <Button key={slot.start} variant="pill" aria-pressed={active} onClick={() => onSlot(slot)} className="tabular-nums">
              {slot.start}–{slot.end}
            </Button>
          );
        })}
      </div>
    </>
  );
}
