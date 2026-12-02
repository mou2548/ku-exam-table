import { setLanguage } from "@/i18n";
import { DEMO_KEY } from "./ownApi";

function param(name: string) {
  return import.meta.env.DEV ? new URLSearchParams(location.search).get(name) : null;
}

export function devToday() {
  const value = param("today");
  return value && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null;
}

export function devTab() {
  return param("tab") === "classes" ? "classes" : null;
}

export function devForm() {
  return param("form") === "new";
}

export function demoAutoLogin() {
  return Boolean(import.meta.env.VITE_DEMO) && location.search.includes("autologin");
}

export function applyDevFlags() {
  const theme = param("theme");
  if (theme === "light" || theme === "dark") document.documentElement.setAttribute("data-theme", theme);
  if (param("seedown")) {
    const seeded = [
      { id: "demo1", term: "2569/2", examType: "final", title: "Make-up quiz", code: "", date: "2027-03-17", start: "09:30", end: "10:30", room: "LH 2 - 101", note: "Bring student ID" },
      { id: "demo2", term: "2569/2", examType: "final", title: "Thesis defence", code: "01204499", date: "2027-03-25", start: "13:00", end: "14:00", room: "", note: "" },
    ];
    localStorage.setItem(DEMO_KEY, JSON.stringify(seeded));
  }
  const lang = param("lang");
  if (lang === "th" || lang === "en") setLanguage(lang);
}
