import { ArrowRight, ExternalLink } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { DEMO_PATH } from "@/lib/demo";
import { OFFICIAL_TIMETABLE_URL } from "@/lib/links";

export function ClosedPage() {
  const { t } = useTranslation();
  return (
    <>
      <main className="mx-auto flex w-full max-w-[720px] flex-1 flex-col px-4 pb-6 pt-8 md:pt-16">
        <h1 className="text-balance text-[1.75rem] font-bold leading-tight tracking-tight md:text-[2.5rem]">{t("closed.title")}</h1>
        <p className="mt-3 text-pretty text-lg leading-relaxed text-muted">{t("closed.body")}</p>
        <div className="mt-6 flex flex-col items-start gap-3 sm:flex-row sm:items-center">
          <Button asChild className="w-full sm:w-auto">
            <a href={OFFICIAL_TIMETABLE_URL} target="_blank" rel="noreferrer" className="no-underline">
              {t("closed.official")}
              <ExternalLink className="size-4" aria-hidden />
            </a>
          </Button>
          <Button asChild variant="ghost" className="w-full sm:w-auto">
            <a href={DEMO_PATH} className="no-underline">
              {t("closed.sample")}
              <ArrowRight className="size-4" aria-hidden />
            </a>
          </Button>
        </div>
        <a href={DEMO_PATH} className="mt-10 block w-full overflow-hidden rounded-xl border border-line shadow-card" tabIndex={-1} aria-hidden>
          {(["light", "dark"] as const).map((theme) => (
            <img
              key={theme}
              src={`/preview-${theme}.webp`}
              alt=""
              width={1280}
              height={800}
              loading="lazy"
              decoding="async"
              className={`shot-${theme} block h-auto w-full`}
            />
          ))}
        </a>
      </main>
      <Footer withSource={false} navPad={false} />
    </>
  );
}
