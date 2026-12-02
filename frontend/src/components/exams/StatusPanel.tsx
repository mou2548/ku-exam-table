import { ChevronDown, CircleAlert, CircleCheck, History, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { Disclosure, DisclosureContent, DisclosureTrigger } from "@/components/ui/disclosure";
import { NativeSelect } from "@/components/ui/native-select";
import { useLang } from "@/hooks/useLang";
import { dayHref, MISSING_HREF, VERSIONS_HREF, VERSIONS_ID } from "@/lib/anchors";
import { cn } from "@/lib/cn";
import { courseName } from "@/lib/course";
import { dayMonth, fetchedStamp } from "@/lib/dates";
import { needsCheck, type ExamEntry, type Overlaps } from "@/lib/exams";
import type { DocumentItem, MissingItem } from "@/lib/types";

interface Props {
  entries: ExamEntry[];
  overlaps: Overlaps;
  missing: MissingItem[];
  documents: DocumentItem[];
  selectedIds: Set<number>;
  onSelect: (document: DocumentItem) => void;
}

type Tone = "warn" | "clash" | "info" | "ok";

const LINE_ICON: Record<Tone, string> = {
  warn: "text-warn-ink",
  clash: "text-clash-ink",
  info: "text-muted",
  ok: "text-muted",
};

function Line({ tone, icon: Icon, children }: { tone: Tone; icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="flex gap-2.5 border-t border-line py-2.5 first:border-t-0">
      <Icon className={cn("mt-0.5 size-5 shrink-0", LINE_ICON[tone])} aria-hidden />
      <p>{children}</p>
    </div>
  );
}

const LINK = "font-semibold underline underline-offset-[3px] whitespace-nowrap";

function VersionPicker({
  label,
  versions,
  selectedIds,
  onSelect,
}: {
  label: string;
  versions: DocumentItem[];
  selectedIds: Set<number>;
  onSelect: (document: DocumentItem) => void;
}) {
  const { t } = useTranslation();
  const lang = useLang();
  const describe = (document: DocumentItem) =>
    [
      fetchedStamp(document.fetched_at, lang),
      document.is_draft ? t("status.draftWord") : t("status.publishedWord"),
      document.is_latest ? t("status.latest") : null,
    ]
      .filter(Boolean)
      .join(" · ");
  const current = versions.find((document) => selectedIds.has(document.id)) ?? versions[0];
  if (versions.length === 1) {
    return (
      <div className="flex flex-wrap items-center gap-x-2">
        <span className="font-semibold">{label}</span>
        <span className="text-muted">{describe(versions[0])}</span>
      </div>
    );
  }
  const selectId = `version-${versions[0].exam_type}-${versions[0].publisher}`;
  return (
    <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:gap-3">
      <label htmlFor={selectId} className="font-semibold sm:w-28">
        {label}
      </label>
      <NativeSelect
        id={selectId}
        wrapperClassName="sm:min-w-72"
        value={current.id}
        onChange={(event) => {
          const next = versions.find((document) => document.id === Number(event.target.value));
          if (next) onSelect(next);
        }}
      >
        {versions.map((document) => (
          <option key={document.id} value={document.id}>
            {describe(document)}
          </option>
        ))}
      </NativeSelect>
    </div>
  );
}

export function StatusPanel({ entries, overlaps, missing, documents, selectedIds, onSelect }: Props) {
  const { t } = useTranslation();
  const lang = useLang();
  const publisher = (key: string) => (key === "registrar" || key === "eng" ? t(`publisher.${key}`) : key);
  const inUse = documents.filter((document) => selectedIds.has(document.id));
  const drafts = inUse.filter((document) => document.is_draft);
  const older = inUse.filter((document) => !document.is_latest);
  const publishers = [...new Set(documents.map((document) => document.publisher))];
  const checkCount = entries.filter(needsCheck).length;
  const verifyCount = missing.filter((item) => item.needs_check).length;
  const clean = !drafts.length && !older.length && !overlaps.pairs.length && !checkCount && !missing.length;
  const [open, setOpen] = useState(false);
  const firstOverlap = overlaps.pairs[0]?.[0].date;
  const firstCheck = entries.find(needsCheck)?.date;

  return (
    <Card asChild className="mb-3.5">
      <section>
        <Disclosure open={open} onOpenChange={setOpen}>
          <div className="flex items-start gap-2 py-1.5 pl-3 pr-1.5">
            <div className="flex flex-1 flex-wrap items-center gap-1.5 whitespace-nowrap py-2" role="group" aria-label={t("status.label")}>
              {overlaps.pairs.length > 0 && (
                <Badge tone="clash" icon={CircleAlert} href={firstOverlap ? dayHref(firstOverlap) : undefined}>
                  {t("status.overlap", { count: overlaps.pairs.length })}
                </Badge>
              )}
              {checkCount > 0 && (
                <Badge tone="warn" icon={TriangleAlert} href={firstCheck ? dayHref(firstCheck) : undefined}>
                  {t("status.check", { count: checkCount })}
                </Badge>
              )}
              {missing.length > 0 && (
                <Badge tone={verifyCount ? "warn" : "neutral"} icon={verifyCount ? TriangleAlert : Info} href={MISSING_HREF}>
                  {t("status.missing", { count: missing.length })}
                </Badge>
              )}
              {drafts.length > 0 && (
                <Badge tone="warn" icon={TriangleAlert}>
                  {t("status.draft", { who: drafts.map((document) => publisher(document.publisher)).join(", ") })}
                </Badge>
              )}
              {older.length > 0 && (
                <Badge tone="neutral" icon={History}>
                  {t("status.older", { who: older.map((document) => publisher(document.publisher)).join(", ") })}
                </Badge>
              )}
              {clean && (
                <Badge tone="neutral" icon={CircleCheck}>
                  {t("status.allClear")}
                </Badge>
              )}
            </div>
            <DisclosureTrigger variant="bare" className="group shrink-0 gap-1 rounded-lg text-sm">
              {t("status.details")}
              <ChevronDown className="size-5 transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)] group-data-[state=open]:rotate-180" aria-hidden />
            </DisclosureTrigger>
          </div>
          <DisclosureContent>
            <div className="flex flex-col border-t border-line px-3.5 pb-3.5 pt-1.5">
              {drafts.map((document) => (
                <Line key={`draft-${document.id}`} tone="warn" icon={TriangleAlert}>
                  {t("status.draftLine", { who: publisher(document.publisher), date: fetchedStamp(document.fetched_at, lang) })}{" "}
                  <a href={VERSIONS_HREF} className={LINK}>
                    {t("status.versions")}
                  </a>
                </Line>
              ))}
              {older.map((document) => (
                <Line key={`older-${document.id}`} tone="warn" icon={History}>
                  {t("status.olderLine", { who: publisher(document.publisher), date: fetchedStamp(document.fetched_at, lang) })}{" "}
                  <a href={VERSIONS_HREF} className={LINK}>
                    {t("status.versions")}
                  </a>
                </Line>
              ))}
              {overlaps.pairs.map(([a, b]) => (
                <Line key={`${a.key}-${b.key}`} tone="clash" icon={CircleAlert}>
                  {t("status.overlapLine", {
                    date: dayMonth(a.date, lang),
                    a: `${courseName(a, lang, a.code)} (${a.start}–${a.end})`,
                    b: `${courseName(b, lang, b.code)} (${b.start}–${b.end})`,
                  })}{" "}
                  <a href={dayHref(a.date)} className={LINK}>
                    {t("status.show")}
                  </a>
                </Line>
              ))}
              {checkCount > 0 && (
                <Line tone="warn" icon={TriangleAlert}>
                  {t("status.checkLine", { count: checkCount })}
                </Line>
              )}
              {missing.length > 0 && (
                <Line tone={verifyCount ? "warn" : "info"} icon={verifyCount ? TriangleAlert : Info}>
                  {t("status.missingLine", { count: missing.length })}
                  {verifyCount > 0 && <> {t("status.missingVerify", { count: verifyCount })}</>}{" "}
                  <a href={MISSING_HREF} className={LINK}>
                    {t("status.seeList")}
                  </a>
                </Line>
              )}
              {clean && (
                <Line tone="ok" icon={CircleCheck}>
                  {t("status.okLine")}
                </Line>
              )}
              {documents.length > 0 && (
                <div id={VERSIONS_ID} className="scroll-mt-20 border-t border-line pt-3">
                  <p className="mb-2 font-semibold">{t("status.versionsTitle")}</p>
                  <div className="flex flex-col gap-2.5 text-sm">
                    {publishers.map((name) => (
                      <VersionPicker
                        key={name}
                        label={publisher(name)}
                        versions={documents.filter((document) => document.publisher === name)}
                        selectedIds={selectedIds}
                        onSelect={onSelect}
                      />
                    ))}
                  </div>
                  <p className="mt-2 text-sm text-muted">
                    {publishers.some((name) => documents.filter((document) => document.publisher === name).length > 1)
                      ? t("status.versionsNoteMany")
                      : t("status.versionsNoteOne")}
                  </p>
                </div>
              )}
            </div>
          </DisclosureContent>
        </Disclosure>
      </section>
    </Card>
  );
}
