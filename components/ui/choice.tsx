interface ChoiceProps<Value> {
  /** What is chosen here, for a screen reader. */
  label: string;
  options: ReadonlyArray<{ value: Value; label: string; count?: number }>;
  value: Value;
  onChange: (value: Value) => void;
}

/** Words in a row that is pressed in, of which one is chosen. */
export function Choice<Value extends string | null>({ label, options, value, onChange }: ChoiceProps<Value>) {
  return (
    <div role="group" aria-label={label} className="flex max-w-full rounded-full p-1 pressed max-md:w-full">
      {options.map((option) => (
        <button
          key={option.label}
          type="button"
          aria-pressed={option.value === value}
          onClick={() => onChange(option.value)}
          className="flex min-h-11 flex-1 items-center justify-center gap-2 rounded-full px-2 font-medium text-sm transition-colors duration-[140ms] hover:not-aria-pressed:bg-text/8 aria-pressed:chosen md:flex-none md:px-[22px] md:text-base"
        >
          {option.label}
          {/* A phone says the number of the chosen one under the row */}
          {option.count !== undefined && <span className="text-mark tabular-nums opacity-80 max-md:hidden">{option.count}</span>}
        </button>
      ))}
    </div>
  );
}
