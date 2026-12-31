"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import { ask } from "@/lib/client/ask";
import { clearCache } from "@/lib/client/cache";
import { Row } from "./card";
import { PasswordDialog } from "./password-dialog";

export function DeleteAccount() {
  const router = useRouter();
  const [isAsking, setIsAsking] = useState(false);

  const remove = async (password: string) => {
    const { problem } = await ask("/api/auth/delete-account", {
      method: "DELETE",
      body: { password },
      failed: "Your account was not deleted.",
      noAnswer: "No answer came, so it is not sure that your account is deleted. Check your connection and try again.",
    });
    if (problem) return problem;
    setIsAsking(false);
    // Also what was kept for no connection, or the next person here could read it
    if ("caches" in window) await caches.keys().then((names) => Promise.all(names.map((name) => caches.delete(name))));
    clearCache();
    router.replace("/signup");
    router.refresh();
  };

  return (
    <Row
      title="Delete account"
      text="This deletes your account, your lists, your ratings and everything you marked. It can't be undone."
      actions={
        <Button look="danger" onClick={() => setIsAsking(true)}>
          Delete account
        </Button>
      }
    >
      {isAsking && (
        <PasswordDialog
          title="Delete your account?"
          action="Delete for good"
          keep="Keep my account"
          look="danger"
          onConfirm={remove}
          onClose={() => setIsAsking(false)}
        >
          <p>Everything in it is deleted, and nobody can bring it back. To keep a copy of your lists, export them first.</p>
        </PasswordDialog>
      )}
    </Row>
  );
}
