import { cn } from "@/lib/cn";
import type { Tint } from "@/lib/course";

export function CourseChip({ code, tint, className }: { code: string; tint: Tint; className?: string }) {
  return (
    <span
      className={cn(
        `tint-${tint} rounded-md bg-[var(--tb)] px-2 py-0.5 text-sm font-semibold tabular-nums text-[var(--ti)]`,
        className,
      )}
    >
      {code}
    </span>
  );
}
