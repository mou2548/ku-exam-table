import { useTranslation } from "react-i18next";

export function Brand() {
  const { t } = useTranslation();
  return (
    <span className="inline-flex items-center gap-2.5 whitespace-nowrap text-lg font-bold tracking-tight">
      <span aria-hidden className="size-3.5 rounded bg-accent" />
      {t("brand")}
    </span>
  );
}
