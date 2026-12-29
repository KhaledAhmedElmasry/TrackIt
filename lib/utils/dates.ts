/**
 * Dates in Words
 *
 * A day such as "2027-01-02" is the same day everywhere, so it is never shifted by the
 * time zone of the viewer.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

const MINUTE = 60_000;
const DAY = 24 * 60 * MINUTE;
const HALF_A_YEAR = 182 * DAY;

const partsOf = (day: string) => day.split("-").map(Number);
const monthDay = (month: number, day: number) => `${MONTHS[month]} ${day}`;

/** "2027-01-02" as "Jan 2", with the year when nobody would guess it. */
export function shortDate(day: string, now = new Date()): string {
  const [year, month, date] = partsOf(day);
  const isNear = Math.abs(Date.UTC(year, month - 1, date) - now.getTime()) < HALF_A_YEAR;
  return isNear ? monthDay(month - 1, date) : `${monthDay(month - 1, date)}, ${year}`;
}

/** For a small calendar page: "JAN" over "02". */
export function dateTile(day: string): { month: string; day: string } {
  const [, month, date] = partsOf(day);
  return { month: MONTHS[month - 1].toUpperCase(), day: String(date).padStart(2, "0") };
}

/** How far a day is from now: "Today", "Tomorrow", "Saturday", "In 13 days". */
export function airsWhen(day: string, now = new Date()): string {
  const [year, month, date] = partsOf(day);
  const airs = Date.UTC(year, month - 1, date);
  const days = Math.round((airs - Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())) / DAY);

  if (days <= 0) return "Today";
  if (days === 1) return "Tomorrow";
  return days < 7 ? WEEKDAYS[new Date(airs).getUTCDay()] : `In ${days} days`;
}

const count = (number: number, word: string) => `${number} ${word}${number === 1 ? "" : "s"} ago`;

/** How long ago a moment was, and after a week its day. */
export function timeAgo(moment: string, now = new Date()): string {
  const then = new Date(moment);
  const passed = now.getTime() - then.getTime();
  const minutes = Math.floor(passed / MINUTE);
  const days = Math.floor(passed / DAY);

  if (minutes < 1) return "Just now";
  if (minutes < 60) return count(minutes, "minute");
  if (days < 1) return count(Math.floor(minutes / 60), "hour");
  if (days === 1) return "Yesterday";
  return days < 7 ? count(days, "day") : monthDay(then.getMonth(), then.getDate());
}
