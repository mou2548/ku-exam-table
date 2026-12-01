import { Moon, Sun } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { effectiveTheme, setTheme, type Theme } from "@/lib/theme";

export function ThemeToggle() {
  const { t } = useTranslation();
  const [theme, setCurrent] = useState<Theme>(effectiveTheme);
  const next: Theme = theme === "dark" ? "light" : "dark";
  return (
    <Button
      variant="icon"
      aria-label={theme === "dark" ? t("theme.toLight") : t("theme.toDark")}
      onClick={() => {
        setTheme(next);
        setCurrent(next);
      }}
    >
      {theme === "dark" ? <Sun className="size-5" strokeWidth={1.75} /> : <Moon className="size-5" strokeWidth={1.75} />}
    </Button>
  );
}
