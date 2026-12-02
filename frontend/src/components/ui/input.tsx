import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

function Input({ className, type = "text", ...props }: ComponentProps<"input">) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        "min-h-11 w-full rounded-[10px] border border-field-line bg-surface px-3 placeholder:text-muted placeholder:opacity-80 aria-[invalid=true]:border-clash-ink",
        className,
      )}
      {...props}
    />
  );
}

export { Input };
