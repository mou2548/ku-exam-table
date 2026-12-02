import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { createRoot } from "react-dom/client";
import "./index.css";
import { setLanguage } from "./i18n";
import App from "./App.tsx";
import { CrashScreen } from "./components/CrashScreen";
import { saveOwnExams } from "./lib/own";
import { applyStoredTheme } from "./lib/theme";

applyStoredTheme();

if (import.meta.env.DEV) {
  const params = new URLSearchParams(location.search);
  const theme = params.get("theme");
  if (theme === "light" || theme === "dark") document.documentElement.setAttribute("data-theme", theme);
  if (params.get("seedown")) {
    saveOwnExams("6810200000", [
      { id: "demo1", term: "2569/2", examType: "final", title: "Make-up quiz", code: "", date: "2027-03-17", start: "09:30", end: "10:30", room: "LH 2 - 101", note: "Bring student ID" },
      { id: "demo2", term: "2569/2", examType: "final", title: "Thesis defence", code: "01204499", date: "2027-03-25", start: "13:00", end: "14:00", room: "", note: "" },
    ]);
  }
  const lang = params.get("lang");
  if (lang === "th" || lang === "en") setLanguage(lang);
}

const queryClient = new QueryClient({ defaultOptions: { mutations: { retry: false } } });

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ErrorBoundary fallbackRender={() => <CrashScreen onRestart={() => location.reload()} />}>
        <App />
      </ErrorBoundary>
    </QueryClientProvider>
  </StrictMode>,
);
