"use client";

import { useAuth, type UserProfile } from "@/components/auth/auth-context";
import { Button } from "@/components/ui/button";
import { Icon } from "@/components/ui/icon";
import { useJob } from "@/lib/client/use-job";
import { DeleteAccount } from "./delete-account";
import { NewCodes } from "./new-codes";
import { Part, Row } from "./part";
import { ViewerName } from "./viewer-name";

/** Who is signed in. */
export function Account({ user }: { user: UserProfile }) {
  const { logout } = useAuth();
  const { isBusy, run } = useJob();
  const at = user.email.lastIndexOf("@");

  return (
    <Part title="Your account">
      <Row
        title={
          <>
            {user.email.slice(0, at)}
            {/* Where a long one goes on in a second line */}
            <wbr />
            {user.email.slice(at)}
          </>
        }
        // The notice at the top of the page can send the email again
        text={
          <span className="flex items-center gap-2">
            <span className={user.isVerified ? "text-text" : "text-warning"}>
              <Icon name={user.isVerified ? "tick" : "warning"} size={16} />
            </span>
            {user.isVerified ? "Confirmed" : "Not confirmed yet"}
          </span>
        }
        action={
          <Button look="second" isBusy={isBusy} onClick={() => run(logout)}>
            Sign out
          </Button>
        }
      />
      <ViewerName current={user.username ?? ""} />
      <NewCodes />
      <DeleteAccount />
    </Part>
  );
}
