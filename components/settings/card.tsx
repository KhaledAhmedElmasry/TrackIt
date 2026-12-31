import { type ReactNode, type Ref, useId } from "react";
import { Section } from "@/components/ui/page";

export const Box = ({ children }: { children: ReactNode }) => (
  <div className="flex flex-col divide-y divide-line/80 rounded-card px-5 py-1 raised md:px-6">{children}</div>
);

/** One part of Settings: its name, and a box with its rows. */
export function Card({ title, children }: { title: string; children: ReactNode }) {
  return (
    <Section title={title}>
      <Box>{children}</Box>
    </Section>
  );
}

interface RowProps {
  title: string;
  /** What it is, under its name. */
  text?: ReactNode;
  /** The buttons, beside the words where there is room. */
  actions?: ReactNode;
  /** Whatever needs the whole width, such as a box to type in. */
  children?: ReactNode;
  ref?: Ref<HTMLElement>;
}

/** One thing that can be looked up or changed. */
export function Row({ title, text, actions, children, ref }: RowProps) {
  const id = useId();
  return (
    <section
      ref={ref}
      tabIndex={-1}
      aria-labelledby={id}
      className="flex min-h-[78px] flex-wrap items-center gap-x-6 gap-y-3.5 py-4 outline-none"
    >
      <div className="min-w-0 flex-1 basis-[190px]">
        <h3 id={id} className="font-bold wrap-anywhere">
          {title}
        </h3>
        {text && <div className="mt-0.5 max-w-[560px] quiet text-sm">{text}</div>}
      </div>
      {actions && <div className="flex flex-wrap gap-3">{actions}</div>}
      {children && <div className="flex basis-full flex-col items-start gap-5 empty:hidden">{children}</div>}
    </section>
  );
}
