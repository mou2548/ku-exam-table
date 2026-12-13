import { Info } from "lucide-react";
import type { ReactNode } from "react";
import { Badge } from "@/components/ui/badge";

function PageHeader({ title, subtitle, tag, children }: { title: string; subtitle: string; tag?: string; children?: ReactNode }) {
  return (
    <div data-slot="page-header" className="mb-3.5 flex items-end justify-between gap-4">
      <div>
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h1 className="text-[26px] font-bold leading-tight tracking-tight">{title}</h1>
          {tag && (
            <Badge tone="neutral" icon={Info}>
              {tag}
            </Badge>
          )}
        </div>
        <p className="mt-0.5 text-muted">{subtitle}</p>
      </div>
      {children}
    </div>
  );
}

export { PageHeader };
