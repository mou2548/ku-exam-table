import { Download } from "lucide-react";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { Calendar } from "@/components/exams/Calendar";
import { DayPanel } from "@/components/exams/DayPanel";
import { MissingPanel } from "@/components/exams/MissingPanel";
import { NextExam } from "@/components/exams/NextExam";
import { SessionLine, SessionWarning } from "@/components/exams/SessionLine";
import { StatusPanel } from "@/components/exams/StatusPanel";
import { TermToggle } from "@/components/exams/TermToggle";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { buildWeeks } from "@/lib/calendar";
import type { Lang } from "@/lib/dates";
import { defaultTerm, findOverlaps, groupExams, nextExam } from "@/lib/exams";
import { remainingMs, WARNING_MS, type Session } from "@/lib/session";
import type { ExamType } from "@/lib/types";

interface Props {
  session: Session;
  now: number;
  today: string;
  onLoginAgain: () => void;
}

function DownloadButton({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <div className={className}>
      <Button disabled aria-describedby="download-note" className="w-full">
        <Download className="size-5" strokeWidth={1.75} aria-hidden />
        {t("exams.download")}
      </Button>
      <p id="download-note" className="mt-1 text-sm text-muted md:text-right">
        {t("exams.downloadSoon")}
      </p>
    </div>
  );
}

export function ExamsPage({ session, now, today, onLoginAgain }: Props) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language === "th" ? "th" : "en") as Lang;
  const { data } = session;

  const entries = useMemo(() => groupExams(data.exams), [data.exams]);
  const byType = useMemo(
    () => ({
      midterm: entries.filter((entry) => entry.examType === "midterm"),
      final: entries.filter((entry) => entry.examType === "final"),
    }),
    [entries],
  );
  const [type, setType] = useState<ExamType>(() => defaultTerm(byType, today));

  const current = byType[type];
  const upcoming = useMemo(() => current.filter((entry) => entry.date >= today), [current, today]);
  const overlaps = useMemo(() => findOverlaps(upcoming), [upcoming]);
  const next = nextExam(current, today);
  const weeks = useMemo(() => buildWeeks(current), [current]);
  const days = [...new Set(current.map((entry) => entry.date))];
  const documents = data.documents.filter((document) => document.exam_type === type);
  const missing = data.missing.filter((item) => item.exam_type === type);
  const draftIds = new Set(documents.filter((document) => document.is_draft).map((document) => document.id));
  const typeLabel = t(`exams.${type}`).toLowerCase();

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
          <DownloadButton className="hidden md:block" />
        </div>
        <TermToggle value={type} onChange={setType} />
        {next && <NextExam entry={next} lang={lang} />}
        {documents.length > 0 && (
          <StatusPanel entries={upcoming} overlaps={overlaps} missing={missing} documents={documents} lang={lang} />
        )}
        <Calendar weeks={weeks} overlapKeys={overlaps.keys} today={today} lang={lang} />
        {current.length > 0 && <DownloadButton className="mb-3.5 md:hidden" />}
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
          />
        ))}
        <MissingPanel items={missing} lang={lang} />
      </main>
      <Footer />
    </>
  );
}
