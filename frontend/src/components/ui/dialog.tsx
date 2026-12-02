import { X } from "lucide-react";
import { Dialog as DialogPrimitive } from "radix-ui";
import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const Dialog = DialogPrimitive.Root;
const DialogTitle = DialogPrimitive.Title;
const DialogClose = DialogPrimitive.Close;

function DialogOverlay({ className, ...props }: ComponentProps<typeof DialogPrimitive.Overlay>) {
  return <DialogPrimitive.Overlay data-slot="dialog-overlay" className={cn("veil fixed inset-0 z-50", className)} {...props} />;
}

function DialogContent({ className, children, ...props }: ComponentProps<typeof DialogPrimitive.Content>) {
  return (
    <DialogPrimitive.Portal>
      <DialogOverlay />
      <DialogPrimitive.Content data-slot="dialog-content" aria-describedby={undefined} className={className} {...props}>
        {children}
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  );
}

function DialogHeader({ title, closeLabel }: { title: string; closeLabel: string }) {
  return (
    <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-1 pt-3">
      <DialogTitle className="text-lg font-bold">{title}</DialogTitle>
      <DialogClose asChild>
        <Button variant="bare" size="icon" aria-label={closeLabel} className="-mr-2 rounded-full">
          <X className="size-5" strokeWidth={1.75} aria-hidden />
        </Button>
      </DialogClose>
    </div>
  );
}

export { Dialog, DialogClose, DialogContent, DialogHeader, DialogOverlay, DialogTitle };
