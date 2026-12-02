import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { clearSession } from "@/lib/session";

export function CrashScreen({ onRestart }: { onRestart: () => void }) {
  const { t } = useTranslation();
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[380px] flex-col justify-center gap-4 px-4">
      <Card role="alert" className="p-6">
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
      </Card>
    </main>
  );
}
