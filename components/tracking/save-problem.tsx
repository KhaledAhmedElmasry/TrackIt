"use client";

import { AlertCircle, X } from "lucide-react";
import { useAuth } from "@/components/auth/auth-context";
import { dismissSaveProblem, useSaveProblem, useSendWaiting } from "@/lib/client/outbox";

/** In the frame of every page: sends the presses that still wait, and says when one was not saved. */
export function SaveProblem() {
  const { user } = useAuth();
  useSendWaiting(user?.id);
  const problem = useSaveProblem();

  return (
    <div role="alert" className="fixed inset-x-4 bottom-24 md:bottom-8 z-50 flex justify-center pointer-events-none">
      {problem && (
        <div className="pointer-events-auto w-full max-w-lg flex items-start gap-3 rounded-[14px] border border-danger/60 bg-plum-raised p-4 shadow-2xl">
          <AlertCircle className="w-5 h-5 shrink-0 text-danger" />
          <p className="flex-1 text-sm font-semibold text-cream">{problem}</p>
          <button
            type="button"
            aria-label="Close this message"
            onClick={dismissSaveProblem}
            className="-m-3 w-11 h-11 shrink-0 flex items-center justify-center text-smoke hover:text-cream"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
