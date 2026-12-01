import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { timeOfDay, type Lang } from "@/lib/dates";
import { remainingMs, WARNING_MS, type Session } from "@/lib/session";

export function SessionLine({ expiresAt, lang }: { expiresAt: number; lang: Lang }) {
  const { t } = useTranslation();
  return (
    <p className="mt-0.5 text-sm tabular-nums text-muted">
      {t("session.until", { time: timeOfDay(new Date(expiresAt), lang) })}
    </p>
  );
}

export function SessionNotice({ session, now }: { session: Session; now: number }) {
  const { t } = useTranslation();
  const left = remainingMs(session, now);
  if (left <= 0 || left > WARNING_MS) return null;
  return (
    <div role="alert" className="mb-3.5 flex items-start gap-3 rounded-xl border border-warn-line bg-warn-bg px-3.5 py-3 text-warn-ink">
      <TriangleAlert className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} aria-hidden />
      <p>{t("session.warning", { count: Math.max(1, Math.ceil(left / 60000)) })}</p>
    </div>
  );
}
