import { useTranslation } from "react-i18next";
import { setLanguage } from "@/i18n";
import type { Lang } from "@/lib/dates";
import { cn } from "@/lib/cn";

const OPTIONS: { lang: Lang; label: string }[] = [
  { lang: "th", label: "ไทย" },
  { lang: "en", label: "EN" },
];

export function LanguageToggle() {
  const { t, i18n } = useTranslation();
  return (
    <div role="group" aria-label={t("language")} className="inline-flex rounded-[10px] border border-line bg-surface-2 p-0.5">
      {OPTIONS.map(({ lang, label }) => (
        <button
          key={lang}
          type="button"
          lang={lang}
          aria-pressed={i18n.language === lang}
          onClick={() => setLanguage(lang)}
          className={cn(
            "min-h-11 min-w-11 rounded-[7px] px-2.5 text-sm font-medium text-muted",
            "aria-pressed:bg-accent-tint aria-pressed:font-bold aria-pressed:text-ink aria-pressed:shadow-[inset_0_0_0_1px_var(--line-strong)]",
          )}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
