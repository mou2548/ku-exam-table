import i18n from "i18next";
import { initReactI18next } from "react-i18next";
import en from "./locales/en.json";
import th from "./locales/th.json";
import type { Lang } from "./lib/dates";

const KEY = "lang";

function initialLanguage(): Lang {
  try {
    const stored = localStorage.getItem(KEY);
    if (stored === "en" || stored === "th") return stored;
  } catch {
    // Fall through to the browser language.
  }
  return navigator.language.toLowerCase().startsWith("th") ? "th" : "en";
}

void i18n.use(initReactI18next).init({
  resources: { en: { translation: en }, th: { translation: th } },
  lng: initialLanguage(),
  fallbackLng: "en",
  interpolation: { escapeValue: false },
});

function syncDocument(lang: Lang) {
  document.documentElement.lang = lang;
  document.title = i18n.getFixedT(lang)("brand");
}

export function setLanguage(lang: Lang) {
  void i18n.changeLanguage(lang);
  syncDocument(lang);
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    // The choice still applies to this visit.
  }
}

syncDocument(i18n.language === "th" ? "th" : "en");

export default i18n;
