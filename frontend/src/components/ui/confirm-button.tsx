import { useEffect, useState, type ComponentProps } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";

const CONFIRM_MS = 5000;

interface Props extends Omit<ComponentProps<typeof Button>, "onClick" | "children"> {
  label: string;
  confirmLabel: string;
  confirmClassName?: string;
  onConfirm: () => void;
}

export function ConfirmButton({ label, confirmLabel, confirmClassName, onConfirm, className, ...props }: Props) {
  const [confirming, setConfirming] = useState(false);

  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(false), CONFIRM_MS);
    return () => clearTimeout(timer);
  }, [confirming]);

  function press() {
    if (!confirming) return setConfirming(true);
    setConfirming(false);
    onConfirm();
  }

  return (
    <>
      <Button className={cn(className, confirming && confirmClassName)} onClick={press} onBlur={() => setConfirming(false)} {...props}>
        {confirming ? confirmLabel : label}
      </Button>
      <span role="status" className="sr-only">
        {confirming ? confirmLabel : ""}
      </span>
    </>
  );
}
