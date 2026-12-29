import { useState } from "react";

type Job = () => Promise<string | null | void>;

/** Does one thing at a time for a button or a form, and keeps the problem that came out of it. */
export function useJob() {
  const [isBusy, setIsBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  /** The job gives back what went wrong, in words. */
  const run = async (job: Job) => {
    setIsBusy(true);
    setProblem(null);
    try {
      setProblem((await job()) ?? null);
    } finally {
      setIsBusy(false);
    }
  };

  return { isBusy, problem, setProblem, run };
}
