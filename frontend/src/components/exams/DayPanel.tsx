import { useTranslation } from "react-i18next";
import { ExamRow } from "@/components/exams/ExamRow";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import { longDate, type Lang } from "@/lib/dates";
import type { ExamEntry } from "@/lib/exams";
import { courseName } from "@/lib/names";

interface Props {
  iso: string;
  entries: ExamEntry[];
  lang: Lang;
  today: string;
  overlapKeys: Set<string>;
  partners: Map<string, ExamEntry[]>;
  nextKey: string | undefined;
  draftDocumentIds: Set<number>;
  onEditOwn?: (id: string) => void;
  onDeleteOwn?: (id: string) => void;
}

export function DayPanel({ iso, entries, lang, today, overlapKeys, partners, nextKey, draftDocumentIds, onEditOwn, onDeleteOwn }: Props) {
  const { t } = useTranslation();
  const past = iso < today;
  return (
    <section
      id={`day-${iso}`}
      className={cn(
        "@container mb-3.5 scroll-mt-[calc(var(--topbar-h)+12px)] overflow-clip rounded-[14px] border border-line shadow-card",
        past ? "bg-surface-2" : "bg-surface",
      )}
    >
      <div className="sticky top-[var(--topbar-h)] z-[5] flex items-baseline justify-between gap-3 border-b border-line bg-surface-2 px-4 py-3">
        <h2 className={cn("flex items-center gap-2.5 text-base font-bold", past && "font-semibold text-muted")}>
          {longDate(iso, lang)}
          {iso === today && <Badge tone="next">{t("calendar.today")}</Badge>}
        </h2>
        <span className="text-sm text-muted">{t("exams.exam", { count: entries.length })}</span>
      </div>
      <ul className="m-0 list-none p-0">
        {entries.map((entry) => (
          <ExamRow
            key={entry.key}
            entry={entry}
            lang={lang}
            overlapping={overlapKeys.has(entry.key)}
            overlapNames={(partners.get(entry.key) ?? []).map((other) => courseName(other, lang, other.code))}
            next={entry.key === nextKey}
            draft={entry.documentIds.some((id) => draftDocumentIds.has(id))}
            past={past}
            onEdit={entry.ownId ? () => onEditOwn?.(entry.ownId!) : undefined}
            onDelete={entry.ownId ? () => onDeleteOwn?.(entry.ownId!) : undefined}
          />
        ))}
      </ul>
    </section>
  );
}
