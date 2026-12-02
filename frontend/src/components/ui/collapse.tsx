import type { ReactNode } from "react";
import { Collapsible, CollapsibleContent } from "@/components/ui/collapsible";

export function Collapse({ open, children, className, id }: { open: boolean; children: ReactNode; className?: string; id?: string }) {
  return (
    <Collapsible open={open}>
      <CollapsibleContent id={id} className={className}>
        {children}
      </CollapsibleContent>
    </Collapsible>
  );
}
