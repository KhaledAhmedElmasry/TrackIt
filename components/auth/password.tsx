import { Icon } from "@/components/ui/icon";
import { TextBox } from "@/components/ui/text-box";

// The server asks for the same: lib/validations/auth.schema.ts
const RULES = [
  { label: "8 characters or more", isKept: (password: string) => password.length >= 8 },
  { label: "a letter", isKept: (password: string) => /[A-Za-z]/.test(password) },
  { label: "a number", isKept: (password: string) => /[0-9]/.test(password) },
];

export function newPasswordProblem(password: string): string | null {
  if (!password) return "Type a password.";
  if (RULES.every(({ isKept }) => isKept(password))) return null;
  return "Your password needs 8 characters or more, a letter and a number.";
}

export function emailProblem(email: string): string | null {
  if (!email.trim()) return "Type your email address.";
  return /^\S+@\S+\.\S+$/.test(email.trim()) ? null : "This is not an email address.";
}

interface NewPasswordProps {
  label: string;
  value: string;
  onChange: (value: string) => void;
  problem?: string | null;
}

/** A box for a new password, which shows what it still needs. */
export function NewPassword({ label, value, onChange, problem }: NewPasswordProps) {
  return (
    <TextBox
      label={label}
      type="password"
      autoComplete="new-password"
      maxLength={128}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      problem={problem}
      hint={
        <span className="flex flex-wrap gap-x-4 gap-y-1">
          {RULES.map(({ label, isKept }) => (
            <span key={label} data-kept={isKept(value)} className="group inline-flex items-center gap-1.5 data-[kept=true]:text-text">
              <span aria-hidden className="text-main opacity-0 group-data-[kept=true]:opacity-100">
                <Icon name="tick" size={14} />
              </span>
              <span>{label}</span>
              {isKept(value) && <span className="sr-only">, done</span>}
            </span>
          ))}
        </span>
      }
    />
  );
}
