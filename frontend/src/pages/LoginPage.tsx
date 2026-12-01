import { Info, Lock, TriangleAlert } from "lucide-react";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import type { ApiErrorKind } from "@/lib/api";

interface Props {
  pending: boolean;
  error: ApiErrorKind | null;
  expired: boolean;
  onSubmit: (username: string, password: string) => void;
}

const INPUT =
  "min-h-11 w-full rounded-[10px] border border-line-strong bg-surface px-3 placeholder:text-muted placeholder:opacity-80";

export function LoginPage({ pending, error, expired, onSubmit }: Props) {
  const { t } = useTranslation();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [reveal, setReveal] = useState(false);

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit(username.trim(), password);
    setPassword("");
  }

  return (
    <>
      <main className="mx-auto flex max-w-[400px] flex-col gap-4 px-4 pb-6 pt-10">
        {expired && (
          <div role="status" className="flex items-start gap-3 rounded-xl border border-warn-line bg-warn-bg px-3.5 py-3 text-warn-ink">
            <Info className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} aria-hidden />
            <p>{t("login.expired")}</p>
          </div>
        )}
        <form onSubmit={submit} className="rounded-[14px] border border-line bg-surface p-6 shadow-card">
          <h1 className="mb-1 text-[22px] font-bold leading-snug">{t("login.title")}</h1>
          <p className="mb-3.5 text-muted">{t("login.lead")}</p>
          <div className="mb-[18px] flex gap-2.5 rounded-[10px] border border-line bg-surface-2 px-3 py-2.5 text-sm">
            <Lock className="mt-0.5 size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
            <span>{t("login.assurance")}</span>
          </div>
          {error && (
            <div role="alert" className="mb-3.5 flex items-start gap-2.5 rounded-[10px] border border-clash-line bg-clash-bg px-3 py-2.5 text-sm text-clash-ink">
              <TriangleAlert className="mt-0.5 size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
              <span>{t(`errors.${error}`)}</span>
            </div>
          )}
          <div className="mb-3.5 flex flex-col gap-1.5">
            <label htmlFor="username" className="text-sm font-semibold">
              {t("login.username")}
            </label>
            <input
              id="username"
              className={INPUT}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              placeholder={t("login.usernameHint")}
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              required
            />
          </div>
          <div className="mb-3.5 flex flex-col gap-1.5">
            <label htmlFor="password" className="text-sm font-semibold">
              {t("login.password")}
            </label>
            <div className="relative flex">
              <input
                id="password"
                className={INPUT}
                type={reveal ? "text" : "password"}
                autoComplete="current-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                required
              />
              <button
                type="button"
                onClick={() => setReveal((value) => !value)}
                className="absolute inset-y-1 right-1 rounded-lg px-3 font-semibold text-muted"
              >
                {reveal ? t("login.hide") : t("login.show")}
              </button>
            </div>
          </div>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? t("login.submitting") : t("login.submit")}
          </Button>
        </form>
      </main>
      <Footer withSource={false} />
    </>
  );
}
