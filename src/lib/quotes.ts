import type { Hit } from "./types";

const SHOWN = 2;
/** "Nonfat milk" says more to someone avoiding milk than "whey", so plain words go first. */
const plainness = (h: Hit) => (h.quote.toLowerCase().includes(h.avoid.toLowerCase().replace(/s$/, "")) ? 0 : 1);

/** The clearest quotes for one food, and how many more places the label names it. */
export function clearest(hits: Hit[]): { shown: Hit[]; more: number } {
  const different = hits.filter((h, i) => hits.findIndex((o) => o.quote.toLowerCase() === h.quote.toLowerCase()) === i);
  const shown = different.toSorted((a, b) => plainness(a) - plainness(b)).slice(0, SHOWN);
  return { shown, more: different.length - shown.length };
}

/** One group per food and ingredient, however many times the label names it. */
export const byFood = (hits: Hit[]) => Object.values(Object.groupBy(hits, (h) => `${h.ingredientId} ${h.avoid}`)) as Hit[][];
