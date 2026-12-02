import { Clock } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { Wheel } from "@/components/ui/wheel";
import { cn } from "@/lib/cn";
import { nearestStep, parseTime } from "@/lib/pickers";

const pad = (value: number) => String(value).padStart(2, "0");
const HOURS = Array.from({ length: 24 }, (_, index) => pad(index));
const MINUTES = Array.from({ length: 12 }, (_, index) => pad(index * 5));

interface ButtonProps {
  id: string;
  name: string;
  value: string;
  open: boolean;
  controls: string;
  onToggle: () => void;
  invalid?: boolean;
  describedBy?: string;
}

export function TimeButton({ id, name, value, open, controls, onToggle, invalid, describedBy }: ButtonProps) {
  const { t } = useTranslation();
  return (
    <button
      type="button"
      id={id}
      name={name}
      aria-expanded={open}
      aria-controls={controls}
      aria-invalid={invalid}
      aria-describedby={describedBy}
      onClick={onToggle}
      className="press flex min-h-11 w-full items-center justify-between gap-2 rounded-[10px] border border-field-line bg-surface px-3 text-left hover:bg-surface-2 aria-expanded:border-ink aria-[invalid=true]:border-clash-ink"
    >
      <span className={cn("tabular-nums", !value && "text-muted")}>{value ? (parseTime(value) ?? value) : t("own.chooseTime")}</span>
      <Clock className="size-5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
    </button>
  );
}

export function TimeWheel({ value, onChange }: { value: string; onChange: (value: string) => void }) {
  const { t } = useTranslation();
  const time = parseTime(value) ?? "09:00";
  const hour = time.slice(0, 2);
  const exactMinute = time.slice(3);
  const minute = pad(nearestStep(Number(exactMinute)));
  return (
    <div className="flex items-center justify-center gap-1 px-3 py-2">
      <Wheel items={HOURS} value={hour} onChange={(next) => onChange(`${next}:${exactMinute}`)} label={t("own.hour")} className="w-24" />
      <span aria-hidden className="pb-0.5 text-[22px] font-bold">
        :
      </span>
      <Wheel items={MINUTES} value={minute} onChange={(next) => onChange(`${hour}:${next}`)} label={t("own.minute")} className="w-24" />
    </div>
  );
}

interface PickerProps {
  titleId: string;
  active: "start" | "end";
  start: string;
  end: string;
  onActive: (which: "start" | "end") => void;
  onStart: (value: string) => void;
  onEnd: (value: string) => void;
  onClosed: () => void;
}

export function TimePicker({ titleId, active, start, end, onActive, onStart, onEnd, onClosed }: PickerProps) {
  const { t } = useTranslation();
  const tab = (which: "start" | "end", label: string, value: string) => (
    <button
      type="button"
      aria-pressed={active === which}
      onClick={() => onActive(which)}
      className="group press flex min-h-14 flex-1 flex-col items-center justify-center rounded-xl border border-field-line bg-surface px-3 text-sm font-semibold text-muted hover:bg-surface-2 aria-pressed:border-transparent aria-pressed:bg-accent aria-pressed:text-accent-ink"
    >
      {label}
      <span className="text-xl font-bold tabular-nums text-ink group-aria-pressed:text-accent-ink">{parseTime(value) ?? "--:--"}</span>
    </button>
  );
  return (
    <Sheet title={t("own.timeTitle")} titleId={titleId} narrow onClosed={onClosed}>
      {(close) => (
        <>
          <div className="min-h-0 flex-auto overflow-y-auto overscroll-contain px-5 pb-2 pt-2">
            <div className="mb-2 flex gap-2.5">
              {tab("start", t("own.start"), start)}
              {tab("end", t("own.end"), end)}
            </div>
            <TimeWheel value={active === "start" ? start : end} onChange={active === "start" ? onStart : onEnd} />
          </div>
          <div className="shrink-0 border-t border-line px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
            <Button type="button" className="w-full" onClick={close}>
              {t("own.done")}
            </Button>
          </div>
        </>
      )}
    </Sheet>
  );
}
