/**
 * Plain code that decides every answer. No AI here: a model may write down what the cook said,
 * but only these rules say what a label means, and each flag carries the words behind it.
 * When in doubt they flag: a wrong flag costs a second look, a missed one costs much more.
 */
import { ALIASES, ALSO, FAMILY, LOOKALIKES, MAJOR, USUALLY, WORDS, type Major } from "./foods";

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
  return [...new Set(forms)].filter((f) => f.length > 1);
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
  MAJOR.filter((major) => new RegExp(`^(?:${WORDS[major].join("|")})(?:es|s)?$`, "iu").test(word));

/** The text with every phrase that only looks like this food blanked out. Positions don't move. */
const without = (text: string, major: Major) =>
  (LOOKALIKES[major] ?? []).reduce((t, phrase) => t.replace(new RegExp(`\\b${phrase}\\b`, "gi"), (m) => "\u0000".repeat(m.length)), text);

/**
 * "FREE FROM GLUTEN, DAIRY, SESAME" lists what isn't there. It counts only where a sentence says so, never in
 * the middle of an ingredient list, only as a plain statement ("we try to keep it free from milk" isn't one), and only when the whole claim is plain names of allergens up to its period.
 * "Free from soy, wheat flour" and "we cannot guarantee it is free from milk" still flag.
 */
const ALLERGEN = "(?:gluten|cereals?|wheat|dairy|milk|casein|lactose|(?:tree ?)?nuts?|peanuts?|soya?|soybeans?|sesame(?: seeds?)?|fish|shellfish|crustaceans?|molluscs?|eggs?|mustard|corn|celery|lupine?|sulphites?|sulfites?|sulfits|sulfur dioxide|bh[at]|msg|gmos?|preservatives)(?: and (?:its|their) deriv(?:ates?|atives?))?(?! ?(?!(?:and|or)\\b)(?:\\p{L}|\\())";
const MADE_IN = "(?:made|produced|manufactured|processed|packaged|baked) in (?:a|an|our)(?: [\\p{L}-]+){0,3} facility ";
const FREE_FROM = new RegExp(`(?<=(?:^|[.:!\n])\\s*(?:(?:this|these|all|our|the)(?: [\\p{L}']+){1,4} (?:is|are) |${MADE_IN})?)free (?:from|of):? ${ALLERGEN}(?:(?:, ?(?:and |or |& )?|/| and | or | & )${ALLERGEN})*(?=\\s*(?:[.!;)]|\n|$))`, "giu");
const DENIED = /\b(?:not?|none|never|cannot|without|neither|nor|unless|if|whether|\w+n't)\b/i;
const claims = (text: string) =>
  text.replace(FREE_FROM, (m, at: number) => (DENIED.test(text.slice(0, at).split(/[.!\n]/).at(-1) ?? "") ? m : "\u0000".repeat(m.length)));

/** The foods a longer phrase names: "roasted almonds" has to find almonds. */
const foodsInside = (phrase: string) =>
  MAJOR.flatMap((major) => [...without(phrase, major).matchAll(wholeWords(WORDS[major]))].map((m) => ({ major, food: m[0] })));

/** "Soy sauce" and "goat milk" name a major allergen inside a longer phrase, so the whole family is checked. */
const namedInside = (phrase: string) => MAJOR.filter((major) => wholeWords(FAMILY[major]).test(without(phrase, major)));

/** Finds every place `text` names something in `avoid`. Offsets point into the original text. */
export function findIn(text: string, avoid: string): Span[] {
  const word = fold(avoid.normalize("NFC")).trim().toLowerCase();
  if (!word) return [];
  const folded = claims(fold(text));
  const known = isMajor(word) ? [word] : (ALIASES[word] ?? []);
  const exact = known.length > 0 ? [] : familyOf(word);
  const inside = known.length > 0 || exact.length > 0 ? [] : foodsInside(word);
  const majors = known.length > 0 || exact.length > 0 ? known : namedInside(word);
  const families = [...new Set([...exact, ...inside.map((i) => i.major)])].filter((major) => !majors.includes(major));
  const found: RegExpExecArray[] = [...majors, ...families].flatMap((major) => {
    return [...without(folded, major).matchAll(wholeWords(families.includes(major) ? FAMILY[major] : WORDS[major]))];
  });
  if (!isMajor(word)) {
    const forms = [...new Set([word, ...inside.map((i) => i.food)].flatMap(singulars))];
    found.push(...folded.matchAll(wholeWords([...forms.map(escape), ...forms.flatMap((f) => ALSO[f] ?? [])])));
  }
  const spans: Span[] = [];
  for (const match of found.sort((a, b) => a.index - b.index)) {
    const { start, end } = widen(text, match.index, match.index + match[0].length);
    if (spans.some((s) => start < s.end && end > s.start)) continue;
    spans.push({ avoid, quote: text.slice(start, end), start, end });
  }
  return spans;
}

/** What a name still says once the label has been read. "Peanut sauce" keeps its peanuts, and "panko" leaves wheat to the label. */
const inName = (name: string, avoid: string, wasRead: boolean) =>
  findIn(wasRead && (isMajor(avoid) || avoid in ALIASES) ? name.replace(USUALLY, (m) => "\u0000".repeat(m.length)) : name, avoid)
    .map((span) => ({ ...span, quote: name.slice(span.start, span.end) }));

/** Enough to ring every place on a real label, and few enough to keep an answer small. */
const QUOTES = 12;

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
      for (const span of (onLabel.length > 0 ? onLabel : inName(name, avoid, text !== undefined)).slice(0, QUOTES)) {
        hits.push({ ...span, source, ingredientId: id, ingredient: name });
      }
    }
  }
  if (hits.length > 0) return { status: "found", hits, unread };
  return { status: unread.length > 0 || ingredients.length === 0 ? "unread" : "not_found", hits, unread };
}
