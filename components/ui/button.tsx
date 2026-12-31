import type { ComponentProps } from "react";
import Link from "next/link";
import { Icon, type IconName } from "./icon";

type Look = "main" | "second" | "glass" | "quiet" | "danger";

const SHAPE =
  "inline-flex min-h-[46px] items-center justify-center gap-2.5 rounded-full text-center font-bold transition-[color,filter,scale] duration-[140ms] not-disabled:active:scale-96 disabled:opacity-60";

const LOOKS: Record<Look, string> = {
  main: "raised-main text-deep not-disabled:hover:brightness-110",
  second: "raised px-5 text-text not-disabled:hover:brightness-125",
  // The same on a big picture
  glass: "glass text-text not-disabled:hover:brightness-125",
  // Only words, for what is pressed less often
  quiet: "-mx-1 px-1 quiet not-disabled:hover:text-text",
  // For what deletes something
  danger: "border border-danger px-5 text-text not-disabled:hover:bg-danger/15",
};

/** Higher there. Two of them fit beside each other on a phone. */
const ON_PICTURE = "h-12 px-[15px] md:h-[50px] md:px-[26px]";

interface LookProps {
  look?: Look;
  icon?: IconName;
  /** As wide as the place it is in. */
  isWide?: boolean;
  /** Higher, as the glass ones beside it. */
  isOnPicture?: boolean;
}

const classOf = ({ look = "main", isWide, isOnPicture }: LookProps) =>
  `${SHAPE} ${LOOKS[look]} ${isWide ? "w-full" : ""} ${isOnPicture || look === "glass" ? ON_PICTURE : look === "main" ? "px-6" : ""}`;

type ButtonProps = Omit<ComponentProps<"button">, "className"> &
  LookProps & {
    /** Something is being done. It can not be pressed again until that ends. */
    isBusy?: boolean;
  };

export function Button({ look, icon, isWide, isOnPicture, isBusy = false, disabled, children, ...props }: ButtonProps) {
  const shown = isBusy ? "wait" : icon;
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || isBusy}
      aria-busy={isBusy || undefined}
      className={classOf({ look, isWide, isOnPicture })}
    >
      {shown && <Icon name={shown} size={18} />}
      {children}
    </button>
  );
}

type ButtonLinkProps = Omit<ComponentProps<typeof Link>, "className"> & LookProps;

/** Looks like a button, and opens a page. */
export function ButtonLink({ look, icon, isWide, isOnPicture, children, ...props }: ButtonLinkProps) {
  return (
    <Link {...props} className={classOf({ look, isWide, isOnPicture })}>
      {icon && <Icon name={icon} size={18} />}
      {children}
    </Link>
  );
}
