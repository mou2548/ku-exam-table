import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { clearSession } from "@/lib/session";

export function CrashScreen({ onRestart }: { onRestart: () => void }) {
  const { t } = useTranslation();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[380px] flex-col justify-center gap-4 px-4">
      <div role="alert" className="rounded-[14px] border border-line bg-surface p-6 shadow-card">
        <h1 className="text-xl font-bold leading-snug">{t("crash.title")}</h1>
        <p className="mb-5 mt-1 text-muted">{t("crash.body")}</p>
        <Button
          className="w-full"
          onClick={() => {
            clearSession();
            onRestart();
          }}
        >
          {t("crash.action")}
        </Button>
      </div>
    </main>
  );
}
