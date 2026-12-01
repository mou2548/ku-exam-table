import { useTranslation } from "react-i18next";
import { ExamRow } from "@/components/exams/ExamRow";
import { cn } from "@/lib/cn";
import { longDate, type Lang } from "@/lib/dates";
import type { ExamEntry } from "@/lib/exams";

interface Props {
  iso: string;
  entries: ExamEntry[];
  lang: Lang;
  today: string;
  overlapKeys: Set<string>;
  nextKey: string | undefined;
  draftDocumentIds: Set<number>;
  onEditOwn?: (id: string) => void;
  onDeleteOwn?: (id: string) => void;
}

export function DayPanel({ iso, entries, lang, today, overlapKeys, nextKey, draftDocumentIds, onEditOwn, onDeleteOwn }: Props) {
  const { t } = useTranslation();
  const past = iso < today;
  return (
    <section
      id={`day-${iso}`}
      className={cn(
        "mb-3.5 scroll-mt-[calc(var(--topbar-h)+12px)] overflow-clip rounded-[14px] border border-line shadow-card",
        past ? "bg-surface-2" : "bg-surface",
      )}
    >
      <div className="sticky top-[var(--topbar-h)] z-[5] flex items-baseline justify-between gap-3 border-b border-line bg-surface-2 px-4 py-3">
        <h2 className={cn("text-base font-bold", past && "font-semibold text-muted")}>{longDate(iso, lang)}</h2>
        <span className="text-sm text-muted">{t("exams.exam", { count: entries.length })}</span>
      </div>
      <ul className="m-0 list-none p-0">
        {entries.map((entry) => (
          <ExamRow
            key={entry.key}
            entry={entry}
            lang={lang}
            overlapping={overlapKeys.has(entry.key)}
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
