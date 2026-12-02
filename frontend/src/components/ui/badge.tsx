import { cva, type VariantProps } from "class-variance-authority";
import type { LucideIcon } from "lucide-react";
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
      linked: {
        true: "press relative no-underline hover:brightness-95 after:absolute after:inset-x-0 after:-inset-y-2.5 after:content-['']",
        false: "",
      },
    },
    defaultVariants: { tone: "neutral", linked: false },
  },
);

type Props = HTMLAttributes<HTMLElement> & Pick<VariantProps<typeof badgeVariants>, "tone"> & { icon?: LucideIcon; href?: string };

export function Badge({ className, tone, icon: Icon, href, children, ...props }: Props) {
  const classes = cn(badgeVariants({ tone, linked: Boolean(href) }), className);
  const content = (
    <>
      {Icon && <Icon className="size-[15px]" strokeWidth={1.75} aria-hidden />}
      {children}
    </>
  );
  return href ? (
    <a data-slot="badge" href={href} className={classes} {...props}>
      {content}
    </a>
  ) : (
    <span data-slot="badge" className={classes} {...props}>
      {content}
    </span>
  );
}
