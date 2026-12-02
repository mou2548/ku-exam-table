import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import type { ComponentProps } from "react";
import { cn } from "@/lib/cn";

const buttonVariants = cva(
  "press inline-flex min-h-11 items-center justify-center gap-2 rounded-[10px] border border-transparent font-semibold disabled:cursor-not-allowed disabled:opacity-60",
  {
    variants: {
      variant: {
        primary: "bg-accent px-[18px] text-accent-ink hover:brightness-105",
        ghost: "border-line-strong bg-surface px-[18px] text-ink hover:bg-surface-2",
        icon: "min-w-11 gap-2 border-line bg-surface px-2.5 text-muted hover:border-line-strong hover:text-ink",
        bare: "min-w-11 gap-2 bg-transparent px-2.5 text-muted hover:bg-surface-2 hover:text-ink",
        link: "rounded-lg bg-transparent px-2 underline underline-offset-[3px]",
        pill: "rounded-full border-field-line bg-surface px-3.5 text-sm hover:bg-surface-2 aria-pressed:border-transparent aria-pressed:bg-accent aria-pressed:text-accent-ink",
      },
      size: {
        default: "",
        icon: "size-11 min-w-0 px-0",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

type Props = ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

function Button({ className, variant, size, type = "button", asChild, ...props }: Props) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp data-slot="button" type={asChild ? undefined : type} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}

export { Button };
