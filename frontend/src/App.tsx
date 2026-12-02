import { useMutation } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { BottomNav, type Tab } from "@/components/Nav";
import { TopBar } from "@/components/TopBar";
import { ApiError, fetchExams, type ApiErrorKind } from "@/lib/api";
import { clockNow, todayISO } from "@/lib/dates";
import { clearEnded, clearSession, hasEnded, loadSession, markEnded, remainingMs, saveSession, type Session } from "@/lib/session";
import { ClassesPage } from "@/pages/ClassesPage";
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

function currentMoment() {
  if (import.meta.env.DEV) {
    const override = new URLSearchParams(location.search).get("today");
    if (override && /^\d{4}-\d{2}-\d{2}$/.test(override)) return { day: override, time: "00:00" };
  }
  const now = new Date();
  return { day: todayISO(now), time: clockNow(now) };
}

export default function App() {
  const { t } = useTranslation();
  const [stored, setStored] = useState<Session | null>(() => loadSession());
  const [tab, setTab] = useState<Tab>(() => (import.meta.env.DEV && new URLSearchParams(location.search).get("tab") === "classes" ? "classes" : "exams"));
  const [ended, setEnded] = useState(hasEnded);
  const [lastUsername, setLastUsername] = useState("");
  const [homeKey, setHomeKey] = useState(0);
  const [busy, setBusy] = useState(false);
  const now = useNow();
  const moment = currentMoment();
  const lapsed = stored !== null && remainingMs(stored, now) <= 0 && !busy;
  const session = lapsed ? null : stored;

  const login = useMutation({
    mutationFn: ({ username, password }: { username: string; password: string }) => fetchExams(username, password),
    onSuccess: (data) => {
      clearEnded();
      setEnded(false);
      setStored(saveSession(data));
    },
  });

  useEffect(() => {
    if (lapsed) {
      clearSession();
      markEnded();
    }
  }, [lapsed]);

  const autoLogin = import.meta.env.VITE_DEMO && location.search.includes("autologin");
  const { mutate } = login;
  useEffect(() => {
    if (autoLogin) mutate({ username: "demo", password: "demo" });
  }, [autoLogin, mutate]);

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
      {import.meta.env.VITE_DEMO && <p className="bg-surface-2 px-4 py-1 text-center text-[13px] text-muted">{t("demo")}</p>}
      <TopBar onHome={home} onLogout={session ? logout : undefined} tab={session ? tab : undefined} onTab={changeTab} />
      {session ? (
        <>
          <div key={homeKey} className="contents">
            <div hidden={tab !== "exams"} className="rise flex flex-1 flex-col">
              <ExamsPage session={session} today={moment.day} time={moment.time} onBusy={setBusy} />
            </div>
            <div hidden={tab !== "classes"} className="rise flex flex-1 flex-col">
              <ClassesPage data={session.data} today={moment.day} />
            </div>
          </div>
          <BottomNav tab={tab} onChange={changeTab} />
        </>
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
