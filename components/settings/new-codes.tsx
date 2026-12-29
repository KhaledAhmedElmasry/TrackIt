"use client";

import { useState } from "react";
import { RecoveryCodes } from "@/components/auth/recovery-codes";
import { Button } from "@/components/ui/button";
import { ask } from "@/lib/client/ask";
import { Card } from "./card";
import { PasswordDialog } from "./password-dialog";

/** Makes new recovery codes, for a viewer who lost the old ones. */
export function NewCodes() {
  const [isAsking, setIsAsking] = useState(false);
  const [codes, setCodes] = useState<string[] | null>(null);

  const make = async (password: string) => {
    const { problem, data } = await ask<{ recoveryCodes: string[] }>("/api/auth/recovery-codes", {
      body: { password },
      failed: "New codes were not made.",
      noAnswer: "No answer came. Your old codes may not work anymore. Check your connection, and make new ones again.",
    });
    if (problem !== null) return problem;
    // Also when the question was closed meanwhile, because the old codes are gone by now
    setIsAsking(false);
    setCodes(data.recoveryCodes);
  };

  return (
    <Card title="Recovery codes">
      <p className="max-w-2xl">
        With a recovery code you can choose a new password without your email. If yours are lost or used, make ten new ones.
      </p>
      <Button look="second" onClick={() => setIsAsking(true)}>
        Make new codes
      </Button>
      {isAsking && (
        <PasswordDialog
          title="Make new recovery codes?"
          action="Make new codes"
          keep="Keep the old ones"
          onConfirm={make}
          onClose={() => setIsAsking(false)}
        >
          <p>Your old codes stop working. You get ten new ones, and they show only once.</p>
        </PasswordDialog>
      )}
      {codes && <RecoveryCodes codes={codes} onDone={() => setCodes(null)} />}
    </Card>
  );
}
