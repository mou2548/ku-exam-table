import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { Disclosure, DisclosureContent, DisclosureTrigger } from "@/components/ui/disclosure";

interface Props {
  count: number;
  open: boolean;
  collapsible: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}

export function EarlierDays({ count, open, collapsible, onOpenChange, children }: Props) {
  const { t } = useTranslation();
  if (count === 0) return null;
  return (
    <Disclosure open={open} onOpenChange={onOpenChange}>
      {collapsible && (
        <DisclosureTrigger variant="ghost" className="mb-3.5 w-full">
          {open ? t("exams.hideEarlier") : t("exams.showEarlier", { count })}
        </DisclosureTrigger>
      )}
      <DisclosureContent>{children}</DisclosureContent>
    </Disclosure>
  );
}
