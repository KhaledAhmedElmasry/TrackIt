import type { ReactNode } from "react";
import { Section } from "@/components/ui/page";

/** One part of Settings: its name, and a card with what belongs to it. */
export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Section title={title}>
      <div className="flex flex-1 flex-col items-start gap-5 raised rounded-card px-5 py-5 md:px-6 md:py-6">{children}</div>
    </Section>
  );
}
