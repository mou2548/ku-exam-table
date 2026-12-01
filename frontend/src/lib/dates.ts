export type Lang = "en" | "th";

const locales: Record<Lang, string> = { en: "en-GB", th: "th-TH" };

export function parseISO(iso: string) {
  return new Date(`${iso}T00:00:00Z`);
}

export function addDays(iso: string, days: number) {
  return new Date(parseISO(iso).getTime() + days * 86_400_000).toISOString().slice(0, 10);
}

export function todayISO(now = new Date()) {
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
}

export function formatDate(iso: string, lang: Lang, options: Intl.DateTimeFormatOptions) {
  return new Intl.DateTimeFormat(locales[lang], { timeZone: "UTC", ...options }).format(
    parseISO(iso),
  );
}

export const longDate = (iso: string, lang: Lang) =>
  formatDate(iso, lang, { weekday: "long", day: "numeric", month: "long", year: "numeric" });

export const shortDate = (iso: string, lang: Lang) =>
  formatDate(iso, lang, { day: "numeric", month: "short", year: "numeric" });

export const dayMonth = (iso: string, lang: Lang) =>
  formatDate(iso, lang, { day: "numeric", month: "short" });

export const weekdayDayMonth = (iso: string, lang: Lang) =>
  formatDate(iso, lang, { weekday: "short", day: "numeric", month: "short" });

export const weekdayShort = (iso: string, lang: Lang) =>
  formatDate(iso, lang, { weekday: "short" });

export const monthName = (iso: string, lang: Lang) =>
  formatDate(iso, lang, { month: "long", year: "numeric" });

export function clockTime(value: string) {
  return value.slice(0, 5);
}

export function minutes(value: string) {
  const [hours, mins] = value.split(":").map(Number);
  return hours * 60 + mins;
}

export function timeOfDay(now: Date, lang: Lang) {
  return new Intl.DateTimeFormat(locales[lang], { hour: "2-digit", minute: "2-digit", hour12: false }).format(now);
}
