"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { BRAND } from "@/lib/brand";
import { saveFile } from "@/lib/client/save-file";
import { useOverPage } from "./use-over-page";

const NOTES = {
  copied: "The codes are copied.",
  downloaded: "The codes are downloaded.",
  selected: "The codes could not be copied. They are selected, so you can copy them yourself.",
};

interface RecoveryCodesProps {
  codes: string[];
  /** They are saved, and can go away. */
  onDone: () => void;
}

/**
 * New recovery codes, over the page. They are shown only this once, so leaving in any way
 * asks first, until they were copied or downloaded, or the viewer says that they are saved.
 */
export function RecoveryCodes({ codes, onDone }: RecoveryCodesProps) {
  const list = useRef<HTMLUListElement>(null);
  const [note, setNote] = useState<keyof typeof NOTES | null>(null);
  const [isSaved, setIsSaved] = useState(false);
  const [isAsking, setIsAsking] = useState(false);

  const askOr = (leave: () => void) => (isSaved ? leave() : setIsAsking(true));
  const leave = useOverPage({
    isUnsaved: !isSaved,
    onBack: () => {
      askOr(onDone);
      return isSaved;
    },
  });
  const close = () => askOr(() => leave(onDone));

  const text = [
    `Recovery codes for ${BRAND.name}`,
    "With one of them you can choose a new password. Each code works once.",
    "",
    ...codes,
  ].join("\n");

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setIsSaved(true);
      setNote("copied");
    } catch {
      if (list.current) window.getSelection()?.selectAllChildren(list.current);
      setNote("selected");
    }
  };
  const download = () => {
    saveFile(`${BRAND.name.toLowerCase()}-recovery-codes.txt`, new Blob([text], { type: "text/plain" }));
    setIsSaved(true);
    setNote("downloaded");
  };

  if (isAsking) {
    return (
      <Dialog key="question" title="Did you save your codes?" onClose={() => setIsAsking(false)}>
        <p className="mt-3">
          They are not shown again. If you forget your password and can&apos;t open your email, they are the only way back in.
        </p>
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <Button look="second" onClick={() => leave(onDone)}>
            I saved them
          </Button>
          <Button data-first onClick={() => setIsAsking(false)}>
            Go back
          </Button>
        </div>
      </Dialog>
    );
  }

  return (
    <Dialog key="codes" title="Your recovery codes" onClose={close}>
      <p className="mt-3">
        If you forget your password, you can choose a new one with any of these codes. Each works once. They show only now, so
        save them in a safe place.
      </p>
      <ul
        ref={list}
        className="mt-5 grid grid-cols-1 gap-x-6 gap-y-0.5 rounded-item border border-line bg-raised px-5 py-3 tabular-nums select-text min-[400px]:grid-cols-2 min-[400px]:gap-y-2 min-[400px]:py-4"
      >
        {codes.map((code) => (
          <li key={code}>{code}</li>
        ))}
      </ul>
      <p role="status" className="mt-3 min-h-6 text-[15px]">
        {note && NOTES[note]}
      </p>
      <div className="mt-3 flex flex-wrap justify-end gap-3">
        <Button look="second" onClick={copy}>
          Copy
        </Button>
        <Button look="second" onClick={download}>
          Download
        </Button>
        <Button onClick={close}>Done</Button>
      </div>
    </Dialog>
  );
}
