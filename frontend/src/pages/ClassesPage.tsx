import { useTranslation } from "react-i18next";
import { ClassRow } from "@/components/classes/ClassRow";
import { Footer } from "@/components/Footer";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyNote } from "@/components/ui/empty-note";
import { PageHeader } from "@/components/ui/page-header";
import { groupByDay, parseClasses, referenceDay, weekdayIndex } from "@/lib/classes";
import { formatDate, type Lang } from "@/lib/dates";
import type { ExamsResponse } from "@/lib/types";
import { useMemo } from "react";

export function ClassesPage({ data, today }: { data: ExamsResponse; today: string }) {
  const { t, i18n } = useTranslation();
  const lang = (i18n.language === "th" ? "th" : "en") as Lang;
  const entries = useMemo(() => parseClasses(data.classes), [data.classes]);
  const days = useMemo(() => groupByDay(entries), [entries]);
  const todayDay = weekdayIndex(today);
  const [year, semester] = data.term.split("/");

  return (
    <>
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-5">
        <PageHeader
          title={t("classes.title")}
          subtitle={t("classes.sub", { year, n: semester, semester: t(`exams.semester.${semester}`, { defaultValue: data.term }) })}
        />
        {entries.length === 0 && <EmptyNote>{t("classes.empty")}</EmptyNote>}
        <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6">
          {entries.length > 0 &&
            days.map(({ day, entries: dayEntries }) => (
              <Card key={day ?? "other"} asChild className="@container mb-3.5 scroll-mt-[calc(var(--topbar-h)+12px)] overflow-clip">
                <section>
                  <CardHeader className="sticky top-[var(--topbar-h)] z-[5]">
                    <h2 className="flex items-center gap-2.5 text-base font-bold">
                      {day === null ? t("classes.otherDay") : formatDate(referenceDay(day), lang, { weekday: "long" })}
                      {day === todayDay && <Badge tone="next">{t("classes.today")}</Badge>}
                    </h2>
                    <span className="text-sm text-muted">{dayEntries.length ? t("classes.class", { count: dayEntries.length }) : ""}</span>
                  </CardHeader>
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
              </Card>
            ))}
        </div>
      </main>
      <Footer withSource={false} />
    </>
  );
}
