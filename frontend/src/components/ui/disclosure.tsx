import type { ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";

function Disclosure(props: ComponentProps<typeof Collapsible>) {
  return <Collapsible data-slot="disclosure" {...props} />;
}

function DisclosureTrigger(props: ComponentProps<typeof Button>) {
  return (
    <CollapsibleTrigger asChild>
      <Button {...props} />
    </CollapsibleTrigger>
  );
}

const DisclosureContent = CollapsibleContent;

export { Disclosure, DisclosureContent, DisclosureTrigger };
