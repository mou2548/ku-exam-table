import { useTranslation } from "react-i18next";
import { ExamRow } from "@/components/exams/ExamRow";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader } from "@/components/ui/card";
import { useLang } from "@/hooks/useLang";
import { dayId } from "@/lib/anchors";
import { cn } from "@/lib/cn";
import { courseName } from "@/lib/course";
import { longDate } from "@/lib/dates";
import { canEdit, type ExamEntry } from "@/lib/exams";

interface Props {
  iso: string;
  entries: ExamEntry[];
  today: string;
  overlapKeys: Set<string>;
  partners: Map<string, ExamEntry[]>;
  nextKey: string | undefined;
  onEdit?: (entry: ExamEntry) => void;
  onDeleteOwn?: (id: string) => void;
}


export function DayPanel({ iso, entries, today, overlapKeys, partners, nextKey, onEdit, onDeleteOwn }: Props) {
  const { t } = useTranslation();
  const lang = useLang();
  const past = iso < today;
  return (
    <Card
      asChild
      className={cn("@container mb-3.5 scroll-mt-[calc(var(--topbar-h)+12px)] overflow-clip", past && "bg-surface-2")}
    >
      <section id={dayId(iso)}>
        <CardHeader className="sticky top-[var(--topbar-h)] z-[5] items-baseline">
          <h2 className={cn("flex items-center gap-2.5 text-base font-bold", past && "font-semibold text-muted")}>
            {longDate(iso, lang)}
            {iso === today && <Badge tone="next">{t("calendar.today")}</Badge>}
          </h2>
          <span className="text-sm text-muted">{t("exams.exam", { count: entries.length })}</span>
        </CardHeader>
        <ul className="m-0 list-none p-0">
          {entries.map((entry) => (
            <ExamRow
              key={entry.key}
              entry={entry}
              overlapping={overlapKeys.has(entry.key)}
              overlapNames={(partners.get(entry.key) ?? []).map((other) => courseName(other, lang, other.code))}
              next={entry.key === nextKey}
              past={past}
              onEdit={onEdit && canEdit(entry) ? () => onEdit(entry) : undefined}
              onDelete={entry.kind === "own" ? () => onDeleteOwn?.(entry.ownId) : undefined}
            />
          ))}
        </ul>
      </section>
    </Card>
  );
}
