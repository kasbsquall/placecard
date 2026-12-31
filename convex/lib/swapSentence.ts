/** Turns "I swapped the breadcrumbs for Harvest panko" into a swap. Plain rules, no AI. */

const VERBS = /\b(?:swap(?:ped)?|chang(?:e|ed)|replac(?:e|ed)|switch(?:ed)?|substitut(?:e|ed)|(?:ran|were|was|are|am|we're|i'm) out of)\b/i;
/** Talk about a change that hasn't happened: "don't swap", "should I swap", "we almost ran out". */
const NOT_YET = /\b(?:not|never|don't|didn't|haven't|won't|can't|shouldn't|should|shall|if|unless|almost|nearly|could|would|might|want to|wanna|going to|(?:can|may) (?:i|we)|did (?:i|we|you))\b/i;
/** Only the words right before the change count: "I didn't have panko, so I swapped" did happen. */
const notYet = (before: string) => NOT_YET.test(before.split(/[,.;?!]|\b(?:so|that|because|but|and|then)\b/i).at(-1) ?? "");
/** The new one first: "swapped in ghee for the butter", "substituted margarine for the butter". */
const NEW_FIRST = /\b(?:(?:swapped|put) in|substitut(?:e|ed))\s+(?:an?\s+|the\s+|some\s+|my\s+)?(.+?)\s+for\s+(.+)$/i;
/** "I used panko instead of the breadcrumbs" names them the other way round. */
const INSTEAD = /\b(?:us(?:e|ed|ing)|put(?: in)?|got|bought)\s+(?:an?\s+|the\s+|some\s+|my\s+)?(.+?)\s+instead\s+of\s+(.+)$/i;
const NEW_PRODUCT = /(?:\b(?:for|with|to)|,?\s+(?:so|and)\s+(?:i|we|i'm|we're)\s+us(?:ed|ing))\s+(?:an?\s+|the\s+|some\s+|my\s+)?(.+?)[.!?]*$/i;

const plain = (s: string) => s.toLowerCase().replace(/bread crumbs/g, "breadcrumbs").replace(/[^a-z0-9 ]/g, " ").replace(/\b(?!this\b)(\w{3,}[^s\s])s\b/g, "$1").replace(/\s+/g, " ").trim();

/** Words that can sit around an ingredient without changing which one it is. */
const FILLER = new Set("a an the my our some this that old out up just today".split(" "));

/** "A different one" says it changed without naming what it is now. */
const UNNAMED = /^(?:(?:an?|another|different|new|other|the)\s+)*(?:one|ones|brand|kind|type|something|something else|another)?$/i;

/** `sure` means the sentence named one ingredient in full and nothing else. */
export type Swap<Id> = { ids: Id[]; product: string | null; sure: boolean };

/** Returns every ingredient the sentence could mean. The caller asks unless it is sure. */
export function parseSwap<Id>(sentence: string, ingredients: { id: Id; name: string }[]): Swap<Id> | null {
  const said = sentence.replace(/\u2019/g, "'");
  const instead = INSTEAD.exec(said);
  if (instead) return notYet(said.slice(0, instead.index)) ? null : match(firstPart(instead[2]), instead[1], ingredients);
  const newFirst = NEW_FIRST.exec(said);
  if (newFirst && !notYet(said.slice(0, newFirst.index))) {
    const [now, old] = [newFirst[1], firstPart(newFirst[2])];
    const [usual, turned] = [match(old, now, ingredients), match(now, old, ingredients)];
    // Both are on the table, so the cook says which one left.
    if (usual.ids.length > 0 && turned.ids.length > 0) return { ids: [...new Set([...usual.ids, ...turned.ids])], product: null, sure: false };
    return usual.ids.length > 0 ? usual : turned;
  }
  const verb = VERBS.exec(said);
  if (!verb || notYet(said.slice(0, verb.index))) return null;
  const rest = firstPart(said.slice(verb.index + verb[0].length));
  const split = NEW_PRODUCT.exec(rest);
  return match(split ? rest.slice(0, split.index) : rest, split ? split[1] : null, ingredients);
}

/** Up to where the cook moves on: "the butter for ghee, can Maya still have it?" is about the ghee. */
const firstPart = (rest: string) => rest.split(/[?!;]|,(?!\s*(?:so|and)\s+(?:i|we|i'm|we're)\b)/i)[0];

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
