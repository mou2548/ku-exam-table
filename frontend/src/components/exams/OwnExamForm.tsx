import { useId, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { LIMITS, validateDraft, type OwnErrors, type OwnExam, type OwnExamDraft, type OwnField } from "@/lib/own";
import type { ExamType } from "@/lib/types";

interface Props {
  initial?: OwnExam;
  defaultType: ExamType;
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

export function OwnExamForm({ initial, defaultType, onSave, onCancel }: Props) {
  const { t } = useTranslation();
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState<OwnExamDraft>({
    examType: initial?.examType ?? defaultType,
    title: initial?.title ?? "",
    code: initial?.code ?? "",
    date: initial?.date ?? "",
    start: initial?.start ?? "",
    end: initial?.end ?? "",
    room: initial?.room ?? "",
    note: initial?.note ?? "",
  });
  const [errors, setErrors] = useState<OwnErrors>({});

  const id = (name: string) => `${uid}-${name}`;
  const set = (name: keyof OwnExamDraft) => (value: string) => setDraft((current) => ({ ...current, [name]: value }));
  const message = (field: OwnField) => (errors[field] ? t(`own.errors.${errors[field]}`) : undefined);
  const describe = (field: OwnField) => (errors[field] ? id(`${field}`) + "-error" : undefined);

  function submit(event: FormEvent) {
    event.preventDefault();
    const found = validateDraft(draft);
    setErrors(found);
    const first = (["title", "date", "start", "end"] as OwnField[]).find((field) => found[field]);
    if (first) {
      formRef.current?.querySelector<HTMLElement>(`[name="${first}"]`)?.focus();
      return;
    }
    onSave({ ...draft, title: draft.title.trim(), code: draft.code.trim(), room: draft.room.trim(), note: draft.note.trim() });
  }

  return (
    <form
      ref={formRef}
      noValidate
      onSubmit={submit}
      aria-labelledby={id("heading")}
      className="rise mb-3.5 rounded-[14px] border border-line bg-surface p-4 shadow-card md:p-5"
    >
      <h2 id={id("heading")} className="mb-3 text-lg font-bold">
        {initial ? t("own.editTitle") : t("own.addTitle")}
      </h2>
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
      <div className="grid gap-3.5 md:grid-cols-2">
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
        <Field id={id("code")} label={t("own.code")} optional={t("own.optional")}>
          <input id={id("code")} name="code" className={INPUT} maxLength={LIMITS.code} value={draft.code} onChange={(event) => set("code")(event.target.value)} autoComplete="off" inputMode="numeric" />
        </Field>
        <Field id={id("room")} label={t("own.room")} optional={t("own.optional")}>
          <input id={id("room")} name="room" className={INPUT} maxLength={LIMITS.room} value={draft.room} onChange={(event) => set("room")(event.target.value)} autoComplete="off" />
        </Field>
        <Field id={id("date")} label={t("own.date")} error={message("date")}>
          <input id={id("date")} name="date" type="date" className={INPUT} value={draft.date} onChange={(event) => set("date")(event.target.value)} aria-invalid={Boolean(errors.date)} aria-describedby={describe("date")} />
        </Field>
        <div className="grid grid-cols-2 gap-3.5">
          <Field id={id("start")} label={t("own.start")} error={message("start")}>
            <input id={id("start")} name="start" type="time" className={INPUT} value={draft.start} onChange={(event) => set("start")(event.target.value)} aria-invalid={Boolean(errors.start)} aria-describedby={describe("start")} />
          </Field>
          <Field id={id("end")} label={t("own.end")} error={message("end")}>
            <input id={id("end")} name="end" type="time" className={INPUT} value={draft.end} onChange={(event) => set("end")(event.target.value)} aria-invalid={Boolean(errors.end)} aria-describedby={describe("end")} />
          </Field>
        </div>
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
