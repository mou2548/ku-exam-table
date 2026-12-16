import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { OwnExamForm } from "@/components/exams/OwnExamForm";
import { Sheet } from "@/components/ui/sheet";
import { newId, type CourseChoice, type OwnExam, type OwnExamDraft } from "@/lib/own";
import type { ExamEntry, OfficialEntry } from "@/lib/exams";
import type { ExamType } from "@/lib/types";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  owner: string;
  term: string;
  editing?: OwnExam;
  original?: OfficialEntry;
  onRevert?: () => void;
  onDelete?: () => void;
  preselectCode?: string;
  presetDate?: string;
  splitCodes?: Set<string>;
  choices: CourseChoice[];
  defaultType: ExamType;
  today: string;
  monthHint: string;
  scheduled: Record<ExamType, ExamEntry[]>;
  onDirty?: (dirty: boolean) => void;
  onSave: (exam: OwnExam) => Promise<void>;
  onSaved: (exam: OwnExam) => void;
}

export function OwnExamSheet({ open, onOpenChange, owner, term, editing, original, onRevert, onDelete, preselectCode, presetDate, splitCodes, choices, defaultType, today, monthHint, scheduled, onDirty, onSave, onSaved }: Props) {
  const { t } = useTranslation();
  const [formKey, setFormKey] = useState(0);
  const attemptId = useRef<string | null>(null);

  useEffect(() => {
    if (!open) attemptId.current = null;
  }, [open]);

  async function save(draft: OwnExamDraft) {
    attemptId.current ??= newId();
    const exam = { id: editing?.id ?? attemptId.current, term, ...draft };
    await onSave(exam);
    attemptId.current = null;
    onSaved(exam);
    onOpenChange(false);
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={original ? t("own.editTimeTitle") : editing ? t("own.editTitle") : t("own.addTitle")}>
      <OwnExamForm
        key={formKey}
        owner={owner}
        initial={editing}
        original={original}
        onRevert={onRevert}
        onDelete={onDelete}
        choices={choices}
        preselectCode={preselectCode}
        presetDate={presetDate}
        splitCodes={splitCodes}
        today={today}
        monthHint={monthHint}
        scheduled={scheduled}
        defaultType={defaultType}
        onDirty={onDirty}
        onStartOver={() => setFormKey((value) => value + 1)}
        onSave={save}
        onCancel={() => onOpenChange(false)}
      />
    </Sheet>
  );
}
