"use client";

import { useState } from "react";
import { useAuth } from "@/components/auth/auth-context";
import { SignInFirst } from "@/components/auth/sign-in-first";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { LoadProblem } from "@/components/ui/load-problem";
import { Notice } from "@/components/ui/notice";
import { EmptyState, Page, PageLoading } from "@/components/ui/page";
import { NotificationRow } from "./notification-row";
import { useNotifications } from "./use-notifications";

const TITLE = "Notifications";

export function Notifications() {
  const { user, isLoading: isSigningIn } = useAuth();
  const { inbox, problem, isUnsaved, refresh, markRead, markAllRead, remove, removeAll } = useNotifications();
  /** The ones that are ticked, or null when nothing is being selected. */
  const [ticked, setTicked] = useState<ReadonlySet<string> | null>(null);
  const [isAsking, setIsAsking] = useState(false);

  if (!inbox) {
    return (
      <Page title={TITLE}>
        {!user && !isSigningIn ? (
          <SignInFirst icon="bell" text="New episodes of your series are announced here." />
        ) : problem ? (
          <LoadProblem onRetry={() => void refresh()}>{problem}</LoadProblem>
        ) : (
          <PageLoading />
        )}
      </Page>
    );
  }

  const { notifications, unreadCount } = inbox;
  const isEmpty = notifications.length === 0;
  const chosen = notifications.map(({ _id }) => _id).filter((id) => ticked?.has(id));
  const areAllChosen = chosen.length === notifications.length;
  const tick = (id: string) =>
    setTicked((before) => {
      const after = new Set(before);
      if (!after.delete(id)) after.add(id);
      return after;
    });

  const deleteChosen = () => {
    if (areAllChosen) return setIsAsking(true);
    remove(chosen);
    setTicked(null);
  };

  const actions = ticked ? (
    <>
      <Button look="second" onClick={() => setTicked(new Set(areAllChosen ? [] : notifications.map(({ _id }) => _id)))}>
        {areAllChosen ? "Select none" : "Select all"}
      </Button>
      <Button look="danger" disabled={chosen.length === 0} onClick={deleteChosen}>
        {areAllChosen ? "Delete all" : `Delete ${chosen.length || ""}`.trim()}
      </Button>
      <Button look="second" onClick={() => setTicked(null)}>
        Cancel
      </Button>
    </>
  ) : (
    <>
      {unreadCount > 0 && (
        <Button look="second" icon="tick" onClick={markAllRead}>
          Mark all as read
        </Button>
      )}
      <Button look="second" onClick={() => setTicked(new Set())}>
        Select
      </Button>
    </>
  );

  return (
    <Page title={TITLE} actions={!isEmpty && actions}>
      {isUnsaved && (
        <Notice isProblem icon="warning">
          The last change could not be saved. Check your connection and try again.
        </Notice>
      )}
      {isEmpty ? (
        <EmptyState icon="bell" title="Nothing new" text="New episodes of the series you are notified about show up here." />
      ) : (
        <ul className="flex flex-col gap-2.5">
          {notifications.map((one) => (
            <NotificationRow
              key={one._id}
              notification={one}
              isTicked={ticked && ticked.has(one._id)}
              onTick={() => tick(one._id)}
              onOpen={() => markRead(one._id)}
              onDelete={() => remove([one._id])}
            />
          ))}
        </ul>
      )}
      {isAsking && (
        <Dialog title="Delete all notifications?" onClose={() => setIsAsking(false)}>
          <p className="mt-3">Older ones that are not in this list are deleted too. They can not be brought back.</p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button look="second" onClick={() => setIsAsking(false)}>
              Keep them
            </Button>
            <Button
              look="danger"
              onClick={() => {
                removeAll();
                setIsAsking(false);
                setTicked(null);
              }}
            >
              Delete all
            </Button>
          </div>
        </Dialog>
      )}
    </Page>
  );
}
