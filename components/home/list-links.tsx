import Link from "next/link";
import { LISTS } from "@/components/lists/list-order";
import { Icon } from "@/components/ui/icon";
import { Section } from "@/components/ui/page";
import type { HomeSummary } from "@/lib/services/tracking.service";
import { LIST_NAMES } from "@/lib/utils/title-text";

/** The way to each list, with how much is on it. */
export function ListLinks({ counts }: { counts: HomeSummary["counts"] }) {
  return (
    <Section title="My lists">
      <ul className="grid grid-cols-3 gap-2.5 md:grid-cols-1">
        {LISTS.map((list) => (
          <li key={list}>
            <Link
              href={`/lists?tab=${list}`}
              className="flex h-full min-h-[74px] flex-col items-center justify-center gap-1 rounded-item bg-surface px-2 py-3 text-center transition-colors hover:bg-raised md:flex-row md:gap-4 md:px-6"
            >
              <span className="text-[13px] md:flex-1 md:text-left md:font-bold md:text-base">{LIST_NAMES[list]}</span>
              <span className="font-bold text-2xl text-main max-md:order-first">{counts[list]}</span>
              <span className="text-muted max-md:hidden">
                <Icon name="next" size={18} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
