import { X } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { cn } from "@/lib/cn";

const CLOSE_FALLBACK_MS = 380;

interface Props {
  title: string;
  titleId: string;
  narrow?: boolean;
  onClosed: () => void;
  children: (close: () => void) => ReactNode;
}

export function Sheet({ title, titleId, narrow, onClosed, children }: Props) {
  const { t } = useTranslation();
  const dialog = useRef<HTMLDialogElement>(null);
  const [closing, setClosing] = useState(false);
  const finished = useRef(false);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (element && !element.open) {
      if (element.showModal) element.showModal();
      else element.setAttribute("open", "");
    }
    const root = document.documentElement;
    const before = root.style.overflow;
    root.style.overflow = "hidden";
    return () => {
      root.style.overflow = before;
    };
  }, []);

  const finish = useCallback(() => {
    if (finished.current) return;
    finished.current = true;
    dialog.current?.close?.();
    onClosed();
  }, [onClosed]);

  const close = useCallback(() => setClosing(true), []);

  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    const tapOutside = (event: MouseEvent) => {
      if (event.target === element) close();
    };
    element.addEventListener("click", tapOutside);
    return () => element.removeEventListener("click", tapOutside);
  }, [close]);

  useEffect(() => {
    if (!closing) return;
    const timer = setTimeout(finish, CLOSE_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [closing, finish]);

  return (
    <dialog
      ref={dialog}
      aria-labelledby={titleId}
      data-closing={closing || undefined}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onAnimationEnd={(event) => {
        if (closing && event.target === dialog.current) finish();
      }}
      className={cn(
        "sheet m-0 mt-auto max-h-[92dvh] w-full max-w-full overflow-hidden rounded-t-[22px] border border-line bg-surface p-0 text-ink shadow-[0_-8px_40px_rgb(0_0_0/0.18)] open:flex open:flex-col md:m-auto md:max-w-[calc(100%-2rem)] md:rounded-[20px]",
        narrow ? "md:w-[380px]" : "md:w-[560px]",
      )}
    >
      <div aria-hidden className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-line-strong md:hidden" />
      <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-1 pt-3">
        <h2 id={titleId} className="text-lg font-bold">
          {title}
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label={t("own.close")}
          className="press -mr-2 flex size-11 items-center justify-center rounded-full text-muted hover:bg-surface-2 hover:text-ink"
        >
          <X className="size-5" strokeWidth={1.75} aria-hidden />
        </button>
      </div>
      {children(close)}
    </dialog>
  );
}
