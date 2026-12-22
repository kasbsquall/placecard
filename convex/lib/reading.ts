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

const WORDS: Record<Major, string[]> = {
  milk: ["milk", "milkfat", "buttermilk", "butter", "butterfat", "cream", "cheese", "parmesan", "romano", "mozzarella", "cheddar", "feta", "ricotta", "mascarpone", "yogurt", "yoghurt", "ghee", "whey", "casein", "caseinate", "lactose", "lactalbumin", "curds?", "custard"],
  eggs: ["eggs?", "egg yolks?", "egg whites?", "albumen", "albumin", "ovalbumin", "mayonnaise", "mayo", "meringue", "aioli"],
  fish: ["fish", "anchov(?:y|ies)", "salmon", "tuna", "cod", "haddock", "halibut", "tilapia", "trout", "sardines?", "mackerel", "herring", "bass", "pollock", "bonito", "worcestershire"],
  shellfish: ["shellfish", "shrimps?", "prawns?", "crabs?", "lobsters?", "crayfish", "crawfish", "krill", "langoustines?"],
  "tree nuts": ["tree nuts?", "nuts", "almonds?", "cashews?", "walnuts?", "pecans?", "pistachios?", "hazelnuts?", "filberts?", "macadamias?", "brazil nuts?", "pine nuts?", "pignoli", "praline", "marzipan", "frangipane", "gianduja", "nougat"],
  peanuts: ["peanuts?", "groundnuts?"],
  wheat: ["wheat", "flour", "semolina", "durum", "spelt", "farro", "einkorn", "emmer", "kamut", "couscous", "bulgur", "seitan", "bread ?crumbs", "panko", "croutons?", "bread", "pasta", "noodles", "graham"],
  soy: ["soy", "soya", "soybeans?", "soy lecithin", "tofu", "tempeh", "edamame", "miso", "tamari", "shoyu"],
  sesame: ["sesame", "tahini", "benne", "gingelly", "halva"],
};

/** Phrases that contain a listed word but aren't that food. Hidden from that allergen only. */
const LOOKALIKES: Partial<Record<Major, string[]>> = {
  milk: ["(?:cocoa|shea|peanut|almond|cashew|nut|apple|sunflower seed) butter", "(?:coconut|almond|oat|rice|soy|cashew|hemp) milk", "coconut cream", "cream of tartar", "butter ?(?:beans?|lettuce)"],
  "tree nuts": ["(?:pea|ground|dough)nuts?", "tiger nuts?"],
  wheat: ["(?:rice|almond|corn|coconut|chickpea|tapioca|potato|oat|cassava|sorghum|millet|buckwheat|soy) flour", "(?:rice|glass|corn) (?:noodles|pasta)", "corn ?bread"],
  fish: ["vegan worcestershire"],
};

export type Span = { avoid: string; quote: string; start: number; end: number };

const isMajor = (word: string): word is Major => (MAJOR as readonly string[]).includes(word);
const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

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
  const word = avoid.trim().toLowerCase();
  if (!word) return [];
  let searched = text;
  if (isMajor(word)) {
    for (const phrase of LOOKALIKES[word] ?? []) {
      searched = searched.replace(new RegExp(`\\b${phrase}\\b`, "gi"), (m) => "\u0000".repeat(m.length));
    }
  }
  const words = isMajor(word) ? WORDS[word] : [`${escape(word.replace(/(?:es|s)$/, ""))}(?:es|s)?`];
  const pattern = new RegExp(`\\b(?:${words.join("|")})\\b`, "gi");
  const spans: Span[] = [];
  for (const match of searched.matchAll(pattern)) {
    const { start, end } = widen(text, match.index, match.index + match[0].length);
    if (spans.some((s) => start < s.end && end > s.start)) continue;
    spans.push({ avoid, quote: text.slice(start, end), start, end });
  }
  return spans;
}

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
      for (const span of onLabel.length > 0 ? onLabel : findIn(name, avoid)) {
        hits.push({ ...span, source, ingredientId: id, ingredient: name });
      }
    }
  }
  if (hits.length > 0) return { status: "found", hits, unread };
  return { status: unread.length > 0 || ingredients.length === 0 ? "unread" : "not_found", hits, unread };
}
