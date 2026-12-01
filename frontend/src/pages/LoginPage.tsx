import { Info, Lock, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import type { ApiErrorKind } from "@/lib/api";

interface Props {
  pending: boolean;
  error: ApiErrorKind | null;
  expired: boolean;
  initialUsername: string;
  onSubmit: (username: string, password: string) => void;
}

const INPUT =
  "min-h-11 w-full rounded-[10px] border border-field-line bg-surface px-3 placeholder:text-muted placeholder:opacity-80";

export function LoginPage({ pending, error, expired, initialUsername, onSubmit }: Props) {
  const { t } = useTranslation();
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState("");
  const [reveal, setReveal] = useState(false);
  const passwordField = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (error === "invalid_credentials") {
      passwordField.current?.focus();
      passwordField.current?.select();
    }
  }, [error]);

  function submit(event: FormEvent) {
    event.preventDefault();
    onSubmit(username.trim(), password);
  }

  return (
    <>
      <main className="mx-auto flex max-w-[400px] flex-col gap-4 px-4 pb-6 pt-10">
        {expired && (
          <div role="status" className="flex items-start gap-3 rounded-xl border border-line-strong bg-surface-2 px-3.5 py-3">
            <Info className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} aria-hidden />
            <p>{t("login.expired")}</p>
          </div>
        )}
        <form onSubmit={submit} className="rounded-[14px] border border-line bg-surface p-6 shadow-card">
          <h1 className="mb-1 text-[22px] font-bold leading-snug">{t("login.title")}</h1>
          <p className="mb-4 text-muted">{t("login.lead")}</p>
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
                ref={passwordField}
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
                aria-controls="password"
                className="absolute inset-y-0 right-0 min-w-14 rounded-r-[10px] px-3 font-semibold text-muted"
              >
                {reveal ? t("login.hide") : t("login.show")}
              </button>
            </div>
          </div>
          <div className="mb-3 flex gap-2.5 text-base">
            <Lock className="mt-1 size-[18px] shrink-0" strokeWidth={1.75} aria-hidden />
            <p>{t("login.assurance")}</p>
          </div>
          <details className="mb-4 text-sm">
            <summary className="flex min-h-11 cursor-pointer items-center font-semibold underline underline-offset-[3px]">
              {t("login.storesTitle")}
            </summary>
            <ul className="m-0 flex list-none flex-col gap-2 p-0 pb-1 text-muted">
              <li>{t("login.stores.server")}</li>
              <li>{t("login.stores.browser")}</li>
            </ul>
          </details>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? t("login.submitting") : t("login.submit")}
          </Button>
        </form>
      </main>
      <Footer withSource={false} />
    </>
  );
}
