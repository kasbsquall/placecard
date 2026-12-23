/**
 * Plain code that decides every answer. No AI here: a model may copy a label out of a photo,
 * but only these rules say what the words mean, and each flag carries the words behind it.
 * When in doubt they flag: a wrong flag costs a second look, a missed one costs much more.
 */
import { ALIASES, ALSO, FAMILY, LOOKALIKES, MAJOR, WORDS, type Major } from "./foods";

export type Span = { avoid: string; quote: string; start: number; end: number };

const isMajor = (word: string): word is Major => (MAJOR as readonly string[]).includes(word);
const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** Drops accents and odd spaces one character at a time, so every position still points into the original. */
const fold = (text: string) =>
  text.replace(/[^\x20-\x7e]/g, (c) => (/\s|[\u2010-\u2015]/.test(c) ? (c === "\n" ? c : " ") : /[\u2018\u2019]/.test(c) ? "'" : (c.normalize("NFD")[0] ?? c)))
    .replace(/-/g, " ");

/** The singular forms a typed word could have: "olives" gives olives, olive and oliv. */
function singulars(word: string): string[] {
  const forms = [word, word.replace(/ies$/, "y"), word.replace(/es$/, ""), word.replace(/s$/, ""), word.replace(/y$/, "ie")];
  return [...new Set(forms)].filter((f) => f.length > 1).map(escape);
}

/** A whole word or phrase with letters on neither side. Its plural counts too. */
const wholeWords = (words: string[]) => new RegExp(`(?<!\\p{L})(?:${words.join("|")})(?:es|s)?(?!\\p{L})`, "giu");

/** Widens a match to the whole ingredient on the label, so "whey" is quoted as "whey (milk)". */
function widen(text: string, from: number, to: number): { start: number; end: number } {
  let start = from;
  while (start > 0 && !/[,;:.\n([]/.test(text[start - 1])) start -= 1;
  let end = to;
  while (end < text.length && !/[,;.\n]/.test(text[end])) end += 1;
  const open = text.slice(start, end).search(/[([]/);
  const closes = /[)\]]/.test(text.slice(start, end));
  // Cut "anchovy paste (anchovies" back to "anchovy paste", and "(milk)" leftovers to "milk".
  if (open !== -1 && !closes) {
    if (start + open >= to) end = start + open;
    else start = start + open + 1;
  }
  if (open === -1 && closes) end = Math.max(to, start + text.slice(start, end).search(/[)\]]/));
  while (start < from && /\s/.test(text[start])) start += 1;
  while (end > to && /\s/.test(text[end - 1])) end -= 1;
  return end - start > 70 ? { start: from, end: to } : { start, end };
}

/** A label can stop at the family: "Contains: tree nuts" has to reach a guest who wrote "cashews". */
const familyOf = (word: string) =>
  MAJOR.filter((major) => new RegExp(`^(?:${WORDS[major].join("|")})(?:es|s)?$`, "i").test(word));

/** Finds every place `text` names something in `avoid`. Offsets point into the original text. */
export function findIn(text: string, avoid: string): Span[] {
  const word = fold(avoid.normalize("NFC")).trim().toLowerCase();
  if (!word) return [];
  const folded = fold(text);
  const majors = isMajor(word) ? [word] : (ALIASES[word] ?? []);
  const families = majors.length > 0 ? [] : familyOf(word);
  const found = [...majors, ...families].flatMap((major) => {
    const hidden = (LOOKALIKES[major] ?? []).reduce(
      (t, phrase) => t.replace(new RegExp(`\\b${phrase}\\b`, "gi"), (m) => "\u0000".repeat(m.length)), folded);
    return [...hidden.matchAll(wholeWords(families.length > 0 ? FAMILY[major] : WORDS[major]))];
  });
  if (!isMajor(word)) found.push(...folded.matchAll(wholeWords([...singulars(word), ...(ALSO[word] ?? [])])));
  const spans: Span[] = [];
  for (const match of found.sort((a, b) => a.index - b.index)) {
    const { start, end } = widen(text, match.index, match.index + match[0].length);
    if (spans.some((s) => start < s.end && end > s.start)) continue;
    spans.push({ avoid, quote: text.slice(start, end), start, end });
  }
  return spans;
}

/** Two quotes per food and ingredient are plenty, and they keep an answer small. */
const QUOTES = 2;

export type Read<Id> = { id: Id; name: string; text?: string };
export type Hit<Id> = Span & { source: "label" | "name"; ingredientId: Id; ingredient: string };
export type Verdict<Id> = {
  status: "found" | "not_found" | "unread";
  hits: Hit<Id>[];
  unread: string[];
};

/** One guest's answer for one dish. A dish with nothing listed is unread, never clear. */
export function answerFor<Id>(avoids: string[], ingredients: Read<Id>[]): Verdict<Id> {
  const hits: Hit<Id>[] = [];
  const unread = ingredients.filter((i) => i.text === undefined).map((i) => i.name);
  for (const { id, name, text } of ingredients) {
    for (const avoid of avoids) {
      const onLabel = text === undefined ? [] : findIn(text, avoid);
      const source = onLabel.length > 0 ? "label" : "name";
      for (const span of (onLabel.length > 0 ? onLabel : findIn(name, avoid)).slice(0, QUOTES)) {
        hits.push({ ...span, source, ingredientId: id, ingredient: name });
      }
    }
  }
  if (hits.length > 0) return { status: "found", hits, unread };
  return { status: unread.length > 0 || ingredients.length === 0 ? "unread" : "not_found", hits, unread };
}
