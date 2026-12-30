import Link from "next/link";
import { LISTS } from "@/components/lists/list-order";
import { Icon } from "@/components/ui/icon";
import { Section } from "@/components/ui/page";
import type { HomeSummary } from "@/lib/services/tracking.service";
import { LIST_NAMES } from "@/lib/utils/title-text";

/** The way to each list, with how much is on it: one card in a window, three on a phone. */
export function ListLinks({ counts }: { counts: HomeSummary["counts"] }) {
  return (
    <Section title="My lists">
      <ul className="grid grid-cols-3 gap-2.5 md:raised md:grid-cols-1 md:gap-0 md:divide-y md:divide-line/70 md:rounded-card md:px-6 md:py-2">
        {LISTS.map((list) => (
          <li key={list}>
            <Link
              href={`/lists?tab=${list}`}
              className="group flex h-full min-h-[74px] flex-col items-center justify-center gap-1 rounded-item px-2 py-3 text-center transition-[color,scale] duration-[140ms] hover:text-main active:scale-[0.985] max-md:raised md:min-h-[52px] md:flex-row md:gap-4 md:px-0"
            >
              <span className="text-[13px] md:flex-1 md:text-left md:font-bold md:text-base">{LIST_NAMES[list]}</span>
              <span className="font-bold text-main text-xl max-md:order-first max-md:text-2xl">{counts[list]}</span>
              <span className="max-md:hidden">
                <Icon name="next" size={18} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </Section>
  );
}
