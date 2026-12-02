import { ChevronsUpDown } from "lucide-react";
import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { CourseChip } from "@/components/CourseChip";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
import { DateButton, DatePanel } from "@/components/ui/date-field";
import { TimeButton, TimePicker } from "@/components/ui/time-field";
import type { Lang } from "@/lib/dates";
import { tintFor } from "@/lib/exams";
import { addMinutes, parseTime, SLOTS } from "@/lib/pickers";
import { clearDraft, loadDraft, saveDraft } from "@/lib/ownDraft";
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
  owner: string;
  initial?: OwnExam;
  choices: Prefill[];
  selected?: string;
  defaultType: ExamType;
  today: string;
  monthHint: string;
  lang: Lang;
  onDirty?: (dirty: boolean) => void;
  onStartOver?: () => void;
  onSave: (draft: OwnExamDraft) => void;
  onCancel: () => void;
}

type Picker = "date" | "start" | "end";

const EXAM_TYPES: ExamType[] = ["midterm", "final"];
const MANUAL = "";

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

function matchChoice(choices: Prefill[], code: string, type: ExamType) {
  const parts = /^(\d{8})(?:-(\d{2}))?$/.exec(code.trim());
  if (!parts) return undefined;
  const found = choices.filter(
    (choice) => choice.courseId === parts[1] && choice.examType === type && (parts[2] ? choice.suffix === parts[2] : true),
  );
  return found.length === 1 ? found[0] : undefined;
}

export function OwnExamForm({ owner, initial, choices, selected, defaultType, today, monthHint, lang, onDirty, onStartOver, onSave, onCancel }: Props) {
  const { t } = useTranslation();
  const uid = useId();
  const formRef = useRef<HTMLFormElement>(null);
  const [options] = useState(choices);
  const [restored] = useState(() => (initial || selected ? null : loadDraft(owner)));
  const first = initial
    ? undefined
    : (options.find((choice) => choice.code === selected && choice.examType === defaultType) ?? options.find((choice) => choice.examType === defaultType));
  const [courseKey, setCourseKey] = useState(() => {
    if (!restored) return first?.code ?? MANUAL;
    const stillThere = options.some((choice) => choice.code === restored.courseKey && choice.examType === restored.draft.examType);
    return stillThere ? restored.courseKey : MANUAL;
  });
  const blank = (): OwnExamDraft => ({
    examType: initial?.examType ?? defaultType,
    title: initial?.title ?? first?.title ?? "",
    code: initial?.code ?? first?.code ?? "",
    date: initial?.date ?? "",
    start: initial?.start ?? "",
    end: initial?.end ?? "",
    room: initial?.room ?? "",
    note: initial?.note ?? "",
  });
  const [draft, setDraft] = useState<OwnExamDraft>(() => restored?.draft ?? blank());
  const typeOptions = options.filter((choice) => choice.examType === draft.examType);
  const chosen = typeOptions.find((choice) => choice.code === courseKey);
  const linked = initial?.courseId
    ? { courseId: initial.courseId, suffix: initial.suffix ?? null, code: initial.code, title: initial.title }
    : chosen;
  const matched = linked ? undefined : matchChoice(options, draft.code, draft.examType);
  const [errors, setErrors] = useState<OwnErrors>({});
  const [picker, setPicker] = useState<Picker | null>(null);
  const [timeTarget, setTimeTarget] = useState<"start" | "end">("start");
  const endTouched = useRef(Boolean(initial?.end) || Boolean(restored?.endTouched));
  const untouched = useRef(JSON.stringify(blank()));

  useEffect(() => {
    const dirty = JSON.stringify(draft) !== untouched.current;
    onDirty?.(dirty);
    if (initial) return;
    if (dirty) saveDraft(owner, { courseKey, draft, endTouched: endTouched.current });
  }, [draft, courseKey, initial, owner, onDirty]);

  useEffect(() => () => onDirty?.(false), [onDirty]);

  useEffect(() => {
    if (!picker) return;
    if (picker !== "date") return;
    const timer = setTimeout(() => document.getElementById(`${uid}-date-panel`)?.scrollIntoView({ block: "nearest", behavior: "smooth" }), 240);
    return () => clearTimeout(timer);
  }, [picker, uid]);

  const id = (name: string) => `${uid}-${name}`;
  const set = (name: keyof OwnExamDraft) => (value: string) => setDraft((current) => ({ ...current, [name]: value }));
  const message = (field: OwnField) => (errors[field] ? t(`own.errors.${errors[field]}`) : undefined);
  const describe = (field: OwnField) => (errors[field] ? id(`${field}`) + "-error" : undefined);

  function pickCourse(key: string) {
    setCourseKey(key);
    const next = typeOptions.find((choice) => choice.code === key);
    setDraft((current) => ({ ...current, title: next?.title ?? "", code: next?.code ?? "" }));
  }

  function pickType(examType: ExamType) {
    if (examType === draft.examType) return;
    const typedByHand = !chosen && Boolean(draft.title.trim() || draft.code.trim());
    const next = typedByHand ? undefined : options.find((choice) => choice.examType === examType);
    setCourseKey(next?.code ?? MANUAL);
    setDraft((current) => ({
      ...current,
      examType,
      title: next ? next.title : chosen ? "" : current.title,
      code: next ? next.code : chosen ? "" : current.code,
    }));
  }

  function setStart(start: string) {
    setDraft((current) => ({
      ...current,
      start,
      end: endTouched.current ? current.end : (addMinutes(start, 120) ?? current.end),
    }));
  }

  function setEnd(end: string) {
    endTouched.current = true;
    setDraft((current) => ({ ...current, end }));
  }

  function closePicker() {
    const name = picker;
    setPicker(null);
    if (name === "date") document.getElementById(id("date"))?.focus();
  }

  function toggle(name: Picker) {
    if (picker === name) return closePicker();
    if (name === "start" && !draft.start) setStart("09:00");
    if (name === "end" && !draft.end) setEnd(addMinutes(draft.start, 120) ?? "11:00");
    if (name !== "date") setTimeTarget(name);
    setPicker(name);
  }

  function applySlot(slot: { start: string; end: string }) {
    endTouched.current = true;
    setDraft((current) => ({ ...current, start: slot.start, end: slot.end }));
  }

  function keys(event: KeyboardEvent) {
    if (event.key === "Escape" && picker === "date") {
      event.preventDefault();
      event.stopPropagation();
      closePicker();
    }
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
    const link = linked ?? matched;
    clearDraft(owner);
    onSave({
      ...draft,
      title: draft.title.trim(),
      code: draft.code.trim(),
      room: draft.room.trim(),
      note: draft.note.trim(),
      ...(link ? { courseId: link.courseId, suffix: link.suffix } : {}),
    });
  }

  const choosing = !initial && typeOptions.length > 0;

  return (
    <form ref={formRef} noValidate onSubmit={submit} onKeyDown={keys} className="flex min-h-0 flex-auto flex-col">
      <div className="max-h-[calc(92dvh-9.5rem)] min-h-0 flex-auto overflow-y-auto overscroll-contain px-5 pb-4 pt-2">
        <div className="grid gap-3.5">
          {restored && (
            <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-[10px] bg-accent-tint px-3 py-1 text-sm">
              <span>{t("own.restored")}</span>
              <button
                type="button"
                className="press min-h-11 rounded-lg px-2 font-semibold underline underline-offset-[3px]"
                onClick={() => {
                  clearDraft(owner);
                  onStartOver?.();
                }}
              >
                {t("own.startOver")}
              </button>
            </div>
          )}
          {initial?.courseId && linked && (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <CourseChip code={linked.code} tint={tintFor(linked.courseId)} />
              <span className="font-semibold">{linked.title}</span>
            </div>
          )}
          {!initial?.courseId && (
            <fieldset className="m-0 border-0 p-0">
              <legend className="mb-1 text-sm font-semibold">{t("own.type")}</legend>
              <div className="flex gap-6">
                {EXAM_TYPES.map((type) => (
                  <label key={type} className="inline-flex min-h-11 items-center gap-2">
                    <input
                      type="radio"
                      name="examType"
                      className="size-5"
                      checked={draft.examType === type}
                      onChange={() => pickType(type)}
                    />
                    {t(`exams.${type}`)}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {choosing && (
            <Field id={id("course")} label={t("own.course")}>
              <div className="relative">
                <select
                  id={id("course")}
                  value={courseKey}
                  onChange={(event) => pickCourse(event.target.value)}
                  className="min-h-11 w-full cursor-pointer appearance-none rounded-[10px] border border-field-line bg-surface py-2 pl-3 pr-11 font-medium text-ink hover:bg-surface-2"
                >
                  {typeOptions.map((choice) => (
                    <option key={choice.code} value={choice.code}>
                      {choice.code} · {choice.title}
                    </option>
                  ))}
                  <option value={MANUAL}>{t("own.anotherExam")}</option>
                </select>
                <ChevronsUpDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" strokeWidth={1.75} aria-hidden />
              </div>
            </Field>
          )}
          {!linked && (
            <>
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
              <Field id={id("code")} label={t("own.code")} optional={t("own.optional")}>
                <input
                  id={id("code")}
                  name="code"
                  className={INPUT}
                  maxLength={LIMITS.code}
                  value={draft.code}
                  onChange={(event) => set("code")(event.target.value)}
                  autoComplete="off"
                  inputMode="numeric"
                  aria-describedby={matched ? id("match") : undefined}
                />
                {matched && (
                  <p id={id("match")} className="text-sm text-muted">
                    {t("own.matchHint")}
                  </p>
                )}
              </Field>
            </>
          )}
          <div>
            <Field id={id("date")} label={t("own.date")} error={message("date")}>
              <DateButton
                id={id("date")}
                name="date"
                value={draft.date}
                lang={lang}
                open={picker === "date"}
                controls={id("date-panel")}
                onToggle={() => toggle("date")}
                invalid={Boolean(errors.date)}
                describedBy={describe("date")}
              />
            </Field>
            <Collapse open={picker === "date"} id={id("date-panel")}>
              <div className="mt-2 rounded-xl border border-line bg-surface-2">
                <DatePanel
                  value={draft.date}
                  onChange={(iso) => {
                    set("date")(iso);
                    closePicker();
                  }}
                  lang={lang}
                  today={today}
                  monthHint={monthHint}
                  onClose={closePicker}
                />
              </div>
            </Collapse>
          </div>
          <div>
            <div className="grid grid-cols-2 gap-3.5">
              <Field id={id("start")} label={t("own.start")} error={message("start")}>
                <TimeButton
                  id={id("start")}
                  name="start"
                  value={draft.start}
                  open={picker === "start"}
                  controls={id("time-title")}
                  onToggle={() => toggle("start")}
                  invalid={Boolean(errors.start)}
                  describedBy={describe("start")}
                />
              </Field>
              <Field id={id("end")} label={t("own.end")} error={message("end")}>
                <TimeButton
                  id={id("end")}
                  name="end"
                  value={draft.end}
                  open={picker === "end"}
                  controls={id("time-title")}
                  onToggle={() => toggle("end")}
                  invalid={Boolean(errors.end)}
                  describedBy={describe("end")}
                />
              </Field>
            </div>
            <TimePicker
              open={picker === "start" || picker === "end"}
              onOpenChange={(open) => !open && setPicker(null)}
              active={timeTarget}
              start={draft.start}
              end={draft.end}
              onActive={(which) => {
                if (which === "end" && !draft.end) setEnd(addMinutes(draft.start, 120) ?? "11:00");
                setTimeTarget(which);
                setPicker(which);
              }}
              onStart={setStart}
              onEnd={setEnd}
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted">{t("own.usualSlots")}</span>
            {SLOTS.map((slot) => {
              const active = parseTime(draft.start) === slot.start && parseTime(draft.end) === slot.end;
              return (
                <button
                  key={slot.start}
                  type="button"
                  aria-pressed={active}
                  onClick={() => applySlot(slot)}
                  className="press min-h-11 rounded-full border border-field-line bg-surface px-3.5 text-sm font-semibold tabular-nums hover:bg-surface-2 aria-pressed:border-transparent aria-pressed:bg-accent aria-pressed:text-accent-ink"
                >
                  {slot.start}–{slot.end}
                </button>
              );
            })}
          </div>
          <Field id={id("room")} label={t("own.room")} optional={t("own.optional")}>
            <input id={id("room")} name="room" className={INPUT} maxLength={LIMITS.room} value={draft.room} onChange={(event) => set("room")(event.target.value)} autoComplete="off" />
          </Field>
          <Field id={id("note")} label={t("own.note")} optional={t("own.optional")}>
            <input id={id("note")} name="note" className={INPUT} maxLength={LIMITS.note} value={draft.note} onChange={(event) => set("note")(event.target.value)} autoComplete="off" />
          </Field>
          <p className="text-sm text-muted">{t("own.storage")}</p>
        </div>
      </div>
      <div className="flex shrink-0 gap-2.5 border-t border-line bg-surface px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <Button type="submit" className="flex-1 md:flex-none">
          {initial ? t("own.saveChanges") : t("own.save")}
        </Button>
        <Button
          variant="ghost"
          onClick={() => {
            clearDraft(owner);
            onCancel();
          }}
        >
          {t("own.cancel")}
        </Button>
      </div>
    </form>
  );
}
