import { useMutation } from "@tanstack/react-query";
import { Info } from "lucide-react";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { BottomNav, type Tab } from "@/components/Nav";
import { TopBar } from "@/components/TopBar";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ApiError, fetchExams, type ApiErrorKind } from "@/lib/api";
import { clockNow, todayISO } from "@/lib/dates";
import { DEMO_TODAY, isDemo, isDemoPage, loadSample } from "@/lib/demo";
import { demoAutoLogin, devTab, devToday } from "@/lib/devFlags";
import { loginOpen } from "@/lib/loginOpen";
import { clearDraft } from "@/lib/ownDraft";
import { clearEnded, clearSession, hasEnded, loadSession, markEnded, remainingMs, saveSession, type Session } from "@/lib/session";
import { ClassesPage } from "@/pages/ClassesPage";
import { ClosedPage } from "@/pages/ClosedPage";
import { ExamsPage } from "@/pages/ExamsPage";
import { LoginPage } from "@/pages/LoginPage";

const TICK_MS = 15_000;

function useNow() {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(id);
  }, []);
  return now;
}

function currentMoment(demoPage: boolean) {
  if (demoPage) return { day: DEMO_TODAY, time: "10:00" };
  const override = devToday();
  if (override) return { day: override, time: "00:00" };
  const now = new Date();
  return { day: todayISO(now), time: clockNow(now) };
}

export default function App() {
  const { t } = useTranslation();
  const [demoPage] = useState(isDemoPage);
  const [stored, setStored] = useState<Session | null>(() => (demoPage ? null : loadSession()));
  const [tab, setTab] = useState<Tab>(() => devTab() ?? "exams");
  const [ended, setEnded] = useState(hasEnded);
  const [lastUsername, setLastUsername] = useState("");
  const [homeKey, setHomeKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const [sampleFailed, setSampleFailed] = useState(false);
  const now = useNow();
  const moment = currentMoment(demoPage);
  const lapsed = stored !== null && remainingMs(stored, now) <= 0 && !busy;
  const session = lapsed ? null : stored;

  const login = useMutation({
    mutationFn: ({ username, password }: { username: string; password: string }) => fetchExams(username, password),
    onSuccess: (data) => {
      clearEnded();
      setEnded(false);
      setStored(saveSession(data));
      login.reset();
    },
  });

  useEffect(() => {
    if (lapsed) {
      clearSession();
      markEnded();
    }
  }, [lapsed]);

  useEffect(() => {
    if (!demoPage) return;
    let active = true;
    loadSample().then(
      (data) => {
        if (active) setStored({ expiresAt: Number.MAX_SAFE_INTEGER, data });
      },
      () => {
        if (active) setSampleFailed(true);
      },
    );
    return () => {
      active = false;
    };
  }, [demoPage]);

  const autoLogin = demoAutoLogin();
  const { mutate } = login;
  useEffect(() => {
    if (autoLogin) mutate({ username: "demo", password: "demo" });
  }, [autoLogin, mutate]);

  function sessionEnded() {
    if (demoPage) {
      location.assign("/");
      return;
    }
    clearSession();
    markEnded();
    setEnded(true);
    setStored(null);
    setTab("exams");
    login.reset();
  }

  function changeTab(next: Tab) {
    setTab(next);
    window.scrollTo(0, 0);
  }

  function home() {
    if (!session) return;
    setTab("exams");
    setHomeKey((value) => value + 1);
    window.scrollTo(0, 0);
  }

  function logout() {
    if (demoPage) {
      location.assign("/");
      return;
    }
    if (stored) clearDraft(stored.data.student_code);
    clearSession();
    clearEnded();
    setEnded(false);
    setStored(null);
    setTab("exams");
    login.reset();
  }

  const error: ApiErrorKind | null = login.error ? (login.error instanceof ApiError ? login.error.kind : "unknown") : null;

  return (
    <div className="flex min-h-dvh flex-col">
      {isDemo() && (
        <p className="flex min-h-11 flex-wrap items-center justify-center gap-x-1.5 border-b border-line bg-surface-2 px-4 text-center text-sm text-ink">
          <Info className="size-4 shrink-0 text-muted" aria-hidden />
          <span>{t("demo.banner")}</span>
          {demoPage && loginOpen() && (
            <>
              <span aria-hidden className="hidden sm:inline">
                ·
              </span>
              <a href="/" className="-mt-2 inline-flex min-h-11 basis-full items-center justify-center font-semibold text-ink underline underline-offset-2 sm:mt-0 sm:basis-auto">
                {t("demo.login")}
              </a>
            </>
          )}
        </p>
      )}
      <TopBar
        onHome={home}
        onLogout={session && !demoPage ? logout : undefined}
        loginHref={demoPage && loginOpen() ? "/" : undefined}
        tab={session ? tab : undefined}
        onTab={changeTab}
      />
      {session ? (
        <>
          <div key={homeKey} className="contents">
            <div hidden={tab !== "exams"} className="rise flex flex-1 flex-col">
              <ExamsPage session={session} today={moment.day} time={moment.time} onBusy={setBusy} onSessionEnded={sessionEnded} />
            </div>
            <div hidden={tab !== "classes"} className="rise flex flex-1 flex-col">
              <ClassesPage data={session.data} today={moment.day} />
            </div>
          </div>
          <BottomNav tab={tab} onChange={changeTab} />
        </>
      ) : demoPage ? (
        <main className="mx-auto flex w-full max-w-[380px] flex-1 flex-col gap-4 px-4 pt-10">
          {sampleFailed && (
            <Card role="alert" className="p-6">
              <h1 className="text-xl font-bold leading-snug">{t("demo.failedTitle")}</h1>
              <p className="mb-5 mt-1 text-muted">{t("demo.failedBody")}</p>
              <Button className="w-full" onClick={() => location.reload()}>
                {t("demo.reload")}
              </Button>
            </Card>
          )}
        </main>
      ) : !loginOpen() ? (
        <ClosedPage />
      ) : (
        <LoginPage
          pending={login.isPending}
          error={error}
          expired={lapsed || ended}
          initialUsername={lastUsername}
          onSubmit={(username, password) => {
            setLastUsername(username);
            login.mutate({ username, password });
          }}
        />
      )}
    </div>
  );
}
