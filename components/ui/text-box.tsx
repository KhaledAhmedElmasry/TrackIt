import { type ComponentProps, type ReactNode, useId } from "react";

type TextBoxProps = Omit<ComponentProps<"input">, "className" | "id"> & {
  label: string;
  /** Under the box, such as a rule for what to type. */
  hint?: ReactNode;
  /** What is wrong with what was typed. */
  problem?: string | null;
};

/** A box to type one line in, with its name above it. */
export function TextBox({ label, hint, problem, ...props }: TextBoxProps) {
  const id = useId();
  const about = [hint && `${id}hint`, problem && `${id}problem`].filter(Boolean).join(" ");

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-bold text-[15px]">
        {label}
      </label>
      <input
        {...props}
        id={id}
        aria-describedby={about || undefined}
        aria-invalid={problem ? true : undefined}
        // At least 16 pixels, or an iPhone zooms in when it is pressed
        className="pressed h-[46px] w-full rounded-control border border-line px-4 text-base text-text placeholder:text-text/70 aria-invalid:border-danger"
      />
      {hint && (
        <p id={`${id}hint`} className="text-info text-sm">
          {hint}
        </p>
      )}
      {problem && (
        <p id={`${id}problem`} role="alert" className="font-bold text-sm">
          {problem}
        </p>
      )}
    </div>
  );
}
