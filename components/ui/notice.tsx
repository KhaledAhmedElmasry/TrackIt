import type { ReactNode } from "react";
import { Icon, type IconName } from "./icon";

const LOOKS = {
  plain: { line: "border-line", icon: "text-main" },
  /** Something to take care of. */
  warning: { line: "border-warning/60", icon: "text-warning" },
  /** Something went wrong. */
  problem: { line: "border-danger", icon: "text-danger" },
} as const;

interface NoticeProps {
  look?: "plain" | "warning";
  icon?: IconName;
  title?: string;
  children: ReactNode;
  /** What to press about it. */
  action?: ReactNode;
  /** Something went wrong, so a screen reader says it at once. */
  isProblem?: boolean;
}

/** A message in the page: something to do, or something that went wrong. */
export function Notice({ icon, title, children, action, look = "plain", isProblem = false }: NoticeProps) {
  const { line, icon: iconColor } = LOOKS[isProblem ? "problem" : look];
  return (
    <div
      role={isProblem ? "alert" : "status"}
      className={`flex flex-wrap items-center gap-x-4 gap-y-3 rounded-card border ${line} bg-surface px-5 py-4`}
    >
      {icon && (
        <span className={iconColor}>
          <Icon name={icon} />
        </span>
      )}
      <div className="min-w-0 flex-1 basis-60">
        {title && <p className="font-bold">{title}</p>}
        <div className="text-[15px]">{children}</div>
      </div>
      {action}
    </div>
  );
}
