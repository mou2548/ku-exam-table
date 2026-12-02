import { useTranslation } from "react-i18next";
import { Field } from "@/components/ui/field";
import { NativeSelect } from "@/components/ui/native-select";
import { MANUAL_COURSE, type CourseChoice } from "@/lib/own";

interface Props {
  options: CourseChoice[];
  value: string;
  onChange: (key: string) => void;
}

export function CoursePicker({ options, value, onChange }: Props) {
  const { t } = useTranslation();
  return (
    <Field label={t("own.course")}>
      {(control) => (
        <NativeSelect {...control} value={value} onChange={(event) => onChange(event.target.value)}>
          {options.map((choice) => (
            <option key={choice.code} value={choice.code}>
              {choice.code} · {choice.title}
            </option>
          ))}
          <option value={MANUAL_COURSE}>{t("own.anotherExam")}</option>
        </NativeSelect>
      )}
    </Field>
  );
}
