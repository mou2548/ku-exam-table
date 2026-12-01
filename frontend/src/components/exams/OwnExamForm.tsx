import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CourseChip } from "@/components/CourseChip";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { DateField } from "@/components/ui/date-field";
import { TimeField } from "@/components/ui/time-field";
import type { Lang } from "@/lib/dates";
import { tintFor } from "@/lib/exams";
import { addMinutes, parseTime, SLOTS } from "@/lib/pickers";
import { LIMITS, validateDraft, type OwnErrors, type OwnExam, type OwnExamDraft, type OwnField } from "@/lib/own";
import type { ExamType } from "@/lib/types";

export interface Prefill {
  courseId: string;
  suffix: string | null;
  code: string;
  title: string;
  examType: ExamType;
}

interface Props {
  initial?: OwnExam;
  prefill?: Prefill;
  defaultType: ExamType;
  today: string;
  monthHint: string;
  lang: Lang;
  embedded?: boolean;
  onDirty?: (dirty: boolean) => void;
  onSave: (draft: OwnExamDraft) => void;
  onCancel: () => void;
}

const EXAM_TYPES: ExamType[] = ["midterm", "final"];

const INPUT =
  "min-h-11 w-full rounded-[10px] border border-field-line bg-surface px-3 placeholder:text-muted placeholder:opacity-80 aria-[invalid=true]:border-clash-ink";

function Field({ id, label, optional, error, children }: { id: string; label: string; optional?: string; error?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
        {optional && <span className="ml-1.5 font-normal text-muted">({optional})</span>}
      </label>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-sm font-medium text-clash-ink">
          {error}
        </p>
      )}
    </div>
  );
}

export function OwnExamForm({ initial, prefill, defaultType, today, monthHint, lang, embedded, onDirty, onSave, onCancel }: Props) {
  const { t } = useTranslation();
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const linked = initial?.courseId
    ? { courseId: initial.courseId, suffix: initial.suffix ?? null, code: initial.code, title: initial.title }
    : prefill;
  const [draft, setDraft] = useState<OwnExamDraft>({
    examType: initial?.examType ?? prefill?.examType ?? defaultType,
    title: initial?.title ?? prefill?.title ?? "",
    code: initial?.code ?? prefill?.code ?? "",
    date: initial?.date ?? "",
    start: initial?.start ?? "",
    end: initial?.end ?? "",
    room: initial?.room ?? "",
    note: initial?.note ?? "",
  });
  const [errors, setErrors] = useState<OwnErrors>({});
  const untouched = useRef(JSON.stringify(draft));

  useEffect(() => {
    onDirty?.(JSON.stringify(draft) !== untouched.current);
  }, [draft, onDirty]);

  useEffect(() => () => onDirty?.(false), [onDirty]);

  const id = (name: string) => `${uid}-${name}`;
  const set = (name: keyof OwnExamDraft) => (value: string) => setDraft((current) => ({ ...current, [name]: value }));
  const message = (field: OwnField) => (errors[field] ? t(`own.errors.${errors[field]}`) : undefined);
  const describe = (field: OwnField) => (errors[field] ? id(`${field}`) + "-error" : undefined);

  function suggestEnd(start: string) {
    setDraft((current) => (current.end ? current : { ...current, end: addMinutes(start, 120) ?? "" }));
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = validateDraft(draft);
    setErrors(found);
    const first = (["title", "date", "start", "end"] as OwnField[]).find((field) => found[field]);
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    onSave({
      ...draft,
      title: draft.title.trim(),
      code: draft.code.trim(),
      room: draft.room.trim(),
      note: draft.note.trim(),
      ...(linked ? { courseId: linked.courseId, suffix: linked.suffix } : {}),
    });
  }

  return (
    <form
      ref={formRef}
      id="own-form"
      noValidate
      onSubmit={submit}
      aria-labelledby={id("heading")}
      className={cn(
        "rise scroll-mt-[calc(var(--topbar-h)+12px)] bg-surface p-4 md:p-5",
        embedded ? "border-t border-line" : "mb-3.5 rounded-[14px] border border-line shadow-card",
      )}
    >
      <h2 id={id("heading")} className="mb-3 text-lg font-bold">
        {initial ? t("own.editTitle") : prefill ? t("own.addDateTitle") : t("own.addTitle")}
      </h2>
      {linked && (
        <div className="mb-4 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <CourseChip code={linked.code} tint={tintFor(linked.courseId)} />
          <span className="font-semibold">{linked.title}</span>
        </div>
      )}
      {!linked && (
      <fieldset className="mb-4 border-0 p-0">
        <legend className="mb-1 text-sm font-semibold">{t("own.type")}</legend>
        <div className="flex gap-6">
          {EXAM_TYPES.map((type) => (
            <label key={type} className="inline-flex min-h-11 items-center gap-2">
              <input
                type="radio"
                name="examType"
                className="size-5"
                checked={draft.examType === type}
                onChange={() => setDraft((current) => ({ ...current, examType: type }))}
              />
              {t(`exams.${type}`)}
            </label>
          ))}
        </div>
      </fieldset>
      )}
      <div className="grid gap-3.5 md:grid-cols-2">
        {!linked && (
        <div className="md:col-span-2">
          <Field id={id("title")} label={t("own.title")} error={message("title")}>
            <input
              id={id("title")}
              name="title"
              className={INPUT}
              maxLength={LIMITS.title}
              placeholder={t("own.titleHint")}
              value={draft.title}
              onChange={(event) => set("title")(event.target.value)}
              aria-invalid={Boolean(errors.title)}
              aria-describedby={describe("title")}
              autoComplete="off"
            />
          </Field>
        </div>
        )}
        <Field id={id("date")} label={t("own.date")} error={message("date")}>
          <DateField
            id={id("date")}
            name="date"
            value={draft.date}
            onChange={set("date")}
            lang={lang}
            today={today}
            monthHint={monthHint}
            invalid={Boolean(errors.date)}
            describedBy={describe("date")}
          />
        </Field>
        <div className="grid gap-3.5 sm:grid-cols-2">
          <Field id={id("start")} label={t("own.start")} error={message("start")}>
            <TimeField
              id={id("start")}
              name="start"
              value={draft.start}
              onChange={set("start")}
              onCommit={suggestEnd}
              invalid={Boolean(errors.start)}
              describedBy={describe("start")}
            />
          </Field>
          <Field id={id("end")} label={t("own.end")} error={message("end")}>
            <TimeField id={id("end")} name="end" value={draft.end} onChange={set("end")} invalid={Boolean(errors.end)} describedBy={describe("end")} />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-2 md:col-span-2">
          <span className="text-sm text-muted">{t("own.usualSlots")}</span>
          {SLOTS.map((slot) => {
            const active = parseTime(draft.start) === slot.start && parseTime(draft.end) === slot.end;
            return (
              <button
                key={slot.start}
                type="button"
                aria-pressed={active}
                onClick={() => setDraft((current) => ({ ...current, start: slot.start, end: slot.end }))}
                className="press min-h-11 rounded-full border border-field-line bg-surface px-3.5 text-sm font-semibold tabular-nums hover:bg-surface-2 aria-pressed:border-transparent aria-pressed:bg-accent aria-pressed:text-accent-ink"
              >
                {slot.start}–{slot.end}
              </button>
            );
          })}
        </div>
        {!linked && (
        <Field id={id("code")} label={t("own.code")} optional={t("own.optional")}>
          <input id={id("code")} name="code" className={INPUT} maxLength={LIMITS.code} value={draft.code} onChange={(event) => set("code")(event.target.value)} autoComplete="off" inputMode="numeric" />
        </Field>
        )}
        <Field id={id("room")} label={t("own.room")} optional={t("own.optional")}>
          <input id={id("room")} name="room" className={INPUT} maxLength={LIMITS.room} value={draft.room} onChange={(event) => set("room")(event.target.value)} autoComplete="off" />
        </Field>
        <div className="md:col-span-2">
          <Field id={id("note")} label={t("own.note")} optional={t("own.optional")}>
            <input id={id("note")} name="note" className={INPUT} maxLength={LIMITS.note} value={draft.note} onChange={(event) => set("note")(event.target.value)} autoComplete="off" />
          </Field>
        </div>
      </div>
      <p className="mt-3.5 text-sm text-muted">{t("own.storage")}</p>
      <div className="mt-3.5 flex flex-wrap gap-2.5">
        <Button type="submit">{initial ? t("own.saveChanges") : t("own.save")}</Button>
        <Button variant="ghost" onClick={onCancel}>
          {t("own.cancel")}
        </Button>
      </div>
    </form>
  );
}
