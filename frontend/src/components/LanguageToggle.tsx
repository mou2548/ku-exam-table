import { useTranslation } from "react-i18next";
import { setLanguage } from "@/i18n";
import type { Lang } from "@/lib/dates";

export function LanguageToggle() {
  const { t, i18n } = useTranslation();
  const next: Lang = i18n.language === "th" ? "en" : "th";
  return (
    <button
      type="button"
      lang={next}
      aria-label={t(`languageTo.${next}`)}
      onClick={() => setLanguage(next)}
      className="press inline-flex min-h-11 min-w-11 items-center justify-center rounded-[10px] px-2.5 font-semibold text-muted hover:bg-surface-2 hover:text-ink"
    >
      {next === "th" ? "ไทย" : "EN"}
    </button>
  );
}
