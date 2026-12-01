import { useTranslation } from "react-i18next";
import type { ExamType } from "@/lib/types";

const TYPES: ExamType[] = ["midterm", "final"];

export function TermToggle({ value, onChange }: { value: ExamType; onChange: (type: ExamType) => void }) {
  const { t } = useTranslation();
  return (
    <div role="group" aria-label={t("exams.toggle")} className="mb-3.5 inline-flex rounded-[10px] border border-line bg-surface-2 p-[3px]">
      {TYPES.map((type) => (
        <button
          key={type}
          type="button"
          aria-pressed={value === type}
          onClick={() => onChange(type)}
          className="min-h-10 rounded-[7px] px-3.5 font-medium text-muted aria-pressed:bg-accent-tint aria-pressed:font-bold aria-pressed:text-ink aria-pressed:shadow-[inset_0_0_0_1px_var(--line-strong)]"
        >
          {t(`exams.${type}`)}
        </button>
      ))}
    </div>
  );
}
