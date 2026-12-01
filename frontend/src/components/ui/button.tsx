import { cva, type VariantProps } from "class-variance-authority";
import type { ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/cn";

const buttonVariants = cva(
  "inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-transparent font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60",
  {
    variants: {
      variant: {
        primary: "bg-accent px-[18px] text-accent-ink hover:brightness-105",
        ghost: "border-line-strong bg-surface px-[18px] text-ink hover:bg-surface-2",
        icon: "min-w-11 gap-2 border-line bg-surface px-2.5 text-muted hover:border-line-strong hover:text-ink",
        bare: "min-w-11 gap-2 bg-transparent px-2.5 text-muted hover:bg-surface-2 hover:text-ink",
      },
    },
    defaultVariants: { variant: "primary" },
  },
);

type Props = ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants>;

export function Button({ className, variant, type = "button", ...props }: Props) {
  return <button type={type} className={cn(buttonVariants({ variant }), className)} {...props} />;
}
