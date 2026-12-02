import { Info, Plus, TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { CourseChip } from "@/components/CourseChip";
import { Button } from "@/components/ui/button";
import { Card, CardHeader } from "@/components/ui/card";
import type { Lang } from "@/lib/dates";
import { courseCode, tintFor } from "@/lib/exams";
import { courseName } from "@/lib/names";
import type { MissingItem } from "@/lib/types";

interface Props {
  items: MissingItem[];
  lang: Lang;
  onAdd?: (item: MissingItem) => void;
}

export function MissingPanel({ items, lang, onAdd }: Props) {
  const { t } = useTranslation();
  if (!items.length) return null;
  return (
    <Card asChild className="mb-3.5 scroll-mt-[calc(var(--topbar-h)+12px)] overflow-clip">
      <section id="missing">
        <CardHeader className="items-baseline">
          <h2 className="text-base font-bold">{t("missing.title")}</h2>
          <span className="text-sm text-muted">{t("exams.course", { count: items.length })}</span>
        </CardHeader>
        {items.map((item) => {
          const code = courseCode(item.course_id, item.course_suffix);
          return (
            <div key={code} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-line px-4 py-3 first:border-t-0">
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                  <CourseChip code={code} tint={tintFor(item.course_id)} />
                  <span className="font-semibold">
                    {courseName({ nameEn: item.name_en, nameTh: item.name_th }, lang, code)}
                  </span>
                </div>
                {item.needs_check ? (
                  <span className="inline-flex items-center gap-2 text-sm font-semibold text-warn-ink">
                    <TriangleAlert className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
                    {t("missing.verify")}
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2 text-sm text-muted">
                    <Info className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
                    {t("missing.notFound")}
                  </span>
                )}
              </div>
              {onAdd && (
                <Button variant="ghost" onClick={() => onAdd(item)} aria-label={`${t("missing.add")}: ${code}`}>
                  <Plus className="size-5" strokeWidth={1.75} aria-hidden />
                  {t("missing.add")}
                </Button>
              )}
            </div>
          );
        })}
      </section>
    </Card>
  );
}
