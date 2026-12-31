/** The same drawings as in Forgaya, and a few more in their style. */
const PATHS = {
  home: "M3 10 L11 3 L19 10 V19 H13 V13 H9 V19 H3Z",
  lists: "M4 5 H18 M4 11 H18 M4 17 H12",
  movies: "M3 5 H19 V17 H3Z M8 5 V17 M14 5 V17",
  series: "M3 4 H19 V15 H3Z M7 19 H15",
  search: "M9 3 A6 6 0 1 0 9.01 3 M14 14 L19 19",
  calendar: "M4 5.5 H18 V18 H4Z M4 9.5 H18 M8 3 V6 M14 3 V6",
  bell: "M6 9 A5 5 0 0 1 16 9 C16 14 18 15 18 15 H4 C4 15 6 14 6 9 M9.4 18.6 H12.6",
  settings: "M4 6 H18 M4 11 H18 M4 16 H18 M8 4 V8 M14 9 V13 M7 14 V18",
  next: "M8 4 L15 11 L8 18",
  back: "M14 4 L7 11 L14 18",
  down: "M4 8 L11 15 L18 8",
  tick: "M5 11.5 L9.3 15.8 L17 6.8",
  plus: "M11 4 V18 M4 11 H18",
  close: "M5 5 L17 17 M17 5 L5 17",
  wait: "M11 3 A8 8 0 1 0 19 11",
  key: "M7.5 10 A4 4 0 1 0 7.5 18 A4 4 0 1 0 7.5 10 M10.5 11 L18 3.5 M14.5 7 L17.5 10",
  mail: "M3 5 H19 V17 H3Z M3 6 L11 12 L19 6",
  warning: "M11 3 L20 18.5 H2Z M11 9 V13 M11 15.8 V16",
  offline: "M3 3 L19 19 M5 11 C6.5 9.5 8 8.6 9.6 8.2 M13 8.4 C14.5 9 15.8 9.9 17 11 M8 14.5 C9.8 13 12.2 13 14 14.5",
} as const;

export type IconName = keyof typeof PATHS;

interface IconProps {
  name: IconName;
  size?: number;
}

/** A line icon in the color of the text around it. The words have to be beside it. */
export function Icon({ name, size = 22 }: IconProps) {
  return (
    <svg
      viewBox="0 0 22 22"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className={name === "wait" ? "shrink-0 animate-spin" : "shrink-0"}
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
