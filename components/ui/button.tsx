import type { ComponentProps } from "react";
import Link from "next/link";
import { Icon, type IconName } from "./icon";

type Look = "main" | "second" | "quiet" | "danger";

const SHAPE =
  "inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-control text-center font-bold transition-colors disabled:opacity-60";

const LOOKS: Record<Look, string> = {
  main: "bg-main px-5 md:px-6 text-deep not-disabled:hover:bg-text",
  second: "bg-raised px-5 md:px-6 text-text not-disabled:hover:bg-line",
  // Only words, for what is pressed less often
  quiet: "-mx-1 px-1 text-info not-disabled:hover:text-text",
  // For what deletes something
  danger: "border border-danger px-5 md:px-6 text-text not-disabled:hover:bg-danger/15",
};

interface LookProps {
  look?: Look;
  icon?: IconName;
  /** As wide as the place it is in. */
  isWide?: boolean;
}

const classOf = ({ look = "main", isWide }: LookProps) => `${SHAPE} ${LOOKS[look]} ${isWide ? "w-full" : ""}`;

type ButtonProps = Omit<ComponentProps<"button">, "className"> &
  LookProps & {
    /** Something is being done. It can not be pressed again until that ends. */
    isBusy?: boolean;
  };

export function Button({ look, icon, isWide, isBusy = false, disabled, children, ...props }: ButtonProps) {
  const shown = isBusy ? "wait" : icon;
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || isBusy}
      aria-busy={isBusy || undefined}
      className={classOf({ look, isWide })}
    >
      {shown && <Icon name={shown} size={18} />}
      {children}
    </button>
  );
}

type ButtonLinkProps = Omit<ComponentProps<typeof Link>, "className"> & LookProps;

/** Looks like a button, and opens a page. */
export function ButtonLink({ look, icon, isWide, children, ...props }: ButtonLinkProps) {
  return (
    <Link {...props} className={classOf({ look, isWide })}>
      {icon && <Icon name={icon} size={18} />}
      {children}
    </Link>
  );
}
