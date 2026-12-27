import { expect, test } from "vitest";
import labels from "../eval/labels.json";
import { labelFrom } from "../convex/lib/barcode";
import { MAJOR, type Major } from "../convex/lib/foods";
import { findIn } from "../convex/lib/reading";

// 696 real US labels from Open Food Facts (Open Database License), fetched by eval/fetch.py.
// Each product there has a list of allergens, partly worked out from its text and partly typed
// in from the pack. Our rules are checked against those lists. Wheat is left out: they list gluten.
const TAGS: Record<string, Major> = {
  "en:milk": "milk", "en:eggs": "eggs", "en:fish": "fish", "en:crustaceans": "shellfish", "en:molluscs": "shellfish",
  "en:nuts": "tree nuts", "en:peanuts": "peanuts", "en:soybeans": "soy", "en:sesame-seeds": "sesame",
};
const listed = labels.flatMap((l) => [...new Set(l.allergens.map((t) => TAGS[t]).filter(Boolean))].map((food) => ({ ...l, food })));
const finds = (text: string, food: string) => findIn(text, food).length > 0;

test("finds 746 of 766 listed allergens in the ingredient lists alone", () => {
  // We read the other 20: their ingredient list never names the food.
  expect([listed.filter((l) => finds(l.text, l.food)).length, listed.length, labels.length]).toEqual([746, 766, 696]);
});

test("a plain search for the nine names finds fewer", () => {
  const plain: Record<string, RegExp> = { milk: /milk/i, eggs: /eggs?\b/i, fish: /fish/i, shellfish: /shellfish/i, "tree nuts": /tree nuts?/i, peanuts: /peanuts?/i, soy: /soy/i, sesame: /sesame/i };
  expect(listed.filter((l) => plain[l.food].test(l.text)).length).toBe(620);
});

// We read all 72. Most are foods the lists missed, like pine nuts and soybean oil.
// The rest are the rules being careful, like taking Worcestershire sauce for fish.
test("flags 72 foods the lists don't have", () => {
  const foods = [...new Set(Object.values(TAGS))];
  const extra = labels.flatMap((l) => foods.filter((food) => finds(l.text, food) && !listed.some((x) => x.code === l.code && x.food === food)).map((food) => `${food} | ${findIn(l.text, food).map((s) => s.quote).join(" ; ")}`));
  expect(extra.length).toBe(72);
});

test("a barcode label never drops a listed allergen", () => {
  const whole = (l: (typeof labels)[number]) => labelFrom({ product: { product_name: l.name, ingredients_text_en: l.text, allergens_tags: l.allergens } });
  const kept = listed.filter((l) => whole(l));
  expect(kept.filter((l) => finds(whole(l)!.text, l.food)).length).toBe(kept.length);
  expect(kept.length).toBe(766);
});

test.each([
  ["breadcrumbs", 83, 3013, 6806],
  ["worcestershire-sauces", 62, 1746, 3782],
  ["crackers", 94, 5061, 8742],
  ["chocolate-chips", 22, 138, 462],
  ["margarines", 78, 2377, 6006],
  ["barbecue-sauces", 92, 2477, 8372],
  ["broths", 96, 995, 9120],
  ["pestos", 74, 2525, 5402],
  ["salad-dressings", 95, 4915, 8930],
])("%s: across %i labels, %i of %i swaps add a major allergen", (kind, count, adding, swaps) => {
  const packs = labels.filter((l) => l.kind === kind).map((l) => MAJOR.filter((food) => finds(l.text, food)));
  const adds = packs.flatMap((before, i) => packs.filter((after, j) => i !== j && after.some((food) => !before.includes(food))));
  expect([packs.length, adds.length, packs.length * (packs.length - 1)]).toEqual([count, adding, swaps]);
});
