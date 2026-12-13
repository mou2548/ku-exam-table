import { useTranslation } from "react-i18next";
import { ClassRow } from "@/components/classes/ClassRow";
import { Footer } from "@/components/Footer";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { EmptyNote } from "@/components/ui/empty-note";
import { PageHeader } from "@/components/ui/page-header";
import { isDemo } from "@/lib/demo";
import { useLang } from "@/hooks/useLang";
import { useMediaQuery } from "@/hooks/useMediaQuery";
import { groupByDay, parseClasses, referenceDay, weekdayIndex } from "@/lib/classes";
import { formatDate } from "@/lib/dates";
import type { ExamsResponse } from "@/lib/types";
import { useMemo } from "react";

type Day = ReturnType<typeof groupByDay>[number];

function balance(days: Day[]) {
  const columns: Day[][] = [[], []];
  const heights = [0, 0];
  for (const day of days) {
    const shorter = heights[0] <= heights[1] ? 0 : 1;
    columns[shorter].push(day);
    heights[shorter] += day.entries.length + 2;
  }
  return columns;
}

export function ClassesPage({ data, today }: { data: ExamsResponse; today: string }) {
  const { t } = useTranslation();
  const lang = useLang();
  const entries = useMemo(() => parseClasses(data.classes), [data.classes]);
  const days = useMemo(() => groupByDay(entries), [entries]);
  const todayDay = weekdayIndex(today);
  const wide = useMediaQuery("(min-width: 1024px)");
  const columns = wide ? balance(days) : [days];
  const [year, semester] = data.term.split("/");

  const renderDay = ({ day, entries: dayEntries }: Day) => (
    <Card key={day ?? "other"} asChild className="@container mb-3.5 scroll-mt-[calc(var(--topbar-h)+12px)] overflow-clip">
      <section>
        <CardHeader className="sticky top-[var(--topbar-h)] z-[5]">
          <h2 className="flex items-center gap-2.5 text-base font-bold">
            {day === null ? t("classes.otherDay") : formatDate(referenceDay(day), lang, { weekday: "long" })}
            {day === todayDay && <Badge tone="next">{t("calendar.today")}</Badge>}
          </h2>
          <span className="text-sm text-muted">{dayEntries.length ? t("classes.class", { count: dayEntries.length }) : ""}</span>
        </CardHeader>
        {dayEntries.length > 0 ? (
          <ul className="m-0 list-none p-0">
            {dayEntries.map((entry) => (
              <ClassRow key={entry.key} entry={entry} />
            ))}
          </ul>
        ) : (
          <p className="px-4 py-3.5 text-sm text-muted">{t("classes.none")}</p>
        )}
      </section>
    </Card>
  );

  return (
    <>
      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 pt-5">
        <PageHeader
          title={t("classes.title")}
          tag={isDemo() ? t("demo.tag") : undefined}
          subtitle={t("classes.sub", { year, n: semester, semester: t(`exams.semester.${semester}`, { defaultValue: data.term }) })}
        />
        {entries.length === 0 && <EmptyNote>{t("classes.empty")}</EmptyNote>}
        {entries.length > 0 && (
          <div className="lg:grid lg:grid-cols-2 lg:items-start lg:gap-x-6">
            {columns.map((column, index) => (
              <div key={index}>{column.map(renderDay)}</div>
            ))}
          </div>
        )}
      </main>
      <Footer withSource={false} />
    </>
  );
}
