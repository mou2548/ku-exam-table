import { LogIn, LogOut } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Brand } from "@/components/Brand";
import { LanguageToggle } from "@/components/LanguageToggle";
import { TopNav, type Tab } from "@/components/Nav";
import { ThemeToggle } from "@/components/ThemeToggle";
import { Button } from "@/components/ui/button";

interface Props {
  onHome: () => void;
  onLogout?: () => void;
  loginHref?: string;
  tab?: Tab;
  onTab?: (tab: Tab) => void;
}

export function TopBar({ onHome, onLogout, loginHref, tab, onTab }: Props) {
  const { t } = useTranslation();
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-surface">
      <div className="mx-auto flex min-h-14 max-w-[1280px] flex-wrap items-center gap-x-4 gap-y-1 px-4 py-1">
        <Brand onHome={onHome} />
        {tab && onTab && <TopNav tab={tab} onChange={onTab} />}
        <div className="ml-auto flex flex-wrap items-center gap-1">
          <ThemeToggle />
          <LanguageToggle />
          {loginHref && (
            <Button asChild variant="bare" className="md:min-w-36">
              <a href={loginHref} aria-label={t("login.submit")} className="no-underline">
                <LogIn className="size-5" aria-hidden />
                <span className="hidden md:inline">{t("login.submit")}</span>
              </a>
            </Button>
          )}
          {onLogout && (
            <Button variant="bare" className="md:min-w-36" aria-label={t("logout")} onClick={onLogout}>
              <LogOut className="size-5" />
              <span className="hidden md:inline">{t("logout")}</span>
            </Button>
          )}
        </div>
      </div>
    </header>
  );
}
