import { useTranslation } from "react-i18next";
import { Segmented } from "@/components/ui/segmented";
import type { ExamType } from "@/lib/types";

const TYPES: ExamType[] = ["midterm", "final"];

export function ExamTypeToggle({ value, onChange }: { value: ExamType; onChange: (type: ExamType) => void }) {
  const { t } = useTranslation();
  return (
    <Segmented
      className="mb-3.5"
      label={t("exams.toggle")}
      value={value}
      onChange={onChange}
      options={TYPES.map((type) => ({ value: type, label: t(`exams.${type}`) }))}
    />
  );
}
