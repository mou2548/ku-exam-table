import { useTranslation } from "react-i18next";

export function Footer({ withSource = true, wide = false }: { withSource?: boolean; wide?: boolean }) {
  const { t } = useTranslation();
  const wideLayout = withSource || wide;
  return (
    <footer
      className={
        wideLayout
          ? "mx-auto max-w-[1280px] px-4 pb-24 text-sm text-muted md:pb-8"
          : "mx-auto max-w-[380px] px-4 pb-8 text-center text-sm text-muted"
      }
    >
      {withSource && <p className="text-pretty">{t("footer.source")}</p>}
      <p className={withSource ? "mt-1 text-pretty" : "text-pretty"}>{t("footer.disclaimer")}</p>
    </footer>
  );
}
