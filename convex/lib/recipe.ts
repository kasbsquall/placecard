import { LIMITS } from "./table";

type Json = null | string | number | boolean | Json[] | { [key: string]: Json };

/** Finds the recipe a page describes in its own structured data (schema.org), wherever it's nested. */
export function recipeIn(html: string): { name: string; ingredients: string[] } | null {
  for (const [, block] of html.matchAll(/<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: Json;
    try {
      data = JSON.parse(block.trim()) as Json;
    } catch {
      continue;
    }
    const recipe = findRecipe(data, 0);
    if (recipe) return recipe;
  }
  return null;
}

function findRecipe(node: Json, depth: number): { name: string; ingredients: string[] } | null {
  if (!node || typeof node !== "object" || depth > 6) return null;
  if (!Array.isArray(node) && Array.isArray(node.recipeIngredient)) {
    const lines = node.recipeIngredient.filter((i): i is string => typeof i === "string");
    const ingredients = [...new Set(lines.map(ingredientName).filter(Boolean))];
    if (ingredients.length > 0) {
      return { name: plainText(typeof node.name === "string" ? node.name : "").slice(0, LIMITS.name), ingredients };
    }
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
    .replace(/<[^>]*>/g, " ")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Math.min(Number(n), 0x10ffff)))
    .replace(/&(\w+);/g, (all, name: string) => ENTITIES[name] ?? all)
    .replace(/\s+/g, " ")
    .trim();

const NUMBER = "(?:\\d+(?:[.,/]\\d+)?|[¼½¾⅓⅔⅛⅜⅝⅞])";
const UNIT =
  "(?:cups?|tbsps?|tbs|tablespoons?|tsps?|teaspoons?|g|kg|grams?|mg|ml|l|litres?|liters?|oz|ounces?|fl oz|lbs?|pounds?|pints?|quarts?|sticks?|cloves?|cans?|tins?|jars?|packs?|packets?|packages?|bunch(?:es)?|handfuls?|pinch(?:es)?|dash(?:es)?|sprigs?|slices?|rashers?|balls?|heads?|stalks?|large|medium|small)";
const AMOUNT = new RegExp(`^(?:about |approx\\.? )?(?:${NUMBER}\\s*(?:-|–|to|x|×)?\\s*)*(?:${UNIT}\\b\\.?\\s*)*(?:of\\s+)?`, "i");

/** "2 x 400g cans chopped tomatoes" becomes "chopped tomatoes". What's cut is only the amount and the notes. */
export function ingredientName(line: string): string {
  const text = plainText(line).replace(/\([^)]*\)/g, " ").replace(/\s+/g, " ").trim();
  let name = text;
  for (let i = 0; i < 4; i += 1) name = name.replace(AMOUNT, "").trim();
  name = name.replace(/^\/\s*\S+\s+/, "").split(/,| - /)[0].trim();
  return (name || text).slice(0, LIMITS.name).trim();
}
