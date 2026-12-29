import Link from "next/link";
import { Icon } from "@/components/ui/icon";
import { timeAgo } from "@/lib/utils/dates";
import type { Notification } from "./use-notifications";

interface NotificationRowProps {
  notification: Notification;
  /** Null while nothing is being selected. */
  isTicked: boolean | null;
  onTick: () => void;
  /** It was read, by opening what it is about. */
  onOpen: () => void;
  onDelete: () => void;
}

/** Reaches over the whole row. The button to delete lies above it. */
const WHOLE_ROW = "text-left after:absolute after:inset-0 after:rounded-item";

export function NotificationRow({ notification, isTicked, onTick, onOpen, onDelete }: NotificationRowProps) {
  const { title, message, link, type, read, createdAt } = notification;
  const isSelecting = isTicked !== null;

  return (
    <li
      className={`group relative flex items-center gap-4 rounded-item border bg-surface py-3 pr-2 pl-4 ${
        isTicked ? "border-main" : "border-transparent"
      }`}
    >
      {isSelecting ? (
        <span
          className={`flex size-[30px] shrink-0 items-center justify-center rounded-full border-2 ${
            isTicked ? "border-main bg-main text-deep" : "border-muted"
          }`}
        >
          {isTicked && <Icon name="tick" size={20} />}
        </span>
      ) : (
        <span className={read ? "text-muted" : "text-main"}>
          <Icon name={type === "new_episode" ? "series" : "bell"} />
        </span>
      )}

      <div className="min-w-0 flex-1">
        <p dir="auto" className="text-left font-bold wrap-anywhere">
          {isSelecting ? (
            <label className={`${WHOLE_ROW} has-focus-visible:after:outline-2 has-focus-visible:after:outline-main`}>
              <input type="checkbox" checked={isTicked} onChange={onTick} className="sr-only" />
              {title}
            </label>
          ) : link ? (
            <Link href={link} onClick={onOpen} className={`${WHOLE_ROW} transition-colors group-hover:text-main`}>
              {title}
            </Link>
          ) : read ? (
            title
          ) : (
            <button type="button" onClick={onOpen} title="Mark as read" className={WHOLE_ROW}>
              {title}
            </button>
          )}
        </p>
        <p dir="auto" className="mt-0.5 text-left text-[15px] wrap-anywhere">
          {message}
        </p>
        <p className="mt-0.5 flex gap-3 text-info text-sm">
          <time dateTime={createdAt}>{timeAgo(createdAt)}</time>
          {!read && <span className="font-bold text-main">New</span>}
        </p>
      </div>

      {!isSelecting && (
        <button
          type="button"
          aria-label={`Delete ${title}`}
          title="Delete"
          onClick={onDelete}
          className="relative z-10 flex size-11 shrink-0 items-center justify-center rounded-control text-info transition-colors hover:bg-raised hover:text-text"
        >
          <Icon name="close" size={20} />
        </button>
      )}
    </li>
  );
}
