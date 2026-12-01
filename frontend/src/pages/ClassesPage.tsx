import { useTranslation } from "react-i18next";
import { ClassRow } from "@/components/classes/ClassRow";
import { SessionLine, SessionNotice } from "@/components/exams/SessionLine";
import { Footer } from "@/components/Footer";
import { Badge } from "@/components/ui/badge";
import { groupByDay, parseClasses, referenceDay, weekdayIndex } from "@/lib/classes";
import { formatDate, type Lang } from "@/lib/dates";
import type { Session } from "@/lib/session";
import { useMemo } from "react";

export function ClassesPage({ session, now, today }: { session: Session; now: number; today: string }) {
  const { t, i18n } = useTranslation();
  const { data } = session;
  const lang = (i18n.language === "th" ? "th" : "en") as Lang;
  const entries = useMemo(() => parseClasses(data.classes), [data.classes]);
  const days = useMemo(() => groupByDay(entries), [entries]);
  const todayDay = weekdayIndex(today);
  const [year, semester] = data.term.split("/");

  return (
    <>
      <main className="mx-auto max-w-[900px] px-4 pb-24 pt-5 md:pb-10">
        <SessionNotice session={session} now={now} />
        <div className="mb-3.5">
          <h1 className="text-[26px] font-bold leading-tight tracking-tight">{t("classes.title")}</h1>
          <p className="mt-0.5 text-muted">
            {t("classes.sub", { year, n: semester, semester: t(`exams.semester.${semester}`, { defaultValue: data.term }) })}
          </p>
          <SessionLine expiresAt={session.expiresAt} lang={lang} />
        </div>
        {entries.length === 0 && (
          <p className="mb-3.5 rounded-xl border border-line bg-surface px-4 py-3.5 text-muted">{t("classes.empty")}</p>
        )}
        {entries.length > 0 &&
          days.map(({ day, entries: dayEntries }) => (
            <section
              key={day ?? "other"}
              className="mb-3.5 scroll-mt-[calc(var(--topbar-h)+12px)] overflow-clip rounded-[14px] border border-line bg-surface shadow-card"
            >
              <div className="sticky top-[var(--topbar-h)] z-[5] flex items-center justify-between gap-3 border-b border-line bg-surface-2 px-4 py-3">
                <h2 className="flex items-center gap-2.5 text-base font-bold">
                  {day === null ? t("classes.otherDay") : formatDate(referenceDay(day), lang, { weekday: "long" })}
                  {day === todayDay && <Badge tone="next">{t("classes.today")}</Badge>}
                </h2>
                <span className="text-sm text-muted">{dayEntries.length ? t("classes.class", { count: dayEntries.length }) : ""}</span>
              </div>
              {dayEntries.length > 0 ? (
                <ul className="m-0 list-none p-0">
                  {dayEntries.map((entry) => (
                    <ClassRow key={entry.key} entry={entry} lang={lang} />
                  ))}
                </ul>
              ) : (
                <p className="px-4 py-3.5 text-sm text-muted">{t("classes.none")}</p>
              )}
            </section>
          ))}
      </main>
      <Footer withSource={false} wide />
    </>
  );
}
