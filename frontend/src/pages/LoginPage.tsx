import { ArrowRight, CircleAlert, Eye, EyeOff, Lock, TriangleAlert } from "lucide-react";
import { Fragment, useEffect, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Footer } from "@/components/Footer";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Disclosure, DisclosureContent, DisclosureTrigger } from "@/components/ui/disclosure";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import type { ApiErrorKind } from "@/lib/api";
import { DEMO_PATH } from "@/lib/demo";

interface Props {
  pending: boolean;
  error: ApiErrorKind | null;
  expired: boolean;
  initialUsername: string;
  onSubmit: (username: string, password: string) => void;
}

function Phrases({ text }: { text: string }) {
  return text.split(" ").map((phrase, index) => (
    <Fragment key={index}>
      {index > 0 && " "}
      <span className="whitespace-nowrap">{phrase}</span>
    </Fragment>
  ));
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
      <main className="landing mx-auto grid w-full max-w-[1120px] flex-1 content-start gap-x-14 gap-y-6 px-4 pb-6 pt-8 md:pt-16">
        <div className="[grid-area:intro]">
          <h1 className="text-balance text-[1.75rem] font-bold leading-tight tracking-tight md:text-[2.5rem]">
            <Phrases text={t("hero.title")} />
          </h1>
          <p className="mt-3 max-w-[34rem] text-pretty text-lg leading-relaxed text-muted">
            <Phrases text={t("hero.lead")} />
          </p>
        </div>
        <div className="flex flex-col gap-4 [grid-area:login] md:self-start">
          {expired && <Alert icon={CircleAlert}>{t("login.expired")}</Alert>}
          <Card asChild className="p-6">
            <form onSubmit={submit}>
              <h2 className="text-xl font-bold leading-snug">{t("login.title")}</h2>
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
                      {reveal ? <EyeOff className="size-5" aria-hidden /> : <Eye className="size-5" aria-hidden />}
                    </button>
                  </div>
                )}
              </Field>
              <p className="mb-4 flex items-center gap-2 text-sm text-muted">
                <Lock className="size-4 shrink-0" aria-hidden />
                {t("login.assurance")}
              </p>
              <Button type="submit" className="w-full" disabled={pending}>
                {pending ? t("login.submitting") : t("login.submit")}
              </Button>
              <Disclosure open={showStores} onOpenChange={setShowStores}>
                <DisclosureTrigger variant="link" className="mt-3 flex w-full text-sm font-normal text-muted hover:text-ink">
                  {t("login.storesTitle")}
                </DisclosureTrigger>
                <DisclosureContent>
                  <ul className="m-0 flex list-none flex-col gap-2 p-0 pb-1 text-sm text-muted">
                    <li>{t("login.stores.kept")}</li>
                    <li>{t("login.stores.notKept")}</li>
                  </ul>
                </DisclosureContent>
              </Disclosure>
            </form>
          </Card>
        </div>
        <div className="flex flex-col items-start gap-4 [grid-area:preview]">
          <Button asChild variant="ghost">
            <a href={DEMO_PATH} className="no-underline">
              {t("hero.demo")}
              <ArrowRight className="size-4" aria-hidden />
            </a>
          </Button>
          <a
            href={DEMO_PATH}
            className="mx-auto block w-full max-w-[300px] overflow-hidden rounded-xl border border-line shadow-card md:mx-0 md:max-w-none"
            tabIndex={-1}
            aria-hidden
          >
            {(["light", "dark"] as const).map((theme) => (
              <picture key={theme} className={`shot-${theme}`}>
                <source media="(width < 45rem)" srcSet={`/preview-phone-${theme}.webp`} width={780} height={1280} />
                <img src={`/preview-${theme}.webp`} alt="" width={1280} height={800} loading="lazy" decoding="async" className="block h-auto w-full" />
              </picture>
            ))}
          </a>
        </div>
      </main>
      <Footer withSource={false} navPad={false} />
    </>
  );
}
