import { Plus } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Calendar } from "@/components/exams/Calendar";
import { DayPanel } from "@/components/exams/DayPanel";
import { DownloadButton } from "@/components/exams/DownloadButton";
import { MissingPanel } from "@/components/exams/MissingPanel";
import { NextExam } from "@/components/exams/NextExam";
import { OwnExamForm } from "@/components/exams/OwnExamForm";
import { SessionLine, SessionWarning } from "@/components/exams/SessionLine";
import { StatusPanel } from "@/components/exams/StatusPanel";
import { TermToggle } from "@/components/exams/TermToggle";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { buildWeeks } from "@/lib/calendar";
import type { Lang } from "@/lib/dates";
import { defaultTerm, findOverlaps, groupExams, nextExam, selectDocuments, versionKey, visibleMissing } from "@/lib/exams";
import { loadOwnExams, newId, ownToEntry, saveOwnExams, type OwnExam, type OwnExamDraft } from "@/lib/own";
import { remainingMs, WARNING_MS, type Session } from "@/lib/session";
import type { ExamType } from "@/lib/types";

interface Props {
  session: Session;
  now: number;
  today: string;
  onLoginAgain: () => void;
}

export function ExamsPage({ session, now, today, onLoginAgain }: Props) {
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
  const [form, setForm] = useState<{ id: string | null } | null>(() =>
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

  useEffect(() => {
    if (!pendingScroll.current) return;
    document.getElementById(`day-${pendingScroll.current}`)?.scrollIntoView({ block: "start" });
    pendingScroll.current = null;
  }, [current]);

  function commit(next: OwnExam[]) {
    setOwn(next);
    saveOwnExams(next);
  }

  function saveOwn(draft: OwnExamDraft) {
    const id = form?.id ?? newId();
    const saved: OwnExam = { id, term: data.term, ...draft };
    commit(form?.id ? own.map((item) => (item.id === id ? saved : item)) : [...own, saved]);
    pendingScroll.current = draft.date;
    setType(draft.examType);
    setForm(null);
  }

  const editing = form?.id ? own.find((item) => item.id === form.id) : undefined;
  const upcoming = useMemo(() => current.filter((entry) => entry.date >= today), [current, today]);
  const overlaps = useMemo(() => findOverlaps(upcoming), [upcoming]);
  const next = nextExam(current, today);
  const weeks = useMemo(() => buildWeeks(current), [current]);
  const days = [...new Set(current.map((entry) => entry.date))];
  const documents = data.documents.filter((document) => document.exam_type === type);
  const selectedHere = selected.filter((document) => document.exam_type === type);
  const missing = visibleMissing(data.missing, selectedHere);
  const draftIds = new Set(selectedHere.filter((document) => document.is_draft).map((document) => document.id));
  const typeLabel = t(`exams.${type}`).toLowerCase();
  const download = { entries: current, term: data.term, type, lang, draftIds };

  const [year, semester] = data.term.split("/");
  const left = remainingMs(session, now);
  const warning = left > 0 && left <= WARNING_MS;

  return (
    <>
      <main className="mx-auto max-w-[900px] px-4 pb-24 pt-5 md:pb-10">
        {warning && <SessionWarning minutes={Math.max(1, Math.ceil(left / 60000))} onLoginAgain={onLoginAgain} />}
        <div className="mb-3.5 flex items-end justify-between gap-4">
          <div>
            <h1 className="text-[26px] font-bold leading-tight tracking-tight">{t("exams.title")}</h1>
            <p className="mt-0.5 text-muted">
              {t("exams.term", { year, n: semester, semester: t(`exams.semester.${semester}`, { defaultValue: data.term }) })}
            </p>
            <SessionLine expiresAt={session.expiresAt} lang={lang} />
          </div>
          <DownloadButton {...download} id="download-top" className="hidden md:block" />
        </div>
        <TermToggle value={type} onChange={setType} />
        <div className="mb-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
          {!form && (
            <Button variant="ghost" onClick={() => setForm({ id: null })}>
              <Plus className="size-5" strokeWidth={1.75} aria-hidden />
              {t("own.add")}
            </Button>
          )}
          {ownForTerm.length > 0 && (
            <>
              <span className="text-sm text-muted">{t("own.count", { count: ownForTerm.length })}</span>
              <button
                type="button"
                className="min-h-9 rounded-lg px-2 text-sm font-semibold underline underline-offset-[3px]"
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
        {form && (
          <OwnExamForm
            key={form.id ?? "new"}
            initial={editing}
            defaultType={type}
            onSave={saveOwn}
            onCancel={() => setForm(null)}
          />
        )}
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
        <Calendar weeks={weeks} overlapKeys={overlaps.keys} today={today} lang={lang} />
        {current.length > 0 && <DownloadButton {...download} id="download-list" className="mb-3.5 md:hidden" />}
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
        {days.map((iso) => (
          <DayPanel
            key={iso}
            iso={iso}
            entries={current.filter((entry) => entry.date === iso)}
            lang={lang}
            today={today}
            overlapKeys={overlaps.keys}
            nextKey={next?.key}
            draftDocumentIds={draftIds}
            onEditOwn={(id) => setForm({ id })}
            onDeleteOwn={(id) => commit(own.filter((item) => item.id !== id))}
          />
        ))}
        <MissingPanel items={missing} lang={lang} />
      </main>
      <Footer />
    </>
  );
}
