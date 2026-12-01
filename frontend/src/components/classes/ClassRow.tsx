import { MapPin } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CourseChip } from "@/components/CourseChip";
import type { ClassEntry } from "@/lib/classes";
import type { Lang } from "@/lib/dates";
import { courseName } from "@/lib/names";

export function ClassRow({ entry, lang }: { entry: ClassEntry; lang: Lang }) {
  const { t } = useTranslation();
  const sectionType = entry.sectionType.toLowerCase().startsWith("lab") ? t("exams.laboratory") : t("exams.lecture");
  return (
    <li className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t border-line px-4 py-3.5 first:border-t-0 @xl:grid-cols-[104px_minmax(0,1fr)_auto] @xl:items-start">
      <div className="flex flex-col leading-[1.15] tabular-nums @xl:order-1">
        <span className="text-2xl font-bold tracking-tight">{entry.start}</span>
        <span className="mt-[3px] text-sm text-muted">
          {t("exams.to")} {entry.end}
        </span>
      </div>
      <div className="flex flex-col items-end text-right @xl:order-3 @xl:max-w-[260px]">
        {entry.room ? (
          <span className="inline-flex items-center gap-1.5 text-xl font-bold tracking-tight">
            <MapPin className="size-[18px] shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
            {entry.room}
          </span>
        ) : (
          <span className={entry.contactInstructor ? "text-xl font-bold tracking-tight" : "font-medium text-muted"}>
            {entry.contactInstructor ? t("classes.contact") : t("classes.noRoom")}
          </span>
        )}
      </div>
      <div className="col-span-2 flex flex-col gap-1.5 @xl:order-2 @xl:col-span-1">
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <CourseChip code={entry.code} tint={entry.tint} />
          <span className="font-semibold">{courseName(entry, lang, entry.code)}</span>
        </div>
        <div className="text-sm text-muted">
          {t("exams.section", { section: entry.sectionCode })} · {sectionType}
          {entry.teacher ? ` · ${entry.teacher}` : ""}
        </div>
      </div>
    </li>
  );
}
