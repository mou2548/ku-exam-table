import { useEffect, useId, useRef, type Ref } from "react";
import { useTranslation } from "react-i18next";
import { Collapse } from "@/components/ui/collapse";
import { DateButton, DatePanel } from "@/components/ui/date-field";
import { Field } from "@/components/ui/field";

interface Props {
  value: string;
  error?: string;
  open: boolean;
  today: string;
  monthHint: string;
  triggerRef: Ref<HTMLButtonElement>;
  onToggle: () => void;
  onSelect: (iso: string) => void;
  onClose: () => void;
}

export function DateSection({ value, error, open, today, monthHint, triggerRef, onToggle, onSelect, onClose }: Props) {
  const { t } = useTranslation();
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
      <Collapse open={open} id={panelId}>
        <div ref={panel} className="mt-2 rounded-xl border border-line bg-surface-2">
          <DatePanel value={value} onChange={onSelect} today={today} monthHint={monthHint} onClose={onClose} />
        </div>
      </Collapse>
    </div>
  );
}
