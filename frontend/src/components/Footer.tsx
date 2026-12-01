import { useTranslation } from "react-i18next";

export function Footer({ withSource = true }: { withSource?: boolean }) {
  const { t } = useTranslation();
  return (
    <footer className={withSource ? "mx-auto max-w-[900px] px-4 pb-8 text-sm text-muted" : "mx-auto max-w-[400px] px-4 pb-8 text-center text-sm text-muted"}>
      {withSource && <p>{t("footer.source")}</p>}
      <p className={withSource ? "mt-2" : undefined}>
        <strong className="font-semibold text-ink">{t("footer.disclaimer")}</strong>
      </p>
    </footer>
  );
}
