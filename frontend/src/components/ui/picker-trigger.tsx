import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

interface Props extends Omit<ComponentProps<"button">, "value"> {
  icon: LucideIcon;
  text: string;
  placeholder: string;
  open: boolean;
}

export function PickerTrigger({ icon: Icon, text, placeholder, open, className, ...props }: Props) {
  return (
    <button
      type="button"
      data-slot="picker-trigger"
      aria-expanded={open}
      className={cn(
        "press flex min-h-11 w-full items-center justify-between gap-2 rounded-[10px] border border-field-line bg-surface px-3 text-left hover:bg-surface-2 aria-expanded:border-ink aria-[invalid=true]:border-clash-ink",
        className,
      )}
      {...props}
    >
      <span className={cn("tabular-nums", !text && "text-muted")}>{text || placeholder}</span>
      <Icon className="size-5 shrink-0 text-muted" strokeWidth={1.75} aria-hidden />
    </button>
  );
}
