import { LIMITS } from "./table";

type Json = null | string | number | boolean | Json[] | { [key: string]: Json };

/** The amounts are cut from the name for reading. The whole line stays with it, because a note can name a food. */
export type Recipe = { name: string; ingredients: { name: string; line: string }[] };

const PAGE = 1_500_000;
const LINE = 500;

/** Finds the recipe a page describes in its own structured data (schema.org), wherever it's nested. */
export function recipeIn(html: string): Recipe | null {
  const page = html.slice(0, PAGE);
  for (let at = page.indexOf("application/ld+json"); at !== -1; at = page.indexOf("application/ld+json", at + 1)) {
    const from = page.indexOf(">", at) + 1;
    const to = page.indexOf("</script>", from);
    if (from === 0 || to === -1) return null;
    try {
      const recipe = findRecipe(JSON.parse(page.slice(from, to).trim()) as Json, 0);
      if (recipe) return recipe;
    } catch {
      // Sites publish broken blocks too. The next one may be the recipe.
    }
    at = to;
  }
  return null;
}

/** Shortens each line to a name. Two lines with one name ("oil (olive)", "oil (sesame)") keep both notes. */
export function recipeFrom(title: string, raw: string[]): Recipe | null {
  const lines = raw.map(plainText).filter(Boolean);
  // A line too long to keep whole could hide a food, so that page is typed by hand.
  if (lines.length === 0 || lines.some((line) => line.length > LINE)) return null;
  const byName = new Map<string, string[]>();
  for (const line of lines) byName.set(ingredientName(line), [...(byName.get(ingredientName(line)) ?? []), line]);
  return {
    name: plainText(title).slice(0, LIMITS.name),
    ingredients: [...byName].map(([name, all]) => ({ name, line: [...new Set(all)].join("; ") })),
  };
}

const bare = (text: string) => text.toLowerCase().replace(/\]\([^)\n]{0,2000}\)/g, " ").replace(/[^\p{L}\p{N}]+/gu, " ").trim();

/** True when every line is on the page as written. One that isn't may be made up, so none are used. */
export function linesOnPage(lines: string[], markdown: string): boolean {
  const page = ` ${bare(markdown.slice(0, PAGE))} `;
  return lines.length > 0 && lines.every((line) => bare(line).length > 1 && page.includes(` ${bare(line)} `));
}

function findRecipe(node: Json, depth: number): Recipe | null {
  if (!node || typeof node !== "object" || depth > 6) return null;
  if (!Array.isArray(node) && Array.isArray(node.recipeIngredient)) {
    const recipe = recipeFrom(typeof node.name === "string" ? node.name : "", node.recipeIngredient.filter((i): i is string => typeof i === "string"));
    if (recipe) return recipe;
  }
  for (const child of Object.values(node)) {
    const found = findRecipe(child, depth + 1);
    if (found) return found;
  }
  return null;
}

const ENTITIES: Record<string, string> = { amp: "&", quot: '"', apos: "'", nbsp: " ", lt: "", gt: "", frac12: "½", frac14: "¼", frac34: "¾" };
const plainText = (text: string) =>
  text
    .slice(0, LINE * 2)
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
    .replace(/&(\w+);/g, (all, name: string) => ENTITIES[name] ?? all)
    .replace(/\s+/g, " ")
    .trim();

const NUMBER = "(?:\\d+(?:[.,/]\\d+)?|[¼½¾⅓⅔⅛⅜⅝⅞])";
const UNIT =
  "(?:cups?|tbsps?|tbs|tablespoons?|tsps?|teaspoons?|g|kg|grams?|mg|ml|l|litres?|liters?|oz|ounces?|fl oz|lbs?|pounds?|pints?|quarts?|sticks?|cloves?|cans?|tins?|jars?|packs?|packets?|packages?|bunch(?:es)?|handfuls?|pinch(?:es)?|dash(?:es)?|sprigs?|slices?|rashers?|balls?|heads?|stalks?|large|medium|small)";
const AMOUNT = new RegExp(`^(?:about |approx\\.? )?(?:${NUMBER}\\s*(?:-|–|to|x|×)?\\s*)*(?:${UNIT}\\b\\.?\\s*)*(?:of\\s+)?`, "i");

/** "boneless, skinless chicken" starts with words that aren't the food, so the comma isn't the end. */
const ADJECTIVES = /^(?:(?:un)?salted|boneless|skinless|skin on|bone in|fresh|dried|raw|roasted|toasted|ripe|frozen|cold|warm|organic|plain)(?=,)(?:,\s*(?:and\s+)?)/i;

/** "2 x 400g cans chopped tomatoes" becomes "chopped tomatoes". What's cut is only the amount and the notes. */
export function ingredientName(line: string): string {
  const text = plainText(line).replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  let name = text;
  for (let i = 0; i < 4; i += 1) name = name.replace(AMOUNT, "").trim();
  name = name.replace(/^\/\s*\S+\s+/, "").replace(ADJECTIVES, "").split(/,| - | plus extra\b| to serve\b| for the \b| (?:roughly |finely )?torn\b| (?:finely |roughly )?(?:chopped|sliced|diced|grated|crushed)$/)[0].trim();
  return (name || text).slice(0, LIMITS.name).trim();
}
