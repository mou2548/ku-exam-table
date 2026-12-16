import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import type { ExamPart } from "@/lib/own";

interface Props {
  value?: ExamPart;
  onChange: (part: ExamPart | undefined) => void;
}

const PARTS = [
  { part: "lect", label: "exams.lecture" },
  { part: "lab", label: "exams.laboratory" },
] as const;

export function PartChoice({ value, onChange }: Props) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(value !== undefined);

  if (!open) {
    return (
      <div className="-mt-1.5">
        <Button variant="link" className="px-0 text-sm text-muted" onClick={() => setOpen(true)}>
          {t("own.split.ask")}
        </Button>
      </div>
    );
  }

  return (
    <div role="group" aria-label={t("own.split.label")} className="-mt-1.5 flex flex-wrap items-center gap-2">
      <span className="text-sm text-muted">{t("own.split.label")}</span>
      {PARTS.map(({ part, label }) => (
        <Button key={part} variant="pill" aria-pressed={value === part} onClick={() => onChange(part)}>
          {t(label)}
        </Button>
      ))}
      <Button
        variant="link"
        className="px-1 text-sm text-muted"
        onClick={() => {
          onChange(undefined);
          setOpen(false);
        }}
      >
        {t("own.split.cancel")}
      </Button>
    </div>
  );
}
