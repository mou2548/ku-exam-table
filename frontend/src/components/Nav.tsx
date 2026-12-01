import { ClipboardCheck, CalendarDays } from "lucide-react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";

export type Tab = "exams" | "classes";

const TABS: { tab: Tab; icon: typeof ClipboardCheck }[] = [
  { tab: "exams", icon: ClipboardCheck },
  { tab: "classes", icon: CalendarDays },
];

interface Props {
  tab: Tab;
  onChange: (tab: Tab) => void;
}

export function TopNav({ tab, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <nav aria-label={t("nav.label")} className="hidden gap-1 md:flex">
      {TABS.map(({ tab: value, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-current={tab === value ? "page" : undefined}
          onClick={() => onChange(value)}
          className={cn(
            "press flex min-h-11 items-center gap-2 rounded-lg px-3.5 font-medium text-muted hover:bg-surface-2 hover:text-ink",
            "aria-[current=page]:bg-accent-tint aria-[current=page]:text-accent-text",
          )}
        >
          <Icon className="size-5" strokeWidth={1.75} aria-hidden />
          {t(`nav.${value}`)}
        </button>
      ))}
    </nav>
  );
}

export function BottomNav({ tab, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <nav
      aria-label={t("nav.label")}
      className="fixed inset-x-0 bottom-0 z-30 grid h-[60px] grid-cols-2 border-t border-line bg-surface pb-[env(safe-area-inset-bottom)] md:hidden"
    >
      {TABS.map(({ tab: value, icon: Icon }) => (
        <button
          key={value}
          type="button"
          aria-current={tab === value ? "page" : undefined}
          onClick={() => onChange(value)}
          className="press flex flex-col items-center justify-center gap-0.5 text-[13px] font-medium text-muted aria-[current=page]:font-bold aria-[current=page]:text-accent-text"
        >
          <Icon className="size-5" strokeWidth={1.75} aria-hidden />
          {t(`nav.${value}`)}
        </button>
      ))}
    </nav>
  );
}
