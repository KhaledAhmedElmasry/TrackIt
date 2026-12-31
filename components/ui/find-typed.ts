/**
 * The place in a list that somebody means who types: a name from its beginning, or the
 * number at its end. It looks from where the list is, and starts over after the last.
 */
export function findTyped(typed: string, labels: string[], from: number): number | undefined {
  const names = labels.map((label) => label.toLowerCase());
  const word = typed.toLowerCase();
  const numbers = names.map((name) => /\d+$/.exec(name)?.[0] ?? "");
  const isNumber = /^\d+$/.test(word);
  const words = isNumber ? numbers : names;

  const whole = words.indexOf(word);
  if (whole !== -1) return whole;

  // The same letter again and again goes from one to the next
  const isRepeated = !isNumber && [...word].every((letter) => letter === word[0]);
  const start = isRepeated ? word[0] : word;
  return words
    .map((_, step) => (from + Number(isRepeated) + step) % words.length)
    .find((place) => words[place].startsWith(start));
}
