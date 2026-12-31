"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { apiErrorMessage } from "@/lib/client/api-error";
import { useAuth } from "./auth-context";

type Mail = "ready" | "sending" | "sent" | { problem: string };

/** Asks a new viewer to confirm their email, until they did. */
export function UnverifiedNotice() {
  const { user } = useAuth();
  const [mail, setMail] = useState<Mail>("ready");
  if (!user || user.isVerified) return null;

  const send = async () => {
    setMail("sending");
    try {
      const response = await fetch("/api/auth/resend-verification", { method: "POST" });
      const json = await response.json().catch(() => null);
      setMail(response.ok ? "sent" : { problem: apiErrorMessage(json, "The email was not sent. Please try again.") });
    } catch {
      setMail({ problem: "The email was not sent. Check your connection." });
    }
  };

  return (
    <Notice
      icon="mail"
      look="warning"
      title="Confirm your email"
      action={
        mail !== "sent" && (
          <Button look="second" isBusy={mail === "sending"} onClick={send}>
            Send the email again
          </Button>
        )
      }
    >
      {mail === "sent"
        ? "A new email is on its way. Look in your spam folder too."
        : "An account that is not confirmed is deleted 7 days after sign-up. You also need it to get a new password by email."}
      {typeof mail === "object" && <strong className="block">{mail.problem}</strong>}
    </Notice>
  );
}
