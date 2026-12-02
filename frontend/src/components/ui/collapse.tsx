import { useEffect, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

const CLOSE_MS = 420;

export function Collapse({ open, children, className, id }: { open: boolean; children: ReactNode; className?: string; id?: string }) {
  const [mounted, setMounted] = useState(open);
  const [expanded, setExpanded] = useState(open);

  if (open && !mounted) setMounted(true);

  useEffect(() => {
    if (open) {
      let second = 0;
      const first = requestAnimationFrame(() => {
        second = requestAnimationFrame(() => setExpanded(true));
      });
      return () => {
        cancelAnimationFrame(first);
        cancelAnimationFrame(second);
      };
    }
    const collapse = requestAnimationFrame(() => setExpanded(false));
    const timer = setTimeout(() => setMounted(false), CLOSE_MS);
    return () => {
      cancelAnimationFrame(collapse);
      clearTimeout(timer);
    };
  }, [open]);

  if (!mounted) return null;
  return (
    <div id={id} className={cn("collapse", className)} data-open={expanded} inert={!open}>
      <div className="min-h-0 overflow-hidden">{children}</div>
    </div>
  );
}
