import { CircleAlert, Plus } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmButton } from "@/components/ui/confirm-button";

interface Props {
  count: number;
  onAdd: () => void;
  onRemoveAll: () => void;
  error?: "load" | "delete" | null;
}

export function OwnExamsBar({ count, onAdd, onRemoveAll, error }: Props) {
  const { t } = useTranslation();
  return (
    <div className="mb-3.5 flex flex-wrap items-center gap-x-4 gap-y-2">
      <Button variant="ghost" onClick={onAdd}>
        <Plus className="size-5" aria-hidden />
        {t("own.add")}
      </Button>
      {count > 0 && (
        <>
          <span className="text-sm text-muted">{t("own.count", { count })}</span>
          <ConfirmButton
            variant="link"
            className="text-sm"
            label={t("own.removeAll")}
            confirmLabel={t("own.confirmRemoveAll")}
            onConfirm={onRemoveAll}
          />
        </>
      )}
      {error && (
        <Alert size="sm" icon={CircleAlert} className="w-full">
          {t(`own.failed.${error}`)}
        </Alert>
      )}
    </div>
  );
}
