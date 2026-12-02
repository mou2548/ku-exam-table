import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/cn";

function EmptyNote({ className, children }: { className?: string; children: ReactNode }) {
  return (
    <Card asChild className={cn("mb-3.5 px-4 py-3.5 text-muted shadow-none", className)}>
      <p data-slot="empty-note">{children}</p>
    </Card>
  );
}

export { EmptyNote };
