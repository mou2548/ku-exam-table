import { Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Calendar } from "@/components/exams/Calendar";
import { DayPanel } from "@/components/exams/DayPanel";
import { DownloadButton } from "@/components/exams/DownloadButton";
import { MissingPanel } from "@/components/exams/MissingPanel";
import { NextExam } from "@/components/exams/NextExam";
import { OwnExamForm, type Prefill } from "@/components/exams/OwnExamForm";
import { StatusPanel } from "@/components/exams/StatusPanel";
import { TermToggle } from "@/components/exams/TermToggle";
import { Footer } from "@/components/Footer";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/button";
import { buildWeeks } from "@/lib/calendar";
import type { Lang } from "@/lib/dates";
import { defaultTerm, findOverlaps, groupExams, nextExam, overlapPartners, selectDocuments, versionKey, visibleMissing } from "@/lib/exams";
import { coversMissing, loadOwnExams, newId, ownToEntry, saveOwnExams, type OwnExam, type OwnExamDraft } from "@/lib/own";
import type { Session } from "@/lib/session";
import { courseCode } from "@/lib/exams";
import { courseName } from "@/lib/names";
import type { ExamType, MissingItem } from "@/lib/types";

interface Props {
  session: Session;
  today: string;
  onBusy?: (busy: boolean) => void;
}

export function ExamsPage({ session, today, onBusy }: Props) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language === "th" ? "th" : "en") as Lang;
  const { data } = session;

  const [chosen, setChosen] = useState<Record<string, number>>({});
  const selected = useMemo(() => selectDocuments(data.documents, chosen), [data.documents, chosen]);
  const selectedIds = useMemo(() => new Set(selected.map((document) => document.id)), [selected]);
  const entries = useMemo(
    () => groupExams(data.exams.filter((item) => selectedIds.has(item.document_id))),
    [data.exams, selectedIds],
  );
  const byType = useMemo(
    () => ({
      midterm: entries.filter((entry) => entry.examType === "midterm"),
      final: entries.filter((entry) => entry.examType === "final"),
    }),
    [entries],
  );
  const [type, setType] = useState<ExamType>(() => defaultTerm(byType, today));

  const [own, setOwn] = useState<OwnExam[]>(loadOwnExams);
  const [form, setForm] = useState<{ id: string | null; prefill?: Prefill } | null>(() =>
    import.meta.env.DEV && new URLSearchParams(location.search).get("form") === "new" ? { id: null } : null,
  );
  const [confirmingRemoveAll, setConfirmingRemoveAll] = useState(false);
  const pendingScroll = useRef<string | null>(null);
  const ownForTerm = useMemo(() => own.filter((item) => item.term === data.term), [own, data.term]);
  const mine = useMemo(
    () => ownForTerm.filter((item) => item.examType === type).map(ownToEntry),
    [ownForTerm, type],
  );
  const current = useMemo(
    () => [...byType[type], ...mine].sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start) || a.code.localeCompare(b.code)),
    [byType, type, mine],
  );

  const scrollBefore = useRef(0);
  const [earlierFor, setEarlierFor] = useState<ExamType | null>(null);

  useEffect(() => {
    if (form) document.getElementById("own-form")?.scrollIntoView({ block: "nearest" });
  }, [form]);

  function openForm(next: { id: string | null; prefill?: Prefill }) {
    scrollBefore.current = window.scrollY;
    setForm(next);
  }

  function cancelForm() {
    setForm(null);
    const top = scrollBefore.current;
    requestAnimationFrame(() => window.scrollTo({ top, behavior: "instant" }));
  }

  useEffect(() => {
    if (!pendingScroll.current) return;
    document.getElementById(`day-${pendingScroll.current}`)?.scrollIntoView({ block: "start" });
    pendingScroll.current = null;
  }, [current]);

  function commit(next: OwnExam[]) {
    setOwn(next);
    saveOwnExams(next);
  }

  function addForCourse(item: MissingItem) {
    openForm({
      id: null,
      prefill: {
        courseId: item.course_id,
        suffix: item.course_suffix,
        code: courseCode(item.course_id, item.course_suffix),
        title: courseName({ nameEn: item.name_en, nameTh: item.name_th }, lang, item.course_id),
        examType: item.exam_type,
      },
    });
  }

  function saveOwn(draft: OwnExamDraft) {
    const id = form?.id ?? newId();
    const saved: OwnExam = { id, term: data.term, ...draft };
    commit(form?.id ? own.map((item) => (item.id === id ? saved : item)) : [...own, saved]);
    pendingScroll.current = draft.date;
    if (draft.date < today) setEarlierFor(draft.examType);
    setType(draft.examType);
    setForm(null);
  }

  const editing = form?.id ? own.find((item) => item.id === form.id) : undefined;
  const upcoming = useMemo(() => current.filter((entry) => entry.date >= today), [current, today]);
  const overlaps = useMemo(() => findOverlaps(upcoming), [upcoming]);
  const next = nextExam(current, today);
  const weeks = useMemo(() => buildWeeks(current), [current]);
  const partners = useMemo(() => overlapPartners(overlaps), [overlaps]);
  const days = [...new Set(current.map((entry) => entry.date))];
  const earlierDays = days.filter((iso) => iso < today);
  const hasUpcomingDays = earlierDays.length < days.length;
  const showEarlier = !hasUpcomingDays || earlierFor === type;
  const shownDays = days.filter((iso) => showEarlier || iso >= today);
  const documents = data.documents.filter((document) => document.exam_type === type);
  const selectedHere = selected.filter((document) => document.exam_type === type);
  const missing = visibleMissing(data.missing, selectedHere).filter((item) => !coversMissing(own, item, data.term));
  const draftIds = new Set(selectedHere.filter((document) => document.is_draft).map((document) => document.id));
  const typeLabel = t(`exams.${type}`).toLowerCase();
  const download = { entries: current, term: data.term, type, lang, draftIds };

  const inPlace = Boolean(
    form?.prefill &&
      missing.some(
        (item) =>
          item.course_id === form.prefill!.courseId &&
          item.course_suffix === form.prefill!.suffix &&
          item.exam_type === type,
      ),
  );
  const formNode = form && (
    <OwnExamForm
      key={form.id ?? form.prefill?.courseId ?? "new"}
      initial={editing}
      prefill={form.prefill}
      today={today}
      monthHint={current[0]?.date ?? today}
      lang={lang}
      defaultType={type}
      embedded={inPlace}
      onDirty={onBusy}
      onSave={saveOwn}
      onCancel={cancelForm}
    />
  );

  const [year, semester] = data.term.split("/");

  return (
    <>
      <main className="mx-auto max-w-[1280px] px-4 pb-24 pt-5 md:pb-10">
        <div className="mb-3.5 flex items-end justify-between gap-4">
          <div>
            <h1 className="text-[26px] font-bold leading-tight tracking-tight">{t("exams.title")}</h1>
            <p className="mt-0.5 text-muted">
              {t("exams.term", { year, n: semester, semester: t(`exams.semester.${semester}`, { defaultValue: data.term }) })}
            </p>
          </div>
          <DownloadButton {...download} id="download-top" className="hidden md:block" />
        </div>
        <TermToggle value={type} onChange={setType} />
        <div className="mb-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
          {!form && (
            <Button variant="ghost" onClick={() => openForm({ id: null })}>
              <Plus className="size-5" strokeWidth={1.75} aria-hidden />
              {t("own.add")}
            </Button>
          )}
          {ownForTerm.length > 0 && (
            <>
              <span className="text-sm text-muted">{t("own.count", { count: ownForTerm.length })}</span>
              <button
                type="button"
                className="min-h-11 rounded-lg px-2 text-sm font-semibold underline underline-offset-[3px]"
                onClick={() => {
                  if (confirmingRemoveAll) {
                    commit(own.filter((item) => item.term !== data.term));
                    setConfirmingRemoveAll(false);
                  } else setConfirmingRemoveAll(true);
                }}
                onBlur={() => setConfirmingRemoveAll(false)}
              >
                {confirmingRemoveAll ? t("own.confirmRemoveAll") : t("own.removeAll")}
              </button>
            </>
          )}
        </div>
        {form && !inPlace && formNode}
        <div
          key={type}
          className={cn(
            "rise",
            weeks.length > 0 && "lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-6",
          )}
        >
          <div className="lg:col-start-1 lg:row-start-1">
            {next && <NextExam entry={next} lang={lang} />}
            {(documents.length > 0 || overlaps.pairs.length > 0) && (
              <StatusPanel
                entries={upcoming}
                overlaps={overlaps}
                missing={missing}
                documents={documents}
                selectedIds={selectedIds}
                onSelect={(document) => setChosen((previous) => ({ ...previous, [versionKey(document)]: document.id }))}
                lang={lang}
              />
            )}
          </div>
          <div className="lg:sticky lg:top-[calc(var(--topbar-h)+16px)] lg:col-start-1 lg:row-start-2 lg:self-start">
            <Calendar weeks={weeks} overlapKeys={overlaps.keys} today={today} lang={lang} onDay={(iso) => iso < today && setEarlierFor(type)} />
            {current.length > 0 && <DownloadButton {...download} id="download-list" className="mb-3.5 md:hidden" />}
          </div>
          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            {documents.length === 0 && (
              <p className="mb-3.5 rounded-xl border border-line bg-surface px-4 py-3.5 text-muted">
                {t("exams.empty", { type: typeLabel })}
              </p>
            )}
            {documents.length > 0 && current.length === 0 && (
              <p className="mb-3.5 rounded-xl border border-line bg-surface px-4 py-3.5 text-muted">
                {t("exams.noExamsForYou", { type: typeLabel })}
              </p>
            )}
            {hasUpcomingDays && earlierDays.length > 0 && (
              <Button variant="ghost" className="mb-3.5 w-full" aria-expanded={showEarlier} onClick={() => setEarlierFor(showEarlier ? null : type)}>
                {showEarlier ? t("exams.hideEarlier") : t("exams.showEarlier", { count: earlierDays.length })}
              </Button>
            )}
            {shownDays.map((iso) => (
              <DayPanel
                key={iso}
                iso={iso}
                entries={current.filter((entry) => entry.date === iso)}
                lang={lang}
                today={today}
                overlapKeys={overlaps.keys}
                partners={partners}
                nextKey={next?.key}
                draftDocumentIds={draftIds}
                onEditOwn={(id) => openForm({ id })}
                onDeleteOwn={(id) => commit(own.filter((item) => item.id !== id))}
              />
            ))}
            <MissingPanel items={missing} lang={lang} onAdd={addForCourse} openCode={inPlace ? courseCode(form!.prefill!.courseId, form!.prefill!.suffix) : undefined} form={inPlace ? formNode : undefined} />
          </div>
        </div>
      </main>
      <Footer />
    </>
  );
}
