export type Theme = "light" | "dark";

const KEY = "theme";
const BAR_COLOR: Record<Theme, string> = { light: "#ffffff", dark: "#1d1a11" };

function applyTheme(theme: Theme) {
  document.documentElement.setAttribute("data-theme", theme);
  for (const meta of document.querySelectorAll('meta[name="theme-color"]')) meta.setAttribute("content", BAR_COLOR[theme]);
}

function storedTheme(): Theme | null {
  try {
    const value = localStorage.getItem(KEY);
    return value === "light" || value === "dark" ? value : null;
  } catch {
    return null;
  }
}

export function applyStoredTheme() {
  const theme = storedTheme();
  if (theme) applyTheme(theme);
}

export function effectiveTheme(): Theme {
  const set = document.documentElement.getAttribute("data-theme");
  if (set === "light" || set === "dark") return set;
  return matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function setTheme(theme: Theme) {
  applyTheme(theme);
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // The choice still applies to this visit.
  }
}
