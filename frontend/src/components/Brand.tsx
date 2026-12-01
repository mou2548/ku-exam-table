import { useTranslation } from "react-i18next";

export function Brand({ onHome }: { onHome: () => void }) {
  const { t } = useTranslation();
  return (
    <a
      href="/"
      onClick={(event) => {
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
        event.preventDefault();
        onHome();
      }}
      className="press -ml-2 inline-flex min-h-11 items-center gap-2.5 whitespace-nowrap rounded-lg px-2 text-lg font-bold tracking-tight text-ink no-underline hover:bg-surface-2"
    >
      <span aria-hidden className="size-3.5 rounded bg-accent" />
      {t("brand")}
    </a>
  );
}
