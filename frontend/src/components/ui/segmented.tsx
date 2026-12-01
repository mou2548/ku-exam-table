import { cn } from "@/lib/cn";

interface Option<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  value: T;
  options: Option<T>[];
  onChange: (value: T) => void;
  label: string;
  className?: string;
}

export function Segmented<T extends string>({ value, options, onChange, label, className }: Props<T>) {
  const index = Math.max(0, options.findIndex((option) => option.value === value));
  return (
    <div
      role="group"
      aria-label={label}
      className={cn("relative inline-grid grid-flow-col auto-cols-fr rounded-[10px] border border-line bg-surface-2 p-0.5", className)}
    >
      <span
        aria-hidden
        className="slide absolute inset-y-0.5 left-0.5 rounded-[8px] bg-accent-tint shadow-[inset_0_0_0_1px_var(--line-strong)]"
        style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${index * 100}%)` }}
      />
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className="press relative z-10 min-h-11 rounded-[8px] px-5 font-medium text-muted transition-colors duration-200 aria-pressed:font-bold aria-pressed:text-ink"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
