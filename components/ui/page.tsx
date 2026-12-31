import { type ReactNode, useId } from "react";
import { Icon } from "./icon";

interface PageProps {
  title: string;
  /** What can be done with the whole page, beside its title. */
  actions?: ReactNode;
  /** On a phone the buttons at the top stand beside its title. */
  isBesideCorner?: boolean;
  children: ReactNode;
}

export function Page({ title, actions, isBesideCorner = false, children }: PageProps) {
  return (
    <div className="flex flex-col gap-5 md:gap-[26px]">
      <div
        className={`flex min-h-11 flex-wrap items-center justify-between gap-x-6 gap-y-3 ${isBesideCorner ? "max-md:pr-[108px]" : "md:pt-1"}`}
      >
        <h1 className="title-page wrap-anywhere">{title}</h1>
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
    <section aria-labelledby={id} className="flex min-w-0 flex-col gap-3.5 md:gap-[18px]">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
        <h2 id={id} className="min-w-0 title-part wrap-anywhere">
          {title}
        </h2>
        {actions}
      </div>
      {children}
    </section>
  );
}

interface EmptyStateProps {
  title: string;
  text: string;
  /** What to press to fill the page. */
  children?: ReactNode;
}

/** Says what a place will hold when there is nothing in it yet. */
export function EmptyState({ title, text, children }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-start rounded-card px-6 py-8 raised md:px-11 md:py-11">
      <p className="title-box wrap-anywhere">{title}</p>
      <p className="mt-3 max-w-[560px] text-pretty">{text}</p>
      {children && <div className="mt-6">{children}</div>}
    </div>
  );
}

/** While a page has nothing to show yet. */
export function PageLoading() {
  return (
    <div role="status" className="flex justify-center py-20 quiet">
      <Icon name="wait" size={28} />
      <span className="sr-only">Loading</span>
    </div>
  );
}
