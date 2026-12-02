import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Dialog, DialogContent, DialogHeader } from "@/components/ui/dialog";
import { cn } from "@/lib/cn";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  narrow?: boolean;
  children: ReactNode;
}

export function Sheet({ open, onOpenChange, title, narrow, children }: Props) {
  const { t } = useTranslation();
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          "sheet fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] w-full flex-col overflow-hidden rounded-t-[22px] border border-line bg-surface text-ink shadow-[0_-8px_40px_rgb(0_0_0/0.18)] outline-none",
          "md:inset-auto md:left-1/2 md:top-1/2 md:max-w-[calc(100%-2rem)] md:rounded-[20px]",
          narrow ? "md:w-[380px]" : "md:w-[560px]",
        )}
      >
        <div aria-hidden className="mx-auto mt-2 h-1 w-9 shrink-0 rounded-full bg-line-strong md:hidden" />
        <DialogHeader title={title} closeLabel={t("own.close")} />
        {children}
      </DialogContent>
    </Dialog>
  );
}
