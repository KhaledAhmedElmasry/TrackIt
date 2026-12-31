"use client";

import { type ReactNode, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { BRAND } from "@/lib/brand";
import { apiErrorMessage } from "@/lib/client/api-error";
import { ask } from "@/lib/client/ask";
import { saveFile } from "@/lib/client/save-file";
import { useJob } from "@/lib/client/use-job";
import { Part, Row } from "./part";

const NOT_OURS = "This file can't be read. Choose one that was exported here.";

interface Imported {
  createdCount: number;
  mergedCount: number;
}

function wordsFor({ createdCount, mergedCount }: Imported): string {
  const parts = [];
  if (createdCount) parts.push(createdCount === 1 ? "1 title is new." : `${createdCount} titles are new.`);
  if (mergedCount === 1) parts.push("1 title was here already, and its marks are joined.");
  if (mergedCount > 1) parts.push(`${mergedCount} titles were here already, and their marks are joined.`);
  return parts.join(" ") || "There are no titles in this file.";
}

/** Everything the viewer marked, as a file to keep or to bring back. */
export function Library() {
  return (
    <Part title="Your library">
      <Export />
      <Import />
    </Part>
  );
}

function Export() {
  const { isBusy, problem, run } = useJob();
  const [isSaved, setIsSaved] = useState(false);

  const download = () => {
    setIsSaved(false);
    void run(async () => {
      try {
        const response = await fetch("/api/user/export");
        if (!response.ok) {
          return apiErrorMessage(await response.json().catch(() => null), "Your library was not downloaded. Please try again.");
        }
        const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1];
        saveFile(name ?? `${BRAND.name.toLowerCase()}-export.json`, await response.blob());
        setIsSaved(true);
      } catch {
        return "Your library was not downloaded. Check your connection and try again.";
      }
    });
  };

  return (
    <Row
      title="Save a copy"
      text="Your lists, ratings and marks, in one file."
      action={
        <Button look="second" isBusy={isBusy} onClick={download}>
          Export
        </Button>
      }
    >
      <Result problem={problem}>{isSaved && "Your library is downloaded."}</Result>
    </Row>
  );
}

function Import() {
  const picker = useRef<HTMLInputElement>(null);
  const { isBusy, problem, run } = useJob();
  const [result, setResult] = useState<string | null>(null);

  const bringBack = (file: File) => {
    setResult(null);
    void run(async () => {
      let library: object;
      try {
        library = JSON.parse(await file.text());
      } catch {
        return NOT_OURS;
      }
      const { problem, data } = await ask<Imported>("/api/user/import", { body: library, failed: "The file was not imported." });
      if (problem !== null) return problem;
      setResult(wordsFor(data));
    });
  };

  return (
    <Row
      title="Bring a copy back"
      text="It is added to what is here, and nothing is taken away."
      action={
        <>
          <Button look="second" isBusy={isBusy} onClick={() => picker.current?.click()}>
            Import
          </Button>
          <input
            ref={picker}
            type="file"
            accept=".json,application/json"
            hidden
            onChange={({ target }) => {
              const file = target.files?.[0];
              if (file) bringBack(file);
              // So the same file can be chosen again
              target.value = "";
            }}
          />
        </>
      }
    >
      <Result problem={problem}>{result}</Result>
    </Row>
  );
}

/** What came of it. */
const Result = ({ problem, children }: { problem: string | null; children: ReactNode }) => (
  <>
    {problem && (
      <Notice icon="warning" isProblem>
        {problem}
      </Notice>
    )}
    <p role="status" className="text-sm empty:hidden">
      {!problem && children}
    </p>
  </>
);
