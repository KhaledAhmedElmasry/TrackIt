import { BRAND } from "@/lib/brand";
import { MARK } from "./mark";

/** The mark alone, on its tile. The name has to be beside it, or be its label. */
export function LogoMark({ size = 30 }: { size?: number }) {
  return (
    <svg viewBox={`0 0 ${MARK.size} ${MARK.size}`} width={size} height={size} aria-hidden="true" className="shrink-0">
      <rect width={MARK.size} height={MARK.size} rx={MARK.size * 0.24} fill={`var(--color-${MARK.tile})`} />
      {MARK.shapes.map(({ d, color }) => (
        <path key={d} d={d} fill={`var(--color-${color})`} />
      ))}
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
