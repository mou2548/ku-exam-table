import { CircleAlert, Eye, EyeOff, Lock, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Footer } from "@/components/Footer";
import { Button } from "@/components/ui/button";
import { Collapse } from "@/components/ui/collapse";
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
  const [showStores, setShowStores] = useState(false);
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
      <main className="mx-auto flex w-full max-w-[380px] flex-1 flex-col gap-4 px-4 pb-6 pt-10 md:pt-20">
        {expired && (
          <div role="alert" className="flex items-start gap-3 rounded-xl border border-clash-line bg-clash-bg px-3.5 py-3 text-clash-ink">
            <CircleAlert className="mt-0.5 size-5 shrink-0" strokeWidth={1.75} aria-hidden />
            <p>{t("login.expired")}</p>
          </div>
        )}
        <form onSubmit={submit} className="rounded-[14px] border border-line bg-surface p-6 shadow-card">
          <h1 className="text-xl font-bold leading-snug">{t("login.title")}</h1>
          <p className="mb-5 mt-0.5 text-muted">{t("login.lead")}</p>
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
                aria-label={reveal ? t("login.hidePassword") : t("login.showPassword")}
                className="absolute inset-y-0 right-0 flex min-w-11 items-center justify-center rounded-r-[10px] px-3 text-muted hover:text-ink"
              >
                {reveal ? <EyeOff className="size-5" strokeWidth={1.75} aria-hidden /> : <Eye className="size-5" strokeWidth={1.75} aria-hidden />}
              </button>
            </div>
          </div>
          <p className="mb-4 flex items-center gap-2 text-sm text-muted">
            <Lock className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
            {t("login.assurance")}
          </p>
          <Button type="submit" className="w-full" disabled={pending}>
            {pending ? t("login.submitting") : t("login.submit")}
          </Button>
          <button
            type="button"
            aria-expanded={showStores}
            aria-controls="stores"
            onClick={() => setShowStores((now) => !now)}
            className="press mt-3 flex min-h-11 w-full items-center justify-center rounded-lg text-sm text-muted underline underline-offset-[3px] hover:text-ink"
          >
            {t("login.storesTitle")}
          </button>
          <Collapse open={showStores} id="stores">
            <ul className="m-0 flex list-none flex-col gap-2 p-0 pb-1 text-sm text-muted">
              <li>{t("login.stores.server")}</li>
              <li>{t("login.stores.browser")}</li>
            </ul>
          </Collapse>
        </form>
      </main>
      <Footer withSource={false} navPad={false} />
    </>
  );
}
