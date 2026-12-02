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
      <svg aria-hidden viewBox="0 0 32 32" className="size-7 shrink-0">
        <rect x="4" y="6" width="24" height="22" rx="6" className="fill-accent" />
        <g className="fill-ink">
          <rect x="9.5" y="2.5" width="3" height="7" rx="1.5" />
          <rect x="19.5" y="2.5" width="3" height="7" rx="1.5" />
        </g>
        <path d="M10.5 18.5l4 4 7-8" fill="none" stroke="#1a1400" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
      {t("brand")}
    </a>
  );
}
