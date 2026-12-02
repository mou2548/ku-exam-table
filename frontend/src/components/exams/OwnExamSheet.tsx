import { useState } from "react";
import { useTranslation } from "react-i18next";
import { OwnExamForm } from "@/components/exams/OwnExamForm";
import { Sheet } from "@/components/ui/sheet";
import { newId, type CourseChoice, type OwnExam } from "@/lib/own";
import type { ExamEntry } from "@/lib/exams";
import type { ExamType } from "@/lib/types";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  owner: string;
  term: string;
  editing?: OwnExam;
  preselectCode?: string;
  choices: CourseChoice[];
  defaultType: ExamType;
  today: string;
  monthHint: string;
  scheduled: Record<ExamType, ExamEntry[]>;
  onDirty?: (dirty: boolean) => void;
  onSaved: (exam: OwnExam) => void;
}

export function OwnExamSheet({ open, onOpenChange, owner, term, editing, preselectCode, choices, defaultType, today, monthHint, scheduled, onDirty, onSaved }: Props) {
  const { t } = useTranslation();
  const [formKey, setFormKey] = useState(0);
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={editing ? t("own.editTitle") : t("own.addTitle")}>
      <OwnExamForm
        key={formKey}
        owner={owner}
        initial={editing}
        choices={choices}
        preselectCode={preselectCode}
        today={today}
        monthHint={monthHint}
        scheduled={scheduled}
        defaultType={defaultType}
        onDirty={onDirty}
        onStartOver={() => setFormKey((value) => value + 1)}
        onSave={(draft) => {
          onSaved({ id: editing?.id ?? newId(), term, ...draft });
          onOpenChange(false);
        }}
        onCancel={() => onOpenChange(false)}
      />
    </Sheet>
  );
}
