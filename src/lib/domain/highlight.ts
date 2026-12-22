/**
 * Marks search words inside a Vietnamese text without caring about accents
 * (PLAN 8.1 "highlight từ khoá"): "ban phim" marks "Bàn phím". Pure.
 */
import { normalize, searchTerms } from "./text";

export type TextSegment = { text: string; match: boolean };

/**
 * Splits `text` into matching and other segments. Words match from the start
 * of a word, like the prefix search does; joined back together the segments
 * are exactly `text`.
 */
export function highlightSegments(text: string, query: string): TextSegment[] {
  // Longest first, so "phim" wins over "ph" at the same position.
  const terms = [...new Set(searchTerms(query))].sort(
    (a, b) => b.length - a.length,
  );
  if (text === "" || terms.length === 0) return [{ text, match: false }];

  // One plain letter per character of the NFC text, so indexes line up.
  const chars = Array.from(text.normalize("NFC"));
  const plain = chars.map((char) => {
    const base = normalize(char);
    return base.length === 1 ? base : "\u0000";
  });
  const isWordChar = (index: number) => /[a-z0-9]/.test(plain[index] ?? "");
  const isDigit = (index: number) => /[0-9]/.test(plain[index] ?? "");
  // A number starts its own word, so "75" is marked in "N75" too.
  const startsWord = (index: number) =>
    isWordChar(index) &&
    (!isWordChar(index - 1) || (isDigit(index) && !isDigit(index - 1)));

  const marked = new Array<boolean>(chars.length).fill(false);
  for (let i = 0; i < chars.length; i += 1) {
    if (!startsWord(i)) continue;
    const term = terms.find((word) =>
      Array.from(word).every((char, offset) => plain[i + offset] === char),
    );
    if (term) marked.fill(true, i, i + term.length);
  }

  const segments: TextSegment[] = [];
  chars.forEach((char, index) => {
    const match = marked[index] ?? false;
    const last = segments[segments.length - 1];
    if (last && last.match === match) last.text += char;
    else segments.push({ text: char, match });
  });
  return segments;
}
