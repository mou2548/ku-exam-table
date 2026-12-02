import type { ReactNode } from "react";

function PageHeader({ title, subtitle, children }: { title: string; subtitle: string; children?: ReactNode }) {
  return (
    <div data-slot="page-header" className="mb-3.5 flex items-end justify-between gap-4">
      <div>
        <h1 className="text-[26px] font-bold leading-tight tracking-tight">{title}</h1>
        <p className="mt-0.5 text-muted">{subtitle}</p>
      </div>
      {children}
    </div>
  );
}

export { PageHeader };
