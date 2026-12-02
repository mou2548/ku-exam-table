import { cva, type VariantProps } from "class-variance-authority";
import type { LucideIcon } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const alertVariants = cva("flex items-start border border-clash-line bg-clash-bg text-clash-ink", {
  variants: {
    size: {
      default: "gap-3 rounded-xl px-3.5 py-3",
      sm: "gap-2.5 rounded-[10px] px-3 py-2.5 text-sm",
    },
  },
  defaultVariants: { size: "default" },
});

type Props = ComponentProps<"div"> & VariantProps<typeof alertVariants> & { icon: LucideIcon };

function Alert({ className, size, icon: Icon, children, ...props }: Props) {
  return (
    <div data-slot="alert" role="alert" className={cn(alertVariants({ size }), className)} {...props}>
      <Icon className={cn("mt-0.5 shrink-0", size === "sm" ? "size-[18px]" : "size-5")} strokeWidth={1.75} aria-hidden />
      <p>{children}</p>
    </div>
  );
}

export { Alert };
