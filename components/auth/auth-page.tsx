import type { FormEvent, ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";

interface AuthPageProps {
  title: string;
  text?: ReactNode;
  children?: ReactNode;
  /** Other pages to go to, under the card. */
  links?: ReactNode;
}

/** One step of signing in, on a card of its own. */
export function AuthPage({ title, text, children, links }: AuthPageProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-6 rounded-card bg-surface p-6 md:p-8">
        <div className="flex flex-col gap-2">
          <h1 className="font-bold text-2xl">{title}</h1>
          {text && <p>{text}</p>}
        </div>
        {children}
      </div>
      {links && <div className="flex flex-col items-center">{links}</div>}
    </div>
  );
}

interface AuthFormProps {
  /** On the button. */
  action: string;
  isBusy: boolean;
  problem: string | null;
  onSend: () => void;
  children: ReactNode;
}

/** The boxes of a step, what went wrong with it, and its button. */
export function AuthForm({ action, isBusy, problem, onSend, children }: AuthFormProps) {
  const submit = (event: FormEvent) => {
    event.preventDefault();
    // Enter works in a box also while the button is busy
    if (!isBusy) onSend();
  };
  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-5">
      {children}
      {problem && (
        <Notice icon="warning" isProblem>
          {problem}
        </Notice>
      )}
      <Button type="submit" isWide isBusy={isBusy}>
        {action}
      </Button>
    </form>
  );
}
