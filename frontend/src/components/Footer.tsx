import { ExternalLink, Heart } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TermsDialog } from "@/components/TermsDialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { GITHUB_URL, INSTAGRAM_URL, OFFICIAL_TIMETABLE_URL } from "@/lib/links";

const LINK = "press inline-flex min-h-11 items-center gap-1.5 px-2 text-faint no-underline hover:text-ink hover:underline";

function GitHubMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-3.5" fill="currentColor" aria-hidden>
      <path d="M12 .297c-6.63 0-12 5.373-12 12 0 5.303 3.438 9.8 8.205 11.385.6.113.82-.258.82-.577 0-.285-.01-1.04-.015-2.04-3.338.724-4.042-1.61-4.042-1.61C4.422 18.07 3.633 17.7 3.633 17.7c-1.087-.744.084-.729.084-.729 1.205.084 1.838 1.236 1.838 1.236 1.07 1.835 2.809 1.305 3.495.998.108-.776.417-1.305.76-1.605-2.665-.3-5.466-1.332-5.466-5.93 0-1.31.465-2.38 1.235-3.22-.135-.303-.54-1.523.105-3.176 0 0 1.005-.322 3.3 1.23.96-.267 1.98-.399 3-.405 1.02.006 2.04.138 3 .405 2.28-1.552 3.285-1.23 3.285-1.23.645 1.653.24 2.873.12 3.176.765.84 1.23 1.91 1.23 3.22 0 4.61-2.805 5.625-5.475 5.92.42.36.81 1.096.81 2.22 0 1.606-.015 2.896-.015 3.286 0 .315.21.69.825.57C20.565 22.092 24 17.592 24 12.297c0-6.627-5.373-12-12-12" />
    </svg>
  );
}

function InstagramMark() {
  return (
    <svg viewBox="0 0 24 24" className="size-3.5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
      <rect x="2" y="2" width="20" height="20" rx="5" />
      <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
      <path d="M17.5 6.5h.01" />
    </svg>
  );
}

export function Footer({ withSource = true, navPad = true }: { withSource?: boolean; navPad?: boolean }) {
  const { t } = useTranslation();
  const [terms, setTerms] = useState(false);
  return (
    <footer className={cn("mx-auto mt-auto w-full max-w-[520px] px-4 pt-10 text-center text-[13px] leading-relaxed text-faint", navPad ? "pb-24 md:pb-8" : "pb-8")}>
      {withSource && <p className="text-pretty">{t("footer.source")}</p>}
      <p className="text-pretty">{t("footer.disclaimer")}</p>
      <div className="flex flex-wrap items-center justify-center gap-x-2">
        <a href={OFFICIAL_TIMETABLE_URL} target="_blank" rel="noopener noreferrer" className={cn(LINK, "font-semibold text-ink underline underline-offset-2")}>
          {t("footer.official")}
          <ExternalLink className="size-3.5" aria-hidden />
        </a>
        <Button variant="link" className="text-[13px] text-faint hover:text-ink" onClick={() => setTerms(true)}>
          {t("terms.link")}
        </Button>
      </div>
      <TermsDialog open={terms} onOpenChange={setTerms} />
      <div className="mt-1 flex flex-wrap items-center justify-center gap-x-1 text-xs">
        <span className="inline-flex items-center gap-1.5">
          <Heart className="size-3" aria-hidden />
          {t("footer.made")}
        </span>
        <a href={INSTAGRAM_URL} target="_blank" rel="noopener noreferrer" className={LINK} aria-label="Instagram @_mourinyo">
          <InstagramMark />
          _mourinyo
        </a>
        <a href={GITHUB_URL} target="_blank" rel="noopener noreferrer" className={LINK} aria-label="GitHub mou2548">
          <GitHubMark />
          mou2548
        </a>
      </div>
    </footer>
  );
}
