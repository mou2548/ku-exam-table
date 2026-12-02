import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { setLanguage } from "@/i18n";
import type { Lang } from "@/lib/dates";

export function LanguageToggle() {
  const { t, i18n } = useTranslation();
  const next: Lang = i18n.language === "th" ? "en" : "th";
  return (
    <Button variant="bare" lang={next} aria-label={t(`languageTo.${next}`)} onClick={() => setLanguage(next)}>
      {next === "th" ? "ไทย" : "EN"}
    </Button>
  );
}
