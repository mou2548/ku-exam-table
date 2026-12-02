import { Clock } from "lucide-react";
import type { ComponentProps } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { PickerTrigger } from "@/components/ui/picker-trigger";
import { Sheet } from "@/components/ui/sheet";
import { Wheel } from "@/components/ui/wheel";
import { pad } from "@/lib/dates";
import { nearestStep, parseTime } from "@/lib/pickers";

const HOURS = Array.from({ length: 24 }, (_, index) => pad(index));
const MINUTES = Array.from({ length: 12 }, (_, index) => pad(index * 5));

interface ButtonProps extends Omit<ComponentProps<typeof PickerTrigger>, "icon" | "text" | "placeholder"> {
  value: string;
}

export function TimeButton({ value, ...props }: ButtonProps) {
  const { t } = useTranslation();
  return <PickerTrigger icon={Clock} text={value ? (parseTime(value) ?? value) : ""} placeholder={t("own.chooseTime")} {...props} />;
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
  open: boolean;
  onOpenChange: (open: boolean) => void;
  active: "start" | "end";
  start: string;
  end: string;
  onActive: (which: "start" | "end") => void;
  onStart: (value: string) => void;
  onEnd: (value: string) => void;
  warning?: string | null;
}

export function TimePicker({ open, onOpenChange, active, start, end, onActive, onStart, onEnd, warning }: PickerProps) {
  const { t } = useTranslation();
  const tab = (which: "start" | "end", label: string, value: string) => (
    <Button
      variant="pill"
      aria-pressed={active === which}
      onClick={() => onActive(which)}
      className="group min-h-14 flex-1 flex-col gap-0 rounded-xl px-3 text-muted"
    >
      {label}
      <span className="text-xl font-bold tabular-nums text-ink group-aria-pressed:text-accent-ink">{parseTime(value) ?? "--:--"}</span>
    </Button>
  );
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("own.timeTitle")} narrow>
      <div className="min-h-0 flex-auto overflow-y-auto overscroll-contain px-5 pb-2 pt-2">
        <div className="mb-2 flex gap-2.5">
          {tab("start", t("own.start"), start)}
          {tab("end", t("own.end"), end)}
        </div>
        <TimeWheel value={active === "start" ? start : end} onChange={active === "start" ? onStart : onEnd} />
        {warning && <p className="text-center text-sm font-medium text-clash-ink">{warning}</p>}
      </div>
      <div className="shrink-0 border-t border-line px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <Button type="button" className="w-full" onClick={() => onOpenChange(false)}>
          {t("own.done")}
        </Button>
      </div>
    </Sheet>
  );
}
