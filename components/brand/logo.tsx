import { useId } from "react";
import { BRAND } from "@/lib/brand";
import { MARK } from "./mark";

const { viewBox, cut, bar, strip, knob, play } = MARK;
const paint = (color: string) => `var(--color-${color})`;

/** The mark alone. The name has to be beside it, or be its label. */
export function LogoMark({ size = 30 }: { size?: number }) {
  const mask = useId();
  return (
    <svg
      viewBox={`${viewBox.x} ${viewBox.y} ${viewBox.width} ${viewBox.height}`}
      width={(size * viewBox.width) / viewBox.height}
      height={size}
      aria-hidden="true"
      className="shrink-0"
    >
      <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256" style={{ maskType: "alpha" }}>
        <path fillRule="evenodd" d={cut} />
      </mask>
      <g mask={`url(#${mask})`}>
        <path d={bar.d} fill={paint(bar.color)} />
        <path d={strip.d} fill={paint(strip.color)} />
      </g>
      <path d={knob.d} fill={paint(knob.color)} />
      <path
        d={play.d}
        fill={paint(play.color)}
        stroke={paint(play.color)}
        strokeWidth={play.line}
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2.5">
      <LogoMark />
      <span className="font-bold text-[23px] leading-7">{BRAND.name}</span>
    </span>
  );
}
