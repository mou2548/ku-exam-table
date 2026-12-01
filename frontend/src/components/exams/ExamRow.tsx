import { CircleAlert, Info, MapPin, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { CourseChip } from "@/components/CourseChip";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/cn";
import type { Lang } from "@/lib/dates";
import { needsCheck, type ExamEntry } from "@/lib/exams";
import { courseName } from "@/lib/names";

interface Props {
  entry: ExamEntry;
  lang: Lang;
  overlapping: boolean;
  overlapNames: string[];
  next: boolean;
  draft: boolean;
  past: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}

const ICON = { className: "size-[15px]", strokeWidth: 1.75 } as const;

function OwnActions({ onEdit, onDelete }: { onEdit?: () => void; onDelete?: () => void }) {
  const { t } = useTranslation();
  const [confirming, setConfirming] = useState(false);
  const small = "press min-h-11 min-w-12 rounded-lg border border-line-strong bg-surface px-3 text-sm font-semibold text-ink hover:bg-surface-2";
  return (
    <div className="flex flex-wrap gap-3 pt-0.5">
      <button type="button" className={small} onClick={onEdit}>
        {t("own.edit")}
      </button>
      <button
        type="button"
        className={cn(small, confirming && "border-clash-line bg-clash-bg text-clash-ink")}
        onClick={() => (confirming ? onDelete?.() : setConfirming(true))}
        onBlur={() => setConfirming(false)}
      >
        {confirming ? t("own.confirmDelete") : t("own.delete")}
      </button>
    </div>
  );
}

export function ExamRow({ entry, lang, overlapping, overlapNames, next, draft, past, onEdit, onDelete }: Props) {
  const { t } = useTranslation();
  const check = needsCheck(entry);
  const twoRooms = entry.rooms.length > 1;
  const note = twoRooms ? t("row.twoRoomsNote") : entry.checkAgain ? t("row.checkNote") : null;
  const sectionType = entry.sectionType.toLowerCase().startsWith("lab") ? t("exams.laboratory") : t("exams.lecture");

  return (
    <li
      className={cn(
        "grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-line px-4 py-3.5 first:border-t-0 @xl:grid-cols-[104px_minmax(0,1fr)_auto] @xl:items-start",
        !past && overlapping && "bg-[color-mix(in_srgb,var(--clash-bg)_45%,var(--surface))]",
        !past && !overlapping && check && "bg-[color-mix(in_srgb,var(--warn-bg)_45%,var(--surface))]",
        past && "text-muted",
      )}
    >
      <div className="flex flex-col leading-[1.15] tabular-nums @xl:order-1">
        <span className={cn("text-2xl font-bold tracking-tight", past && "font-semibold")}>{entry.start}</span>
        <span className="mt-[3px] text-sm text-muted">
          {t("exams.to")} {entry.end}
        </span>
      </div>
      <div className="flex flex-col items-end text-right @xl:order-3 @xl:max-w-[260px]">
        {entry.rooms.length ? (
          <span className={cn("inline-flex items-center gap-1.5 text-xl font-bold tracking-tight tabular-nums", past && "font-semibold")}>
            <MapPin className="size-[18px] shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
            {entry.rooms.join(" / ")}
          </span>
        ) : (
          <span className="font-medium text-muted">{t("row.noRoom")}</span>
        )}
      </div>
      <div className="col-span-2 flex flex-col gap-1.5 @xl:order-2 @xl:col-span-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          {entry.code && <CourseChip code={entry.code} tint={entry.tint} />}
          <span className="font-semibold">{courseName(entry, lang, entry.code)}</span>
        </div>
        {entry.own ? (
          entry.note && <div className="text-sm text-muted">{entry.note}</div>
        ) : (
          <div className="text-sm text-muted">
            {t("exams.section", { section: entry.sectionCode })} · {sectionType}
          </div>
        )}
        <div className="flex flex-wrap gap-1.5">
          {next && <Badge tone="next">{t("exams.next")}</Badge>}
          {overlapping && (
            <Badge tone="clash">
              <CircleAlert {...ICON} aria-hidden />
              {overlapNames.length === 1
                ? t("row.overlapWith", { name: overlapNames[0] })
                : overlapNames.length > 1
                  ? t("row.overlapMany", { count: overlapNames.length })
                  : t("row.overlap")}
            </Badge>
          )}
          {entry.checkAgain && !twoRooms && (
            <Badge tone="warn" className={cn(check && "bg-surface")}>
              <TriangleAlert {...ICON} aria-hidden />
              {t("row.check")}
            </Badge>
          )}
          {twoRooms && (
            <Badge tone="warn" className="bg-surface">
              <TriangleAlert {...ICON} aria-hidden />
              {t("row.twoRooms")}
            </Badge>
          )}
          {entry.contactInstructor && (
            <Badge tone="warn" className="bg-surface">
              <Info {...ICON} aria-hidden />
              {t("row.contact")}
            </Badge>
          )}
          {entry.deptRun && (
            <Badge tone="neutral">
              <Info {...ICON} aria-hidden />
              {t("row.deptRun")}
            </Badge>
          )}
          {entry.onlineInRoom && (
            <Badge tone="neutral">
              <Info {...ICON} aria-hidden />
              {t("row.online")}
            </Badge>
          )}
          {draft && <Badge tone="neutral">{t("row.pdfDraft")}</Badge>}
          {entry.own && <Badge tone="neutral">{t("own.badge")}</Badge>}
        </div>
        {note && <p className="text-sm font-medium text-warn-ink">{note}</p>}
        {entry.own && <OwnActions onEdit={onEdit} onDelete={onDelete} />}
      </div>
    </li>
  );
}
