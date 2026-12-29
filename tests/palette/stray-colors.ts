const HEX = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{3,4})\b/gi;
const FUNCTION = /\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\(/gi;
const NAMED_IN_SVG = /\b(?:fill|stroke|stopColor|color)="(?!none|currentColor|var\()[a-z]+"/gi;

// Tailwind's own colors and the ones of the old design do nothing here, without a word
const COLOR_CLASS =
  "(?:bg|text|border(?:-[trblxy])?|ring|ring-offset|outline|fill|stroke|from|via|to|divide|accent|caret|decoration|placeholder|shadow)";
const NOT_IN_PALETTE =
  "(?:white|black|(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\\d+" +
  "|ink|night|plum|plum-raised|plum-line|eggplant|lilac|green|cream|smoke|dim|gold)";
const DEAD_CLASS = new RegExp(`\\b${COLOR_CLASS}-${NOT_IN_PALETTE}(?![\\w-])`, "g");

/** Lists every color that a source writes itself, and every color class that is not in the palette. */
export function strayColors(source: string): string[] {
  return [HEX, FUNCTION, NAMED_IN_SVG, DEAD_CLASS].flatMap((kind) => source.match(kind) ?? []);
}
