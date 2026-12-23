/** Turns "I swapped the breadcrumbs for Harvest panko" into a swap. Plain rules, no AI. */

const VERBS = /\b(?:swap(?:ped)?|chang(?:e|ed)|replac(?:e|ed)|switch(?:ed)?|substitut(?:e|ed)|ran out of|(?:am|i'm|we're) using)\b/i;
/** "I used panko instead of the breadcrumbs" names them the other way round. */
const INSTEAD = /\b(?:us(?:e|ed|ing)|put(?: in)?|got|bought)\s+(?:an?\s+|the\s+|some\s+|my\s+)?(.+?)\s+instead\s+of\s+(.+)$/i;
const NEW_PRODUCT = /(?:\b(?:for|with|to)|,?\s+(?:so|and)\s+(?:i|we|i'm|we're)\s+us(?:ed|ing))\s+(?:an?\s+|the\s+|some\s+|my\s+)?(.+?)[.!?]*$/i;

const plain = (s: string) => s.toLowerCase().replace(/bread crumbs/g, "breadcrumbs").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/** Words that can sit around an ingredient without changing which one it is. */
const FILLER = new Set("a an the my our some this that old out up just today".split(" "));

/** "A different one" says it changed without naming what it is now. */
const UNNAMED = /^(?:(?:an?|another|different|new|other|the)\s+)*(?:one|ones|brand|kind|type|something|something else|another)?$/i;

/** `sure` means the sentence named one ingredient in full and nothing else. */
export type Swap<Id> = { ids: Id[]; product: string | null; sure: boolean };

/** Returns every ingredient the sentence could mean. The caller asks unless it is sure. */
export function parseSwap<Id>(sentence: string, ingredients: { id: Id; name: string }[]): Swap<Id> | null {
  const instead = INSTEAD.exec(sentence);
  if (instead) return match(instead[2], instead[1], ingredients);
  const verb = VERBS.exec(sentence);
  if (!verb) return null;
  const rest = sentence.slice(verb.index + verb[0].length);
  const split = NEW_PRODUCT.exec(rest);
  return match(split ? rest.slice(0, split.index) : rest, split ? split[1] : null, ingredients);
}

function match<Id>(old: string, product: string | null, ingredients: { id: Id; name: string }[]): Swap<Id> {
  const target = ` ${plain(old)} `;
  const now = product?.trim().replace(/[.!?]+$/, "") ?? "";
  const named = ingredients.filter((i) => plain(i.name) && target.includes(` ${plain(i.name)} `));
  // "dressing" should still find "Caesar dressing" when nothing matched in full.
  const found = named.length > 0
    ? named
    : ingredients.filter((i) => plain(i.name).split(" ").some((w) => w.length > 3 && target.includes(` ${w} `)));
  const left = named.length === 1 ? target.replace(` ${plain(named[0].name)} `, " ").split(" ").filter((w) => w && !FILLER.has(w)) : ["?"];
  return { ids: found.map((i) => i.id), sure: left.length === 0, product: UNNAMED.test(now) ? null : now.slice(0, 60) };
}
