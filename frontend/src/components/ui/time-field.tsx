import { Clock } from "lucide-react";
import { useTranslation } from "react-i18next";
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

export function TimeWheel({ value, onChange, onDone }: { value: string; onChange: (value: string) => void; onDone: () => void }) {
  const { t } = useTranslation();
  const time = parseTime(value) ?? "09:00";
  const hour = time.slice(0, 2);
  const minute = pad(nearestStep(Number(time.slice(3))));
  return (
    <div className="flex flex-col items-center px-3 pb-1 pt-2">
      <div className="flex items-center justify-center gap-1">
        <Wheel items={HOURS} value={hour} onChange={(next) => onChange(`${next}:${minute}`)} label={t("own.hour")} className="w-24" />
        <span aria-hidden className="pb-0.5 text-[22px] font-bold">
          :
        </span>
        <Wheel items={MINUTES} value={minute} onChange={(next) => onChange(`${hour}:${next}`)} label={t("own.minute")} className="w-24" />
      </div>
      <button type="button" onClick={onDone} className="press min-h-11 rounded-lg px-4 font-semibold underline underline-offset-[3px] hover:bg-surface-2">
        {t("own.done")}
      </button>
    </div>
  );
}
