import { Clock } from "lucide-react";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";
import { parseTime } from "@/lib/pickers";

interface Props {
  id: string;
  name: string;
  value: string;
  onChange: (value: string) => void;
  onCommit?: (value: string) => void;
  invalid?: boolean;
  describedBy?: string;
  className?: string;
}

const HOURS = Array.from({ length: 16 }, (_, index) => String(index + 6).padStart(2, "0"));
const MINUTES = Array.from({ length: 12 }, (_, index) => String(index * 5).padStart(2, "0"));

export function TimeField({ id, name, value, onChange, onCommit, invalid, describedBy, className }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const parsed = parseTime(value);
  const hour = parsed?.slice(0, 2);
  const minute = parsed?.slice(3);

  useEffect(() => {
    if (!open) return;
    function outside(event: MouseEvent) {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", outside);
    return () => document.removeEventListener("mousedown", outside);
  }, [open]);

  function keys(event: KeyboardEvent) {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      trigger.current?.focus();
    }
  }

  const option = "press flex min-h-11 items-center justify-center rounded-lg tabular-nums hover:bg-surface-2";
  const selected = "bg-accent font-bold text-accent-ink hover:bg-accent";

  return (
    <div ref={root} className={cn("relative", className)} onKeyDown={keys}>
      <div className="relative">
        <input
          id={id}
          name={name}
          inputMode="numeric"
          autoComplete="off"
          placeholder="09:00"
          value={value}
          aria-invalid={invalid}
          aria-describedby={describedBy}
          onChange={(event) => onChange(event.target.value)}
          onFocus={(event) => event.target.select()}
          onBlur={() => {
            const clean = parseTime(value);
            if (!clean) return;
            if (clean !== value) onChange(clean);
            onCommit?.(clean);
          }}
          className="min-h-11 w-full rounded-[10px] border border-field-line bg-surface pl-3 pr-12 tabular-nums placeholder:text-muted placeholder:opacity-80 aria-[invalid=true]:border-clash-ink"
        />
        <button
          ref={trigger}
          type="button"
          aria-label={t("own.pickTime")}
          aria-expanded={open}
          onClick={() => setOpen((now) => !now)}
          className="press absolute inset-y-0 right-0 flex min-w-11 items-center justify-center rounded-r-[10px] text-muted hover:text-ink"
        >
          <Clock className="size-5" strokeWidth={1.75} aria-hidden />
        </button>
      </div>
      {open && (
        <div role="dialog" aria-label={t("own.pickTime")} className="rise mt-2 rounded-xl border border-line-strong bg-surface p-2 shadow-card md:absolute md:left-0 md:top-full md:z-30 md:w-[300px]">
          <div className="grid grid-cols-4 gap-0.5" role="group" aria-label={t("own.hour")}>
            {HOURS.map((h) => (
              <button
                key={h}
                type="button"
                aria-pressed={hour === h}
                onClick={() => {
                  const next = `${h}:${minute ?? "00"}`;
                  onChange(next);
                  onCommit?.(next);
                }}
                className={cn(option, hour === h && selected)}
              >
                {h}
              </button>
            ))}
          </div>
          <div className="my-2 border-t border-line" />
          <div className="grid grid-cols-6 gap-0.5" role="group" aria-label={t("own.minute")}>
            {MINUTES.map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={minute === m}
                onClick={() => {
                  const next = `${hour ?? "09"}:${m}`;
                  onChange(next);
                  onCommit?.(next);
                  setOpen(false);
                  trigger.current?.focus();
                }}
                className={cn(option, minute === m && selected)}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
