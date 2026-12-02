import { QueryClientProvider } from "@tanstack/react-query";
import { LucideProvider } from "lucide-react";
import { StrictMode } from "react";
import { ErrorBoundary } from "react-error-boundary";
import { createRoot } from "react-dom/client";
import "./index.css";
import "./i18n";
import App from "./App.tsx";
import { CrashScreen } from "./components/CrashScreen";
import { applyDevFlags } from "./lib/devFlags";
import { createQueryClient } from "./lib/queryClient";
import { applyStoredTheme } from "./lib/theme";

applyStoredTheme();

if (import.meta.env.DEV) applyDevFlags();

const queryClient = createQueryClient();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <LucideProvider>
      <QueryClientProvider client={queryClient}>
        <ErrorBoundary fallbackRender={() => <CrashScreen onRestart={() => location.reload()} />}>
          <App />
        </ErrorBoundary>
      </QueryClientProvider>
    </LucideProvider>
  </StrictMode>,
);
