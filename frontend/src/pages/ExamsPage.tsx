import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Calendar } from "@/components/exams/Calendar";
import { DayPanel } from "@/components/exams/DayPanel";
import { DownloadButton } from "@/components/exams/DownloadButton";
import { EarlierDays } from "@/components/exams/EarlierDays";
import { ExamTypeToggle } from "@/components/exams/ExamTypeToggle";
import { MissingPanel } from "@/components/exams/MissingPanel";
import { NextExam } from "@/components/exams/NextExam";
import { OwnExamSheet } from "@/components/exams/OwnExamSheet";
import { OwnExamsBar } from "@/components/exams/OwnExamsBar";
import { StatusPanel } from "@/components/exams/StatusPanel";
import { Footer } from "@/components/Footer";
import { EmptyNote } from "@/components/ui/empty-note";
import { PageHeader } from "@/components/ui/page-header";
import { isDemo } from "@/lib/demo";
import { useLang } from "@/hooks/useLang";
import { useOwnExams } from "@/hooks/useOwnExams";
import { dayId } from "@/lib/anchors";
import { cn } from "@/lib/cn";
import { courseCode, courseName } from "@/lib/course";
import { devForm } from "@/lib/devFlags";
import { buildExamView, initialExamType } from "@/lib/examView";
import { versionKey, type ExamEntry, type OfficialEntry } from "@/lib/exams";
import { overrideFrom, withSections, type OwnExam } from "@/lib/own";
import type { Session } from "@/lib/session";
import type { ExamType } from "@/lib/types";

interface Props {
  session: Session;
  today: string;
  time?: string;
  onBusy?: (busy: boolean) => void;
  onSessionEnded?: () => void;
}

interface FormTarget {
  exam?: OwnExam;
  original?: OfficialEntry;
  preselectCode?: string;
  presetDate?: string;
}

export function ExamsPage({ session, today, time, onBusy, onSessionEnded }: Props) {
  const { t } = useTranslation();
  const lang = useLang();
  const { data } = session;
  const ownExams = useOwnExams(data.token, onSessionEnded);

  const [chosen, setChosen] = useState<Record<string, number>>({});
  const [type, setType] = useState<ExamType>(() => initialExamType(data, today));
  const [earlierFor, setEarlierFor] = useState<ExamType | null>(null);
  const openedByFlag = devForm();
  const [form, setForm] = useState<FormTarget | null>(openedByFlag ? {} : null);
  const [formOpen, setFormOpen] = useState(openedByFlag);
  const pendingScroll = useRef<string | null>(null);

  const view = useMemo(
    () => buildExamView({ data, chosen, own: ownExams.own, ownLoading: ownExams.isLoading, type, today, time, lang }),
    [data, chosen, ownExams.own, ownExams.isLoading, type, today, time, lang],
  );
  const { current, overlaps, documents, missing, weeks, earlierDays } = view;
  const showEarlier = !view.hasUpcomingDays || earlierFor === type;
  const typeLabel = t(`exams.${type}`).toLowerCase();
  const download = { entries: current, term: data.term, type };
  const [year, semester] = data.term.split("/");

  useEffect(() => {
    if (!pendingScroll.current) return;
    document.getElementById(dayId(pendingScroll.current))?.scrollIntoView({ block: "start" });
    pendingScroll.current = null;
  }, [current]);

  function openForm(next: FormTarget) {
    setForm(next);
    setFormOpen(true);
  }

  function editEntry(entry: ExamEntry) {
    if (entry.kind === "official") {
      openForm({ exam: overrideFrom(entry, data.term, courseName(entry, lang, entry.code)), original: entry });
      return;
    }
    openForm({ exam: ownExams.own.find((item) => item.id === entry.ownId), original: entry.original });
  }

  const editingId = form?.exam?.id;
  const removable = editingId !== undefined && ownExams.own.some((item) => item.id === editingId);

  function removeEditing() {
    if (editingId === undefined) return;
    ownExams.remove(editingId);
    setFormOpen(false);
  }

  function saved(exam: OwnExam) {
    pendingScroll.current = exam.date;
    if (exam.date < today) setEarlierFor(exam.examType);
    setType(exam.examType);
  }

  const renderDay = (iso: string) => (
    <DayPanel
      key={iso}
      iso={iso}
      entries={current.filter((entry) => entry.date === iso)}
      today={today}
      overlapKeys={overlaps.keys}
      partners={view.partners}
      nextKey={view.next?.key}
      onEdit={editEntry}
    />
  );

  return (
    <>
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-5">
        <PageHeader
          title={t("exams.title")}
          tag={isDemo() ? t("demo.tag") : undefined}
          subtitle={t("exams.term", { year, n: semester, semester: t(`exams.semester.${semester}`, { defaultValue: data.term }) })}
        >
          <DownloadButton {...download} id="download-top" className="hidden md:block" />
        </PageHeader>
        <ExamTypeToggle value={type} onChange={setType} />
        <OwnExamsBar
          count={view.ownForTerm.length}
          error={ownExams.error}
          onAdd={() => openForm({})}
          onRemoveAll={() => ownExams.removeAll(data.term)}
        />
        <div
          key={type}
          className={cn(
            "rise",
            weeks.length > 0 && "lg:grid lg:grid-cols-[minmax(0,1.45fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] lg:gap-x-6",
          )}
        >
          <div className="lg:col-start-1 lg:row-start-1">
            {view.next && <NextExam entry={view.next} />}
            {(documents.length > 0 || overlaps.pairs.length > 0) && (
              <StatusPanel
                entries={view.upcoming}
                overlaps={overlaps}
                missing={missing}
                documents={documents}
                selectedIds={view.selectedIds}
                onSelect={(document) => setChosen((previous) => ({ ...previous, [versionKey(document)]: document.id }))}
              />
            )}
          </div>
          <div className="lg:sticky lg:top-[calc(var(--topbar-h)+16px)] lg:col-start-1 lg:row-start-2 lg:self-start">
            <Calendar
              weeks={weeks}
              overlapKeys={overlaps.keys}
              today={today}
              onDay={(iso) => iso < today && setEarlierFor(type)}
              onAdd={(iso) => openForm({ presetDate: iso })}
            />
            {current.length > 0 && <DownloadButton {...download} id="download-list" className="mb-3.5 md:hidden" />}
          </div>
          <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
            {documents.length === 0 && <EmptyNote>{t("exams.empty", { type: typeLabel })}</EmptyNote>}
            {documents.length > 0 && current.length === 0 && <EmptyNote>{t("exams.noExamsForYou", { type: typeLabel })}</EmptyNote>}
            <EarlierDays
              count={earlierDays.length}
              open={showEarlier}
              collapsible={view.hasUpcomingDays}
              onOpenChange={(open) => setEarlierFor(open ? type : null)}
            >
              {earlierDays.map(renderDay)}
            </EarlierDays>
            {view.days.filter((iso) => iso >= today).map(renderDay)}
            <MissingPanel items={missing} onAdd={(item) => openForm({ preselectCode: courseCode(item.course_id, item.course_suffix) })} />
          </div>
        </div>
      </main>
      {form && (
        <OwnExamSheet
          open={formOpen}
          onOpenChange={setFormOpen}
          owner={data.student_code}
          term={data.term}
          editing={form.exam}
          original={form.original}
          onDelete={removable && !form.original ? removeEditing : undefined}
          onRevert={removable && form.original ? removeEditing : undefined}
          preselectCode={form.preselectCode}
          presetDate={form.presetDate}
          splitCodes={view.splitCodes}
          choices={view.choices}
          defaultType={type}
          today={today}
          monthHint={current[0]?.date ?? today}
          scheduled={view.scheduled}
          onDirty={onBusy}
          onSave={(exam) => ownExams.save(withSections(exam, data.classes))}
          onSaved={saved}
        />
      )}
      <Footer />
    </>
  );
}
