const LARGE =
  "flex min-h-11 flex-1 flex-col items-center justify-center rounded-inner px-3 py-1.5 font-semibold text-text/80 transition-colors duration-[140ms] hover:text-text aria-pressed:raised aria-pressed:text-main md:flex-none md:flex-row md:gap-2.5 md:px-[18px] md:text-[15px]";
/** Words on a phone, and large buttons in a wider window. */
const QUIET_ON_PHONE =
  "min-h-11 px-3 text-[15px] transition-colors first:pl-0 max-md:text-info max-md:aria-pressed:font-bold max-md:aria-pressed:text-main md:rounded-inner md:px-[18px] md:font-semibold md:text-text/80 md:first:pl-[18px] md:hover:text-text md:aria-pressed:raised md:aria-pressed:text-main";

interface ChoiceProps<Value> {
  /** What is chosen here, for a screen reader. */
  label: string;
  options: ReadonlyArray<{ value: Value; label: string; count?: number }>;
  value: Value;
  onChange: (value: Value) => void;
}

const isSame = (value: unknown, other: unknown) => value === other;

/** Large buttons in a row, of which one is chosen. */
export function Choice<Value extends string | null>({
  label,
  options,
  value,
  onChange,
  isQuietOnPhone = false,
}: ChoiceProps<Value> & { isQuietOnPhone?: boolean }) {
  return (
    <div role="group" aria-label={label} className={`flex gap-1 rounded-item md:pressed md:p-[5px] ${isQuietOnPhone ? "" : "max-md:pressed max-md:p-[5px]"}`}>
      {options.map((option) => (
        <button
          key={option.label}
          type="button"
          aria-pressed={isSame(option.value, value)}
          onClick={() => onChange(option.value)}
          className={isQuietOnPhone ? QUIET_ON_PHONE : LARGE}
        >
          <span className={isQuietOnPhone ? "" : "order-2 text-[13px] md:order-none md:text-[15px]"}>{option.label}</span>
          {option.count !== undefined && <span className="text-lg md:text-[13px] md:opacity-80">{option.count}</span>}
        </button>
      ))}
    </div>
  );
}

/** Words in a row, of which one is chosen. For a smaller choice beside a larger one. */
export function QuietChoice<Value extends string | null>({ label, options, value, onChange }: ChoiceProps<Value>) {
  return (
    <div role="group" aria-label={label} className="flex gap-1 md:-mr-3">
      {options.map((option) => (
        <button
          key={option.label}
          type="button"
          aria-pressed={isSame(option.value, value)}
          onClick={() => onChange(option.value)}
          className="min-h-11 px-3 text-[15px] text-info transition-colors first:pl-0 hover:text-text aria-pressed:font-bold aria-pressed:text-main md:first:pl-3"
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
