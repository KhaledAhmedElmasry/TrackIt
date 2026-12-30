import { type ReactNode, useId } from "react";
import { Icon, type IconName } from "./icon";

interface PageProps {
  title: string;
  /** What can be done with the whole page, beside its title. */
  actions?: ReactNode;
  /** In a wide window its title stands beside the search. */
  isBesideSearch?: boolean;
  children: ReactNode;
}

export function Page({ title, actions, isBesideSearch = false, children }: PageProps) {
  return (
    <div className={`flex flex-col gap-6 ${isBesideSearch ? "beside-search" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h1 className="font-bold text-[34px] leading-[1.1] tracking-[-0.8px] wrap-anywhere md:text-[42px]">{title}</h1>
        {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
      </div>
      {children}
    </div>
  );
}

interface SectionProps {
  title: string;
  /** What can be done with the whole part, beside its title. */
  actions?: ReactNode;
  children: ReactNode;
}

/** A part of a page, under its own title. */
export function Section({ title, actions, children }: SectionProps) {
  const id = useId();
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 id={id} className="min-w-0 font-bold text-xl wrap-anywhere">
          {title}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

interface EmptyStateProps {
  icon: IconName;
  title: string;
  text: string;
  /** What to press to fill the page. */
  children?: ReactNode;
}

/** Says what a place will hold when there is nothing in it yet. */
export function EmptyState({ icon, title, text, children }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center raised rounded-card px-6 py-14 text-center">
      <span className="flex size-16 items-center justify-center pressed rounded-panel text-info">
        <Icon name={icon} size={30} />
      </span>
      <p className="mt-6 font-bold text-xl">{title}</p>
      <p className="mt-2 max-w-md text-balance text-info">{text}</p>
      {children && <div className="mt-6">{children}</div>}
    </div>
  );
}

/** While a page has nothing to show yet. */
export function PageLoading() {
  return (
    <div role="status" className="flex justify-center py-20 text-info">
      <Icon name="wait" size={28} />
      <span className="sr-only">Loading</span>
    </div>
  );
}
