import { CircleAlert, Eye, EyeOff, Lock, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Footer } from "@/components/Footer";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapse } from "@/components/ui/collapse";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { ApiErrorKind } from "@/lib/api";

interface Props {
  pending: boolean;
  error: ApiErrorKind | null;
  expired: boolean;
  initialUsername: string;
  onSubmit: (username: string, password: string) => void;
}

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
        {expired && <Alert icon={CircleAlert}>{t("login.expired")}</Alert>}
        <Card asChild className="p-6">
          <form onSubmit={submit}>
            <h1 className="text-xl font-bold leading-snug">{t("login.title")}</h1>
            <p className="mb-5 mt-0.5 text-muted">{t("login.lead")}</p>
            {error && (
              <Alert size="sm" icon={TriangleAlert} className="mb-3.5">
                {t(`errors.${error}`)}
              </Alert>
            )}
            <Field label={t("login.username")} className="mb-3.5">
              {(control) => (
                <Input
                  {...control}
                  autoComplete="username"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={t("login.usernameHint")}
                  value={username}
                  onChange={(event) => setUsername(event.target.value)}
                  required
                />
              )}
            </Field>
            <Field label={t("login.password")} className="mb-3.5">
              {(control) => (
                <div className="relative flex">
                  <Input
                    {...control}
                    ref={passwordField}
                    type={reveal ? "text" : "password"}
                    autoComplete="current-password"
                    value={password}
                    onChange={(event) => setPassword(event.target.value)}
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setReveal((value) => !value)}
                    aria-controls={control.id}
                    aria-label={reveal ? t("login.hidePassword") : t("login.showPassword")}
                    className="absolute inset-y-0 right-0 flex min-w-11 items-center justify-center rounded-r-[10px] px-3 text-muted hover:text-ink"
                  >
                    {reveal ? <EyeOff className="size-5" strokeWidth={1.75} aria-hidden /> : <Eye className="size-5" strokeWidth={1.75} aria-hidden />}
                  </button>
                </div>
              )}
            </Field>
            <p className="mb-4 flex items-center gap-2 text-sm text-muted">
              <Lock className="size-4 shrink-0" strokeWidth={1.75} aria-hidden />
              {t("login.assurance")}
            </p>
            <Button type="submit" className="w-full" disabled={pending}>
              {pending ? t("login.submitting") : t("login.submit")}
            </Button>
            <Button
              variant="link"
              aria-expanded={showStores}
              aria-controls="stores"
              onClick={() => setShowStores((now) => !now)}
              className="mt-3 flex w-full text-sm font-normal text-muted hover:text-ink"
            >
              {t("login.storesTitle")}
            </Button>
            <Collapse open={showStores} id="stores">
              <ul className="m-0 flex list-none flex-col gap-2 p-0 pb-1 text-sm text-muted">
                <li>{t("login.stores.server")}</li>
                <li>{t("login.stores.browser")}</li>
              </ul>
            </Collapse>
          </form>
        </Card>
      </main>
      <Footer withSource={false} navPad={false} />
    </>
  );
}
