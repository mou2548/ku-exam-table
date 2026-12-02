import { CircleAlert, Info, MapPin, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CourseChip } from "@/components/CourseChip";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";
import { useLang } from "@/hooks/useLang";
import { cn } from "@/lib/cn";
import { courseName, sectionLabel } from "@/lib/course";
import { dayMonth } from "@/lib/dates";
import { needsCheck, type ExamEntry } from "@/lib/exams";

interface Props {
  entry: ExamEntry;
  overlapping: boolean;
  overlapNames: string[];
  next: boolean;
  past: boolean;
  onEdit?: () => void;
  onDelete?: () => void;
}

function Actions({ edited, onEdit, onDelete }: { edited: boolean; onEdit?: () => void; onDelete?: () => void }) {
  const { t } = useTranslation();
  const small = "min-w-12 rounded-lg px-3 text-sm";
  return (
    <div className="relative flex flex-wrap gap-3 pt-0.5">
      <Button variant="ghost" className={small} onClick={onEdit}>
        {t("own.edit")}
      </Button>
      {onDelete && (
        <ConfirmButton
          variant="ghost"
          className={small}
          confirmClassName="border-clash-line bg-clash-bg text-clash-ink"
          label={edited ? t("own.revert") : t("own.delete")}
          confirmLabel={edited ? t("own.confirmRevert") : t("own.confirmDelete")}
          onConfirm={onDelete}
        />
      )}
    </div>
  );
}

export function ExamRow({ entry, overlapping, overlapNames, next, past, onEdit, onDelete }: Props) {
  const { t } = useTranslation();
  const lang = useLang();
  const official = entry.kind === "official" ? entry : null;
  const source = official ?? (entry.kind === "own" ? entry.original : undefined);
  const original = entry.kind === "own" ? entry.original : undefined;
  const check = needsCheck(entry);
  const twoRooms = entry.rooms.length > 1;
  const warning = twoRooms ? t("row.twoRoomsNote") : official?.checkAgain ? t("row.checkNote") : null;

  return (
    <li
      className={cn(
        "relative grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-line px-4 py-3.5 first:border-t-0 @xl:grid-cols-[104px_minmax(0,1fr)_auto] @xl:items-start",
        !past && overlapping && "bg-[color-mix(in_srgb,var(--clash-bg)_45%,var(--surface))]",
        !past && !overlapping && check && "bg-[color-mix(in_srgb,var(--warn-bg)_45%,var(--surface))]",
        past && "text-muted",
      )}
    >
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          aria-label={t("own.editAria", { name: courseName(entry, lang, entry.code) })}
          className="absolute inset-0 hover:bg-[color-mix(in_srgb,var(--ink)_4%,transparent)]"
        />
      )}
      <div className="flex flex-col leading-[1.15] tabular-nums @xl:order-1">
        <span className={cn("text-2xl font-bold tracking-tight", past && "font-semibold")}>{entry.start}</span>
        <span className="mt-[3px] text-sm text-muted">
          {t("exams.to")} {entry.end}
        </span>
      </div>
      <div className="flex flex-col items-end text-right @xl:order-3 @xl:max-w-[260px]">
        {entry.rooms.length ? (
          <span className={cn("inline-flex items-center gap-1.5 text-xl font-bold tracking-tight tabular-nums", past && "font-semibold")}>
            <MapPin className="size-[18px] shrink-0 text-muted" aria-hidden />
            {entry.rooms.join(" / ")}
          </span>
        ) : official?.contactInstructor ? (
          <span className="inline-flex items-center gap-1.5 font-semibold text-warn-ink">
            <Info className="size-4 shrink-0" aria-hidden />
            {t("row.contact")}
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
        {source && (
          <div className="text-sm text-muted">
            {t("exams.section", { section: source.sectionCode })} · {sectionLabel(source.sectionType, t)}
          </div>
        )}
        {!official && entry.note && <div className="text-sm text-muted">{entry.note}</div>}
        {original && (
          <div className="text-sm text-muted">
            {t("own.officialLine", {
              when: `${original.date === entry.date ? "" : `${dayMonth(original.date, lang)} `}${original.start} ${t("exams.to")} ${original.end}`,
            })}
          </div>
        )}
        <div className="flex flex-wrap gap-1.5">
          {next && <Badge tone="next">{t("exams.next")}</Badge>}
          {overlapping && (
            <Badge tone="clash" icon={CircleAlert}>
              {overlapNames.length === 1
                ? t("row.overlapWith", { name: overlapNames[0] })
                : overlapNames.length > 1
                  ? t("row.overlapMany", { count: overlapNames.length })
                  : t("row.overlap")}
            </Badge>
          )}
          {official?.deptRun && (
            <Badge tone="neutral" icon={Info}>
              {t("row.deptRun")}
            </Badge>
          )}
          {official?.onlineInRoom && (
            <Badge tone="neutral" icon={Info}>
              {t("row.online")}
            </Badge>
          )}
          {!official && <Badge tone="neutral">{original ? t("own.edited") : t("own.badge")}</Badge>}
        </div>
        {warning && (
          <p className="flex items-start gap-2 text-sm font-medium text-warn-ink">
            <TriangleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
            {warning}
          </p>
        )}
        {onEdit && <Actions edited={Boolean(original)} onEdit={onEdit} onDelete={official ? undefined : onDelete} />}
      </div>
    </li>
  );
}
