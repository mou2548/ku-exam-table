import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/cn";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border py-[3px] pl-2 pr-2.5 text-[13px] font-semibold leading-[1.45]",
  {
    variants: {
      tone: {
        warn: "border-warn-line bg-warn-bg text-warn-ink",
        clash: "border-clash-line bg-clash-bg text-clash-ink",
        neutral: "border-line-strong bg-surface-2 text-muted",
        next: "border-accent bg-accent pl-2.5 text-accent-ink",
      },
    },
    defaultVariants: { tone: "neutral" },
  },
);

type Props = HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>;

export function Badge({ className, tone, ...props }: Props) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
