import { Download } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useLang } from "@/hooks/useLang";
import type { ExamEntry } from "@/lib/exams";
import { buildIcsRequest, fetchIcs, saveFile } from "@/lib/icsFile";
import type { ExamType } from "@/lib/types";

interface Props {
  entries: ExamEntry[];
  term: string;
  type: ExamType;
  draftIds: Set<number>;
  id: string;
  className?: string;
}

export function DownloadButton({ entries, term, type, draftIds, id, className }: Props) {
  const { t } = useTranslation();
  const lang = useLang();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const empty = entries.length === 0;
  const fromDraft = entries.some((entry) => entry.kind === "official" && entry.documentIds.some((id) => draftIds.has(id)));
  const mine = entries.filter((entry) => entry.kind === "own").length;

  async function download() {
    setBusy(true);
    setFailed(false);
    try {
      const blob = await fetchIcs(buildIcsRequest(entries, { term, type, lang, draftIds, t }));
      saveFile(blob, `exam-schedule-${type}-${term.replace("/", "-")}.ics`);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className={className}>
      <Button
        disabled={empty || busy}
        aria-describedby={`${id}-note`}
        className="w-full"
        onClick={download}
      >
        <Download className="size-5" aria-hidden />
        {busy ? t("ics.preparing") : t("exams.download")}
      </Button>
      <p id={`${id}-note`} className="mt-1 text-sm text-muted md:text-right" role={failed ? "alert" : undefined}>
        {failed ? t("ics.failed") : empty ? t("ics.nothing") : t("ics.note", { count: entries.length })}
        {!failed && !empty && fromDraft && <span className="block">{t("ics.noteDraft")}</span>}
        {!failed && !empty && mine > 0 && <span className="block">{t("ics.noteOwn", { count: mine })}</span>}
      </p>
    </div>
  );
}
