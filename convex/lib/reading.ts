/**
 * Plain code that decides every answer. No AI here: a model may copy a label out of a photo,
 * but only these rules say what the words mean, and each flag carries the words behind it.
 * When in doubt they flag: a wrong flag costs a second look, a missed one costs much more.
 */

/** The nine major allergens US labels must name (FALCPA and the FASTER Act). */
export const MAJOR = [
  "milk", "eggs", "fish", "shellfish", "tree nuts", "peanuts", "wheat", "soy", "sesame",
] as const;
export type Major = (typeof MAJOR)[number];

// Every word also matches its plural. Shellfish covers molluscs too, which US law leaves out.
const WORDS: Record<Major, string[]> = {
  milk: ["milk", "milk ?fat", "buttermilk", "butter", "butter ?fat", "buttercream", "cream", "creme", "creamer", "half ?(?:and|&|n) ?half", "cheese", "parmesan", "parmigiano", "reggiano", "romano", "pecorino", "mozzarella", "cheddar", "feta", "ricotta", "mascarpone", "gouda", "brie", "gruyere", "provolone", "asiago", "paneer", "kefir", "quark", "skyr", "yogurt", "yoghurt", "ghee", "whey", "casein", "caseinate", "lactose", "lactalbumin", "lactoglobulin", "curd", "custard", "dairy", "dulce de leche", "gelato", "hollandaise", "bechamel", "pesto", "nutella"],
  eggs: ["egg", "egg ?yolk", "egg ?white", "yolk", "eggnog", "albumen", "albumin", "ovalbumin", "lysozyme", "mayonnaise", "mayo", "meringue", "aioli", "hollandaise"],
  fish: ["fish", "anchov(?:y|ie)", "salmon", "tuna", "cod", "haddock", "halibut", "tilapia", "trout", "sardine", "mackerel", "herring", "kipper", "bass", "pollock", "bonito", "catfish", "swordfish", "whitefish", "monkfish", "snapper", "sole", "flounder", "grouper", "perch", "mahi", "eel", "surimi", "caviar", "roe", "dashi", "isinglass", "worcestershire"],
  shellfish: ["shell ?fish", "crustacean", "shrimp", "prawn", "crab", "crab ?meat", "lobster", "crayfish", "crawfish", "krill", "langoustine", "scampi", "surimi", "mollus[ck]", "clam", "mussel", "oyster", "scallop", "squid", "calamari", "octopus", "abalone", "cockle", "whelk"],
  "tree nuts": ["nut", "almond", "cashew", "walnut", "pecan", "pistachio", "hazelnut", "filbert", "macadamia", "chestnut", "pignoli", "praline", "marzipan", "frangipane", "gianduja", "nougat", "nutella", "amaretto", "pesto"],
  peanuts: ["peanut", "ground ?nut", "arachis", "monkey nut", "beer nut", "satay"],
  wheat: ["wheat", "whole ?wheat", "whole ?meal", "flour", "semolina", "durum", "spelt", "farro", "farina", "einkorn", "emmer", "kamut", "triticale", "couscous", "bulgh?ur", "seitan", "gluten", "bread ?crumb", "panko", "crouton", "bread", "flatbread", "sourdough", "baguette", "brioche", "pita", "naan", "matzoh?", "pasta", "noodle", "orzo", "spaghetti", "macaroni", "penne", "udon", "ramen", "pastry", "pastries", "filo", "phyllo", "graham"],
  soy: ["soy", "soya", "soja", "soy ?bean", "soya ?bean", "soy ?milk", "tofu", "tempeh", "edamame", "miso", "natto", "okara", "yuba", "tamari", "shoyu", "teriyaki", "hoisin"],
  sesame: ["sesame", "tahini", "tahina", "hummus", "houmous", "benne", "gingelly", "halvah?", "za'?atar", "gomasio", "furikake", "dukkah"],
};

/** Phrases that contain a listed word but aren't that food. Hidden from that allergen only. */
const LOOKALIKES: Partial<Record<Major, string[]>> = {
  milk: ["(?:cocoa|shea|peanut|almond|cashew|nut|apple|sunflower seed) butter", "(?:coconut|almond|oat|rice|soy|cashew|hemp) milk(?! chocolate)", "coconut cream", "cream of tartar", "butter ?(?:beans?|lettuce)"],
  "tree nuts": ["tiger nuts?", "water chestnuts?", "(?:monkey|beer) nuts?"],
  wheat: ["(?:rice|almond|corn|coconut|chickpea|tapioca|potato|oat|cassava|sorghum|millet|buckwheat|soy) flour", "(?:rice|glass|corn) (?:noodles?|pasta)"],
  fish: ["vegan worcestershire"],
};

/** Other names people give the same foods, so "dairy" is checked as milk. */
const ALIASES: Record<string, Major[]> = {
  dairy: ["milk"], "dairy products": ["milk"], "milk products": ["milk"], "milk protein": ["milk"], "cow's milk": ["milk"], "cows milk": ["milk"], "cow milk": ["milk"], lactose: ["milk"], casein: ["milk"],
  egg: ["eggs"], "egg white": ["eggs"], "egg whites": ["eggs"], "egg yolk": ["eggs"], "egg yolks": ["eggs"],
  "shell fish": ["shellfish"], crustacean: ["shellfish"], crustaceans: ["shellfish"], mollusc: ["shellfish"], molluscs: ["shellfish"], mollusk: ["shellfish"], mollusks: ["shellfish"], seafood: ["fish", "shellfish"],
  "tree nut": ["tree nuts"], treenuts: ["tree nuts"], nut: ["tree nuts", "peanuts"], nuts: ["tree nuts", "peanuts"],
  peanut: ["peanuts"], groundnut: ["peanuts"], groundnuts: ["peanuts"],
  gluten: ["wheat"], "wheat flour": ["wheat"], flour: ["wheat"],
  soya: ["soy"], soybean: ["soy"], soybeans: ["soy"], "sesame seed": ["sesame"], "sesame seeds": ["sesame"], tahini: ["sesame"],
};
const ALSO: Record<string, string[]> = { gluten: ["barley", "rye", "malt", "brewer'?s yeast"] };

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

/** Finds every place `text` names something in `avoid`. Offsets point into the original text. */
export function findIn(text: string, avoid: string): Span[] {
  const word = fold(avoid.normalize("NFC")).trim().toLowerCase();
  if (!word) return [];
  const folded = fold(text);
  const majors = isMajor(word) ? [word] : (ALIASES[word] ?? []);
  const found = majors.flatMap((major) => {
    const hidden = (LOOKALIKES[major] ?? []).reduce(
      (t, phrase) => t.replace(new RegExp(`\\b${phrase}\\b`, "gi"), (m) => "\u0000".repeat(m.length)), folded);
    return [...hidden.matchAll(wholeWords(WORDS[major]))];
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
