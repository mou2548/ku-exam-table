import { TriangleAlert } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { timeOfDay, type Lang } from "@/lib/dates";

export function SessionLine({ expiresAt, lang }: { expiresAt: number; lang: Lang }) {
  const { t } = useTranslation();
  return (
    <p className="mt-0.5 text-sm tabular-nums text-muted">
      {t("session.until", { time: timeOfDay(new Date(expiresAt), lang) })}
    </p>
  );
}

export function SessionWarning({ minutes, onLoginAgain }: { minutes: number; onLoginAgain: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="mb-3.5 flex items-start gap-3 rounded-xl border border-warn-line bg-warn-bg px-3.5 py-3 text-warn-ink">
      <TriangleAlert className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} aria-hidden />
      <div className="flex-1">
        <p>{t("session.warning", { minutes })}</p>
        <Button variant="ghost" className="mt-2 min-h-10 px-3.5" onClick={onLoginAgain}>
          {t("session.loginAgain")}
        </Button>
      </div>
    </div>
  );
}
