import type { ReactNode } from "react";
import { Section } from "@/components/ui/page";

/** One part of Settings: its name, and a card with what belongs to it. */
export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Section title={title}>
      <div className="flex flex-col items-start gap-5 rounded-card bg-surface px-6 py-5">{children}</div>
    </Section>
  );
}
