/** Turns "I swapped the breadcrumbs for Harvest panko" into a swap. Plain rules, no AI. */

const VERBS = /\b(?:swap(?:ped)?|chang(?:e|ed)|replac(?:e|ed)|switch(?:ed)?|substitut(?:e|ed)|ran out of|(?:am|i'm|we're) using)\b/i;
const NEW_PRODUCT = /\b(?:for|with|to)\s+(?:an?\s+|the\s+|some\s+|my\s+)?(.+?)[.!?]*$/i;

const plain = (s: string) => s.toLowerCase().replace(/bread crumbs/g, "breadcrumbs").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

export type Swap<Id> = { ids: Id[]; product: string | null };

/** Returns every ingredient the sentence could mean. The caller asks when there is more than one. */
export function parseSwap<Id>(sentence: string, ingredients: { id: Id; name: string }[]): Swap<Id> | null {
  const verb = VERBS.exec(sentence);
  if (!verb) return null;
  const rest = sentence.slice(verb.index + verb[0].length);
  const split = NEW_PRODUCT.exec(rest);
  const target = ` ${plain(split ? rest.slice(0, split.index) : rest)} `;
  const named = ingredients.filter((i) => plain(i.name) && target.includes(` ${plain(i.name)} `));
  // "dressing" should still find "Caesar dressing" when nothing matched in full.
  const found = named.length > 0
    ? named
    : ingredients.filter((i) => plain(i.name).split(" ").some((w) => w.length > 3 && target.includes(` ${w} `)));
  return { ids: found.map((i) => i.id), product: split ? split[1].trim().slice(0, 60) : null };
}
