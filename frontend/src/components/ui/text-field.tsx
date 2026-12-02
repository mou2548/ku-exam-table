import type { ComponentProps } from "react";
import { Field } from "@/components/ui/field";
import { Input } from "@/components/ui/input";

interface Props extends Omit<ComponentProps<typeof Input>, "onChange"> {
  label: string;
  optional?: string;
  error?: string;
  hint?: string;
  onValueChange: (value: string) => void;
}

function TextField({ label, optional, error, hint, onValueChange, ...props }: Props) {
  return (
    <Field label={label} optional={optional} error={error} hint={hint}>
      {(control) => <Input {...control} autoComplete="off" onChange={(event) => onValueChange(event.target.value)} {...props} />}
    </Field>
  );
}

export { TextField };
