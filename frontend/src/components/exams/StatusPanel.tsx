import { ChevronDown, ChevronsUpDown, CircleAlert, CircleCheck, History, Info, TriangleAlert, type LucideIcon } from "lucide-react";
import { useId, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Collapse } from "@/components/ui/collapse";
import { cn } from "@/lib/cn";
import { dayMonth, fetchedStamp, type Lang } from "@/lib/dates";
import { needsCheck, type ExamEntry, type Overlaps } from "@/lib/exams";
import { courseName } from "@/lib/names";
import type { DocumentItem, MissingItem } from "@/lib/types";

interface Props {
  entries: ExamEntry[];
  overlaps: Overlaps;
  missing: MissingItem[];
  documents: DocumentItem[];
  selectedIds: Set<number>;
  onSelect: (document: DocumentItem) => void;
  lang: Lang;
}

type Tone = "warn" | "clash" | "info" | "ok";

const CHIP: Record<Tone, string> = {
  warn: "border-warn-line bg-warn-bg text-warn-ink",
  clash: "border-clash-line bg-clash-bg text-clash-ink",
  info: "border-line-strong bg-surface-2 text-muted",
  ok: "border-line-strong bg-surface-2 text-muted",
};

const LINE_ICON: Record<Tone, string> = {
  warn: "text-warn-ink",
  clash: "text-clash-ink",
  info: "text-muted",
  ok: "text-muted",
};

function Chip({ tone, icon: Icon, href, children }: { tone: Tone; icon: LucideIcon; href?: string; children: ReactNode }) {
  const className = cn(
    "inline-flex items-center gap-1.5 whitespace-nowrap rounded-full border py-[3px] pl-2 pr-2.5 text-[13px] font-semibold leading-[1.45]",
    CHIP[tone],
    href && "press relative no-underline hover:brightness-95 after:absolute after:inset-x-0 after:-inset-y-2.5 after:content-['']",
  );
  const content = (
    <>
      <Icon className="size-[15px]" strokeWidth={1.75} aria-hidden />
      {children}
    </>
  );
  return href ? (
    <a href={href} className={className}>
      {content}
    </a>
  ) : (
    <span className={className}>{content}</span>
  );
}

function Line({ tone, icon: Icon, children }: { tone: Tone; icon: LucideIcon; children: ReactNode }) {
  return (
    <div className="flex gap-2.5 border-t border-line py-2.5 first:border-t-0">
      <Icon className={cn("mt-0.5 size-5 shrink-0", LINE_ICON[tone])} strokeWidth={1.75} aria-hidden />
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
  lang,
}: {
  label: string;
  versions: DocumentItem[];
  selectedIds: Set<number>;
  onSelect: (document: DocumentItem) => void;
  lang: Lang;
}) {
  const { t } = useTranslation();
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
      <div className="relative sm:min-w-72">
        <select
          id={selectId}
          value={current.id}
          onChange={(event) => {
            const next = versions.find((document) => document.id === Number(event.target.value));
            if (next) onSelect(next);
          }}
          className="min-h-11 w-full cursor-pointer appearance-none rounded-[10px] border border-field-line bg-surface py-2 pl-3 pr-11 font-medium text-ink hover:bg-surface-2"
        >
          {versions.map((document) => (
            <option key={document.id} value={document.id}>
              {describe(document)}
            </option>
          ))}
        </select>
        <ChevronsUpDown className="pointer-events-none absolute right-3.5 top-1/2 size-4 -translate-y-1/2 text-muted" strokeWidth={1.75} aria-hidden />
      </div>
    </div>
  );
}

export function StatusPanel({ entries, overlaps, missing, documents, selectedIds, onSelect, lang }: Props) {
  const { t } = useTranslation();
  const publisher = (key: string) => (key === "registrar" || key === "eng" ? t(`publisher.${key}`) : key);
  const inUse = documents.filter((document) => selectedIds.has(document.id));
  const drafts = inUse.filter((document) => document.is_draft);
  const older = inUse.filter((document) => !document.is_latest);
  const publishers = [...new Set(documents.map((document) => document.publisher))];
  const checkCount = entries.filter(needsCheck).length;
  const verifyCount = missing.filter((item) => item.needs_check).length;
  const clean = !drafts.length && !older.length && !overlaps.pairs.length && !checkCount && !missing.length;
  const [open, setOpen] = useState(false);
  const detailsId = useId();
  const firstOverlap = overlaps.pairs[0]?.[0].date;
  const firstCheck = entries.find(needsCheck)?.date;

  return (
    <section className="mb-3.5 rounded-xl border border-line bg-surface shadow-card">
      <div className="flex items-start gap-2 py-1.5 pl-3 pr-1.5">
        <div className="flex flex-1 flex-wrap items-center gap-1.5 py-2" role="group" aria-label={t("status.label")}>
          {overlaps.pairs.length > 0 && (
            <Chip tone="clash" icon={CircleAlert} href={firstOverlap ? `#day-${firstOverlap}` : undefined}>
              {t("status.overlap", { count: overlaps.pairs.length })}
            </Chip>
          )}
          {checkCount > 0 && (
            <Chip tone="warn" icon={TriangleAlert} href={firstCheck ? `#day-${firstCheck}` : undefined}>
              {t("status.check", { count: checkCount })}
            </Chip>
          )}
          {missing.length > 0 && (
            <Chip tone={verifyCount ? "warn" : "info"} icon={verifyCount ? TriangleAlert : Info} href="#missing">
              {t("status.missing", { count: missing.length })}
            </Chip>
          )}
          {drafts.length > 0 && (
            <Chip tone="warn" icon={TriangleAlert}>
              {t("status.draft", { who: drafts.map((document) => publisher(document.publisher)).join(", ") })}
            </Chip>
          )}
          {older.length > 0 && (
            <Chip tone="info" icon={History}>
              {t("status.older", { who: older.map((document) => publisher(document.publisher)).join(", ") })}
            </Chip>
          )}
          {clean && (
            <Chip tone="ok" icon={CircleCheck}>
              {t("status.allClear")}
            </Chip>
          )}
        </div>
        <button
          type="button"
          aria-expanded={open}
          aria-controls={detailsId}
          onClick={() => setOpen((now) => !now)}
          className="press flex min-h-11 shrink-0 items-center gap-1 rounded-lg px-2.5 text-sm font-semibold text-muted hover:bg-surface-2 hover:text-ink"
        >
          {t("status.details")}
          <ChevronDown className={cn("size-5 transition-transform duration-500 ease-[cubic-bezier(0.32,0.72,0,1)]", open && "rotate-180")} strokeWidth={1.75} aria-hidden />
        </button>
      </div>
      <Collapse open={open} id={detailsId}>
      <div className="flex flex-col border-t border-line px-3.5 pb-3.5 pt-1.5">
        {drafts.map((document) => (
          <Line key={`draft-${document.id}`} tone="warn" icon={TriangleAlert}>
            {t("status.draftLine", { who: publisher(document.publisher), date: fetchedStamp(document.fetched_at, lang) })}{" "}
            <a href="#versions" className={LINK}>
              {t("status.versions")}
            </a>
          </Line>
        ))}
        {older.map((document) => (
          <Line key={`older-${document.id}`} tone="warn" icon={History}>
            {t("status.olderLine", { who: publisher(document.publisher), date: fetchedStamp(document.fetched_at, lang) })}{" "}
            <a href="#versions" className={LINK}>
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
            <a href={`#day-${a.date}`} className={LINK}>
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
            <a href="#missing" className={LINK}>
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
          <div id="versions" className="scroll-mt-20 border-t border-line pt-3">
            <p className="mb-2 font-semibold">{t("status.versionsTitle")}</p>
            <div className="flex flex-col gap-2.5 text-sm">
              {publishers.map((name) => (
                <VersionPicker
                  key={name}
                  label={publisher(name)}
                  versions={documents.filter((document) => document.publisher === name)}
                  selectedIds={selectedIds}
                  onSelect={onSelect}
                  lang={lang}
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
      </Collapse>
    </section>
  );
}
