import { Trans, useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Sheet } from "@/components/ui/sheet";
import { INSTAGRAM_URL, OFFICIAL_TIMETABLE_URL } from "@/lib/links";

const SECTIONS = ["independent", "source", "unofficial", "liability", "own", "privacy", "availability", "contact"] as const;

const LINK = "font-semibold text-ink underline underline-offset-2";

function ExternalLink({ href, children }: { href: string; children?: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={LINK}>
      {children}
    </a>
  );
}

export function TermsDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const { t } = useTranslation();
  return (
    <Sheet open={open} onOpenChange={onOpenChange} title={t("terms.title")}>
      <div className="min-h-0 flex-auto overflow-y-auto overscroll-contain px-5 pb-4 pt-2">
        <p className="mb-4 text-sm text-muted">{t("terms.updated")}</p>
        <div className="flex flex-col gap-4">
          {SECTIONS.map((section) => (
            <section key={section}>
              <h3 className="font-bold">{t(`terms.${section}.title`)}</h3>
              {section === "contact" ? (
                <p className="mt-1 text-pretty">
                  <Trans i18nKey="terms.contact.body" components={{ ig: <ExternalLink href={INSTAGRAM_URL} /> }} />
                </p>
              ) : (
                <p className="mt-1 text-pretty">{t(`terms.${section}.body`)}</p>
              )}
              {section === "unofficial" && (
                <p className="mt-1">
                  <ExternalLink href={OFFICIAL_TIMETABLE_URL}>{t("terms.unofficial.link")}</ExternalLink>
                </p>
              )}
            </section>
          ))}
        </div>
      </div>
      <div className="shrink-0 border-t border-line px-5 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <Button className="w-full" onClick={() => onOpenChange(false)}>
          {t("terms.close")}
        </Button>
      </div>
    </Sheet>
  );
}
