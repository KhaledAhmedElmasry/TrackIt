"use client";

import { useAuth } from "@/components/auth/auth-context";
import { Icon } from "@/components/ui/icon";
import { dismissSaveProblem, useSaveProblem, useSendWaiting } from "@/lib/client/outbox";

/** In the frame of every page: sends the presses that still wait, and says when one was not saved. */
export function SaveProblem() {
  const { user } = useAuth();
  useSendWaiting(user?.id);
  const problem = useSaveProblem();

  return (
    <div
      role="alert"
      className="pointer-events-none fixed inset-x-4 bottom-28 z-30 flex justify-center md:bottom-8 md:left-[270px]"
    >
      {problem && (
        <div className="pointer-events-auto flex w-full animate-rise max-w-lg items-start gap-3 rounded-card border border-danger p-4 glass-thick [--glass-depth:92%]">
          <span className="text-danger">
            <Icon name="warning" />
          </span>
          <p className="flex-1">{problem}</p>
          <button
            type="button"
            aria-label="Close this message"
            onClick={dismissSaveProblem}
            className="presses -m-3 flex size-11 shrink-0 items-center justify-center rounded-control"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      )}
    </div>
  );
}
