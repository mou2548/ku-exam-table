import { useEffect, useRef, useState } from "react";
import { addMinutes } from "@/lib/pickers";
import { clearDraft, loadDraft, saveDraft } from "@/lib/ownDraft";
import {
  isExamPart,
  MANUAL_COURSE,
  matchChoice,
  switchExamType,
  validateDraft,
  type CourseChoice,
  type ExamPart,
  type OwnErrors,
  type OwnExam,
  type OwnExamDraft,
  type OwnField,
} from "@/lib/own";
import type { ExamType } from "@/lib/types";

interface Options {
  owner: string;
  initial?: OwnExam;
  choices: CourseChoice[];
  preselectCode?: string;
  presetDate?: string;
  defaultType: ExamType;
  onDirty?: (dirty: boolean) => void;
}

const FIELD_ORDER: OwnField[] = ["title", "date", "start", "end"];

function withoutBadPart(draft: OwnExamDraft): OwnExamDraft {
  return draft.part === undefined || isExamPart(draft.part) ? draft : { ...draft, part: undefined };
}

export function useOwnExamDraft({ owner, initial, choices, preselectCode, presetDate, defaultType, onDirty }: Options) {
  const [options] = useState(choices);
  const [restored] = useState(() => (initial || preselectCode || presetDate ? null : loadDraft(owner)));
  const first = initial
    ? undefined
    : (options.find((choice) => choice.code === preselectCode && choice.examType === defaultType) ?? options.find((choice) => choice.examType === defaultType));
  const [courseKey, setCourseKey] = useState(() => {
    if (!restored) return first?.code ?? MANUAL_COURSE;
    const stillThere = options.some((choice) => choice.code === restored.courseKey && choice.examType === restored.draft.examType);
    return stillThere ? restored.courseKey : MANUAL_COURSE;
  });
  const startPart = initial ? initial.part : first?.part;
  const blank = (): OwnExamDraft => ({
    examType: initial?.examType ?? defaultType,
    title: initial?.title ?? first?.title ?? "",
    code: initial?.code ?? first?.code ?? "",
    date: initial?.date ?? presetDate ?? "",
    start: initial?.start ?? "",
    end: initial?.end ?? "",
    room: initial?.room ?? "",
    note: initial?.note ?? "",
    ...(startPart ? { part: startPart } : {}),
  });
  const [draft, setDraft] = useState<OwnExamDraft>(() => (restored ? withoutBadPart(restored.draft) : blank()));
  const [errors, setErrors] = useState<OwnErrors>({});
  const endTouched = useRef(Boolean(initial?.end) || Boolean(restored?.endTouched));
  const untouched = useRef(JSON.stringify(blank()));

  const typeOptions = options.filter((choice) => choice.examType === draft.examType);
  const chosen = typeOptions.find((choice) => choice.code === courseKey);
  const linked = initial?.courseId
    ? { courseId: initial.courseId, suffix: initial.suffix ?? null, code: initial.code, title: initial.title }
    : chosen;
  const matched = linked ? undefined : matchChoice(options, draft.code, draft.examType);

  useEffect(() => {
    const dirty = JSON.stringify(draft) !== untouched.current;
    onDirty?.(dirty);
    if (initial) return;
    if (dirty) saveDraft(owner, { courseKey, draft, endTouched: endTouched.current });
  }, [draft, courseKey, initial, owner, onDirty]);

  useEffect(() => () => onDirty?.(false), [onDirty]);

  const set = (name: keyof OwnExamDraft) => (value: string) => setDraft((current) => ({ ...current, [name]: value }));

  function pickCourse(key: string) {
    setCourseKey(key);
    const next = typeOptions.find((choice) => choice.code === key);
    setDraft((current) => ({ ...current, title: next?.title ?? "", code: next?.code ?? "", part: next?.part }));
  }

  function pickType(examType: ExamType) {
    if (examType === draft.examType) return;
    const next = switchExamType(options, draft, chosen, examType);
    setCourseKey(next.courseKey);
    setDraft((current) => ({ ...current, examType, title: next.title, code: next.code, part: undefined }));
  }

  function setPart(part: ExamPart | undefined) {
    setDraft((current) => ({ ...current, part }));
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

  function applySlot(slot: { start: string; end: string }) {
    endTouched.current = true;
    setDraft((current) => ({ ...current, start: slot.start, end: slot.end }));
  }

  function validate() {
    const found = validateDraft(draft);
    setErrors(found);
    return FIELD_ORDER.find((field) => found[field]) ?? null;
  }

  function toSave(): OwnExamDraft {
    const link = linked ?? matched;
    const { part, ...rest } = draft;
    return {
      ...rest,
      title: draft.title.trim(),
      code: draft.code.trim(),
      room: draft.room.trim(),
      note: draft.note.trim(),
      ...(link ? { courseId: link.courseId, suffix: link.suffix } : {}),
      ...(link && part ? { part } : {}),
    };
  }

  const discard = () => clearDraft(owner);

  return { restored: restored !== null, draft, courseKey, errors, typeOptions, linked, matched, set, setStart, setEnd, applySlot, pickCourse, pickType, setPart, validate, toSave, discard };
}
