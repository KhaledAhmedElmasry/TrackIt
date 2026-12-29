"use client";

import { type FormEvent, type ReactNode, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { TextBox } from "@/components/ui/text-box";
import { useJob } from "@/lib/client/use-job";

interface PasswordDialogProps {
  title: string;
  /** What happens then. */
  children: ReactNode;
  action: string;
  keep: string;
  look?: "main" | "danger";
  /** Does it, and gives back what went wrong in words. */
  onConfirm: (password: string) => Promise<string | null | void>;
  onClose: () => void;
}

/** Asks for the password before something that can not be taken back. */
export function PasswordDialog({ title, children, action, keep, look = "main", onConfirm, onClose }: PasswordDialogProps) {
  const { isBusy, problem, setProblem, run } = useJob();
  const [password, setPassword] = useState("");

  const confirm = (event: FormEvent) => {
    event.preventDefault();
    if (isBusy) return;
    if (!password) return setProblem("Type your password.");
    void run(() => onConfirm(password));
  };

  return (
    <Dialog title={title} onClose={onClose}>
      <div className="mt-3">{children}</div>
      <form onSubmit={confirm} noValidate className="mt-5 flex flex-col gap-6">
        <TextBox
          label="Your password"
          type="password"
          autoComplete="current-password"
          maxLength={128}
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          problem={problem}
        />
        <div className="flex flex-wrap justify-end gap-3">
          <Button look="second" onClick={onClose}>
            {keep}
          </Button>
          <Button type="submit" look={look} isBusy={isBusy}>
            {action}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
