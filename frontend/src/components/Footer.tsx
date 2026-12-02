import { Heart } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";

const LINK =
  "inline-flex min-h-11 items-center rounded-md px-2 underline underline-offset-[3px] hover:text-ink";

export function Footer({ withSource = true, navPad = true }: { withSource?: boolean; navPad?: boolean }) {
  const { t } = useTranslation();
  return (
    <footer className={cn("mx-auto mt-auto w-full max-w-[520px] px-4 pt-10 text-center text-[13px] leading-relaxed text-faint", navPad ? "pb-24 md:pb-8" : "pb-8")}>
      {withSource && <p className="text-pretty">{t("footer.source")}</p>}
      <p className="text-pretty">{t("footer.disclaimer")}</p>
      <p className="mt-3 inline-flex items-center justify-center gap-1.5">
        <Heart className="size-3.5" strokeWidth={1.75} aria-hidden />
        {t("footer.made")}
      </p>
      <p className="flex flex-wrap items-center justify-center">
        <span>{t("footer.contact")}:</span>
        <a href="https://instagram.com/_mourinyo" target="_blank" rel="noopener noreferrer" className={LINK}>
          Instagram @_mourinyo
        </a>
        <span aria-hidden>·</span>
        <a href="https://github.com/mou2548" target="_blank" rel="noopener noreferrer" className={LINK}>
          GitHub mou2548
        </a>
      </p>
    </footer>
  );
}
