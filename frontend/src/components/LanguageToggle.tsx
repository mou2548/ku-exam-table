import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { useLang } from "@/hooks/useLang";
import { setLanguage } from "@/i18n";
import type { Lang } from "@/lib/dates";

export function LanguageToggle() {
  const { t } = useTranslation();
  const next: Lang = useLang() === "th" ? "en" : "th";
  return (
    <Button variant="bare" className="w-14" lang={next} aria-label={t(`languageTo.${next}`, { lng: next })} onClick={() => setLanguage(next)}>
      {next === "th" ? "ไทย" : "EN"}
    </Button>
  );
}
