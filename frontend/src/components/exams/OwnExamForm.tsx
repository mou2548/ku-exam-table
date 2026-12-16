import { CircleAlert } from "lucide-react";
import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useTranslation } from "react-i18next";
import { CourseChip } from "@/components/CourseChip";
import { CoursePicker } from "@/components/exams/CoursePicker";
import { DateSection } from "@/components/exams/DateSection";
import { PartChoice } from "@/components/exams/PartChoice";
import { TimeRangeSection } from "@/components/exams/TimeRangeSection";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { TextField } from "@/components/ui/text-field";
import { useLang } from "@/hooks/useLang";
import { useOwnExamDraft } from "@/hooks/useOwnExamDraft";
import { dayMonth } from "@/lib/dates";
import { courseCode, tintFor } from "@/lib/course";
import { LIMITS, type CourseChoice, type OwnExam, type OwnExamDraft, type OwnField } from "@/lib/own";
import { clashesWith, type ExamEntry, type OfficialEntry } from "@/lib/exams";
import { OwnApiError } from "@/lib/ownApi";
import type { ExamType } from "@/lib/types";

interface Props {
  owner: string;
  initial?: OwnExam;
  original?: OfficialEntry;
  onRevert?: () => void;
  onDelete?: () => void;
  choices: CourseChoice[];
  preselectCode?: string;
  presetDate?: string;
  splitCodes?: Set<string>;
  defaultType: ExamType;
  today: string;
  monthHint: string;
  scheduled?: Record<ExamType, ExamEntry[]>;
  onDirty?: (dirty: boolean) => void;
  onStartOver?: () => void;
  onSave: (draft: OwnExamDraft) => Promise<void> | void;
  onCancel: () => void;
}

type Picker = "date" | "start" | "end";

const EXAM_TYPES: ExamType[] = ["midterm", "final"];
const NONE: Record<ExamType, ExamEntry[]> = { midterm: [], final: [] };
const NO_SPLITS = new Set<string>();

export function OwnExamForm({ owner, initial, original, onRevert, onDelete, choices, preselectCode, presetDate, splitCodes = NO_SPLITS, defaultType, today, monthHint, scheduled = NONE, onDirty, onStartOver, onSave, onCancel }: Props) {
  const { t } = useTranslation();
  const lang = useLang();
  const own = useOwnExamDraft({ owner, initial, choices, preselectCode, presetDate, defaultType, onDirty });
  const { draft, errors, linked, matched, set } = own;
  const [picker, setPicker] = useState<Picker | null>(null);
  const [saving, setSaving] = useState(false);
  const [failure, setFailure] = useState<"save" | "tooMany" | null>(null);
  const titleField = useRef<HTMLInputElement>(null);
  const dateTrigger = useRef<HTMLButtonElement>(null);
  const startTrigger = useRef<HTMLButtonElement>(null);
  const endTrigger = useRef<HTMLButtonElement>(null);
  const message = (field: OwnField) => (errors[field] ? t(`own.errors.${errors[field]}`) : undefined);
  const choosing = !initial && own.typeOptions.length > 0;
  const others = scheduled[draft.examType].filter((entry) => !(entry.kind === "own" && entry.ownId === initial?.id) && entry.key !== original?.key);
  const clashes = clashesWith(others, { date: draft.date, start: draft.start, end: draft.end, courseId: linked?.courseId });

  function closeDate() {
    setPicker(null);
    dateTrigger.current?.focus();
  }

  function keys(event: KeyboardEvent) {
    if (event.key !== "Escape" || picker !== "date") return;
    event.preventDefault();
    event.stopPropagation();
    closeDate();
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    const invalid = own.validate();
    if (invalid) {
      ({ title: titleField, date: dateTrigger, start: startTrigger, end: endTrigger })[invalid].current?.focus();
      return;
    }
    if (saving) return;
    setSaving(true);
    setFailure(null);
    try {
      await onSave(own.toSave());
      own.discard();
      setSaving(false);
    } catch (error) {
      setFailure(error instanceof OwnApiError && error.kind === "too_many" ? "tooMany" : "save");
      setSaving(false);
    }
  }

  return (
    <form noValidate onSubmit={submit} onKeyDown={keys} className="flex min-h-0 flex-auto flex-col">
      <div className="max-h-[calc(92dvh-9.5rem)] min-h-0 flex-auto overflow-y-auto overscroll-contain px-5 pb-4 pt-2">
        <div className="grid gap-3.5">
          {own.restored && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-[10px] bg-accent-tint px-3 py-1 text-sm">
              <span>{t("own.restored")}</span>
              <Button
                variant="link"
                onClick={() => {
                  own.discard();
                  onStartOver?.();
                }}
              >
                {t("own.startOver")}
              </Button>
            </div>
          )}
          {initial?.courseId && linked && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <CourseChip code={linked.code} tint={tintFor(linked.courseId)} />
              <span className="font-semibold">{linked.title}</span>
            </div>
          )}
          {original && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-[10px] bg-surface-2 px-3 py-1 text-sm">
              <span className="py-2">
                {t("own.officialLine", { when: `${dayMonth(original.date, lang)} ${original.start} ${t("exams.to")} ${original.end}` })}
              </span>
              {onRevert && (
                <ConfirmButton
                  variant="link"
                  label={t("own.revert")}
                  confirmLabel={t("own.confirmRevert")}
                  confirmClassName="text-clash-ink"
                  onConfirm={onRevert}
                />
              )}
            </div>
          )}
          {!initial?.courseId && (
            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-1 text-sm font-semibold">{t("own.type")}</legend>
              <div className="flex gap-6">
                {EXAM_TYPES.map((type) => (
                  <label key={type} className="inline-flex min-h-11 items-center gap-2">
                    <input type="radio" name="examType" className="size-5" checked={draft.examType === type} onChange={() => own.pickType(type)} />
                    {t(`exams.${type}`)}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {choosing && <CoursePicker options={own.typeOptions} value={own.courseKey} onChange={own.pickCourse} />}
          {linked && splitCodes.has(courseCode(linked.courseId, linked.suffix)) && (
            <PartChoice key={linked.code} value={draft.part} onChange={own.setPart} />
          )}
          {!linked && (
            <>
              <TextField
                label={t("own.title")}
                error={message("title")}
                ref={titleField}
                name="title"
                maxLength={LIMITS.title}
                placeholder={t("own.titleHint")}
                value={draft.title}
                onValueChange={set("title")}
              />
              <TextField
                label={t("own.code")}
                optional={t("own.optional")}
                hint={matched ? t("own.matchHint") : undefined}
                name="code"
                maxLength={LIMITS.code}
                inputMode="numeric"
                value={draft.code}
                onValueChange={set("code")}
              />
            </>
          )}
          <DateSection
            value={draft.date}
            error={message("date")}
            open={picker === "date"}
            today={today}
            monthHint={monthHint}
            others={others}
            triggerRef={dateTrigger}
            onToggle={() => (picker === "date" ? closeDate() : setPicker("date"))}
            onSelect={(iso) => {
              set("date")(iso);
              closeDate();
            }}
            onClose={closeDate}
          />
          <TimeRangeSection
            start={draft.start}
            end={draft.end}
            errors={{ start: message("start"), end: message("end") }}
            clashes={clashes}
            open={picker === "start" || picker === "end" ? picker : null}
            startRef={startTrigger}
            endRef={endTrigger}
            onOpenChange={setPicker}
            onStart={own.setStart}
            onEnd={own.setEnd}
            onSlot={own.applySlot}
          />
          <TextField label={t("own.room")} optional={t("own.optional")} name="room" maxLength={LIMITS.room} value={draft.room} onValueChange={set("room")} />
          <TextField label={t("own.note")} optional={t("own.optional")} name="note" maxLength={LIMITS.note} value={draft.note} onValueChange={set("note")} />
          <p className="text-sm text-muted">{t("own.storage")}</p>
        </div>
      </div>
      <div className="flex shrink-0 flex-wrap gap-2.5 border-t border-line bg-surface px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        {failure && (
          <Alert size="sm" icon={CircleAlert} className="w-full">
            {t(`own.failed.${failure}`)}
          </Alert>
        )}
        <Button type="submit" disabled={saving} aria-busy={saving} className="flex-1 md:flex-none">
          {saving ? t("own.saving") : initial ? t("own.saveChanges") : t("own.save")}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            own.discard();
            onCancel();
          }}
        >
          {t("own.cancel")}
        </Button>
        {onDelete && (
          <ConfirmButton
            variant="ghost"
            className="ml-auto"
            confirmClassName="border-clash-line bg-clash-bg text-clash-ink"
            label={t("own.delete")}
            confirmLabel={t("own.confirmDelete")}
            onConfirm={onDelete}
          />
        )}
      </div>
    </form>
  );
}
