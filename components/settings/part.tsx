import { type ReactNode, type Ref, useId } from "react";

/** All of Settings is one block, and thin lines split its parts. */
export const Block = ({ children }: { children: ReactNode }) => <div className="rounded-card raised">{children}</div>;

/** A part of the block: its name at the left, and its rows beside it. In a narrow window they are under it. */
export function Part({ title, children }: { title: string; children: ReactNode }) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      className="grid grid-cols-[minmax(0,1fr)] gap-x-10 gap-y-4 border-t border-line/70 px-[18px] py-6 first:border-t-0 md:px-7 md:py-[26px] xl:grid-cols-[230px_minmax(0,1fr)]"
    >
      <h2 id={id} className="title-part">
        {title}
      </h2>
      <div className="flex min-w-0 flex-col gap-[22px]">{children}</div>
    </section>
  );
}

interface RowProps {
  title: ReactNode;
  /** What it is set to, or what it is for. */
  text?: ReactNode;
  /** What can be done with it. All of them end on the same line at the right. */
  action?: ReactNode;
  /** Whatever needs the whole width, such as a box to type in. */
  children?: ReactNode;
  ref?: Ref<HTMLElement>;
}

/** One thing that can be looked up or changed. */
export function Row({ title, text, action, children, ref }: RowProps) {
  const id = useId();
  return (
    <section ref={ref} tabIndex={-1} aria-labelledby={id} className="outline-none">
      <div className="flex items-center gap-3.5 md:gap-8">
        <div className="min-w-0 flex-1">
          <h3 id={id} className="font-bold wrap-anywhere">
            {title}
          </h3>
          {text && <div className="mt-1 max-w-[560px] quiet text-sm text-pretty wrap-anywhere">{text}</div>}
        </div>
        {action && (
          <div
            data-action
            // A phone has what is needed rarely under the button, so that the words keep their room
            className="flex shrink-0 items-center justify-end [--button-height:44px] whitespace-nowrap [--button-side:8px] [--button-width:112px] max-md:w-(--button-width) max-md:flex-col-reverse md:gap-8 md:[--button-height:42px] md:[--button-width:164px] lg:[--button-width:192px]"
          >
            {action}
          </div>
        )}
      </div>
      {/* An empty line that waits for news takes no room */}
      {children && <div className="flex flex-col items-start gap-5 has-[>:not(:empty)]:mt-4">{children}</div>}
    </section>
  );
}

interface WordsProps {
  children: string;
  /** What a phone shows of it, where the name of the row says the rest. */
  short: string;
}

/** The words on a button of a row. A screen reader always says all of them. */
export const Words = ({ children, short }: WordsProps) => (
  <>
    <span className="max-md:sr-only">{children}</span>
    <span aria-hidden className="md:hidden">
      {short}
    </span>
  </>
);
