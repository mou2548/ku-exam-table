import { LogOut } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Brand } from "@/components/Brand";
import { LanguageToggle } from "@/components/LanguageToggle";
import { TopNav, type Tab } from "@/components/Nav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";

interface Props {
  onLogout?: () => void;
  tab?: Tab;
  onTab?: (tab: Tab) => void;
}

export function TopBar({ onLogout, tab, onTab }: Props) {
  const { t } = useTranslation();
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface">
      <div className="mx-auto flex min-h-14 max-w-[900px] flex-wrap items-center gap-x-5 gap-y-1 px-4 py-1">
        <Brand />
        {tab && onTab && <TopNav tab={tab} onChange={onTab} />}
        <div className="ml-auto flex flex-wrap items-center gap-2.5">
          <LanguageToggle />
          <ThemeToggle />
          {onLogout && (
            <Button variant="icon" aria-label={t("logout")} onClick={onLogout}>
              <LogOut className="size-5" strokeWidth={1.75} />
              <span className="hidden md:inline">{t("logout")}</span>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
