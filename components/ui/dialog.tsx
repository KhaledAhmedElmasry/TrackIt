"use client";

import { type ReactNode, useId, useLayoutEffect, useRef } from "react";
import { createPortal } from "react-dom";

interface DialogProps {
  title: string;
  /** It was closed, also with Escape. It has to stop being drawn then. */
  onClose: () => void;
  children: ReactNode;
}

/**
 * A question over the page. It is open for as long as it is drawn. The browser keeps the
 * keyboard inside it, and gives it back to where it was after. It starts on the first
 * button, or on the one with `data-first`.
 */
export function Dialog({ title, onClose, children }: DialogProps) {
  const id = useId();
  const box = useRef<HTMLDialogElement>(null);

  // Closed before React takes it off the page, or the keyboard could not go back
  useLayoutEffect(() => {
    const dialog = box.current;
    dialog?.showModal();
    dialog?.querySelector<HTMLElement>("[data-first]")?.focus();
    return () => dialog?.close();
  }, []);

  return createPortal(
    <dialog
      ref={box}
      aria-labelledby={id}
      onClose={({ currentTarget }) => {
        if (!currentTarget.open) onClose();
      }}
      className="m-auto max-h-[calc(100dvh-32px)] w-[480px] max-w-[calc(100%-32px)] overflow-y-auto glass-thick [--glass-depth:92%] animate-appear rounded-card p-6 text-text backdrop:bg-deep/70 md:p-8"
    >
      <h2 id={id} className="title-box">
        {title}
      </h2>
      {children}
    </dialog>,
    document.body
  );
}
