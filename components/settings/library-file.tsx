"use client";

import { useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { BRAND } from "@/lib/brand";
import { apiErrorMessage } from "@/lib/client/api-error";
import { ask } from "@/lib/client/ask";
import { saveFile } from "@/lib/client/save-file";
import { useJob } from "@/lib/client/use-job";
import { Card } from "./card";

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
export function LibraryFile() {
  const picker = useRef<HTMLInputElement>(null);
  const exporting = useJob();
  const importing = useJob();
  const [result, setResult] = useState<string | null>(null);

  const download = () => {
    setResult(null);
    void exporting.run(async () => {
      try {
        const response = await fetch("/api/user/export");
        if (!response.ok) {
          return apiErrorMessage(await response.json().catch(() => null), "Your library was not downloaded. Please try again.");
        }
        const name = /filename="([^"]+)"/.exec(response.headers.get("Content-Disposition") ?? "")?.[1];
        saveFile(name ?? `${BRAND.name.toLowerCase()}-export.json`, await response.blob());
        setResult("Your library is downloaded.");
      } catch {
        return "Your library was not downloaded. Check your connection and try again.";
      }
    });
  };

  const bringBack = (file: File) => {
    setResult(null);
    void importing.run(async () => {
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

  const problem = exporting.problem ?? importing.problem;
  const isBusy = exporting.isBusy || importing.isBusy;
  return (
    <Card title="Your library as a file">
      <p className="max-w-2xl">
        Export saves your lists, ratings and marks in one file. Import adds a file like that to what is here, and takes nothing
        away.
      </p>
      <div className="flex flex-wrap gap-3">
        <Button look="second" isBusy={exporting.isBusy} disabled={isBusy} onClick={download}>
          Export
        </Button>
        <Button look="second" isBusy={importing.isBusy} disabled={isBusy} onClick={() => picker.current?.click()}>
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
      </div>
      {problem && (
        <Notice icon="warning" isProblem>
          {problem}
        </Notice>
      )}
      <p role="status" className="empty:hidden">
        {!problem && result}
      </p>
    </Card>
  );
}
