import { LIMITS } from "./table";

export type Page = { url: string; title: string; markdown: string };
export type WebLabel = { url: string; title: string; text: string };

/** Markdown down to the words a person would see, one line per line. */
const words = (markdown: string) =>
  markdown
    .replace(/!\[[^\]\n]{0,300}\]\([^)\n]{0,2000}\)/g, " ")
    .replace(/\[([^\]\n]{0,300})\]\([^)\n]{0,2000}\)/g, "$1")
    .split("\n")
    .map((line) => line.replace(/^[\s#>|*-]+/, "").replace(/[*_|\\]+/g, "").replace(/\s+/g, " ").trim())
    .filter(Boolean);

const HEADING = /^ingredients?\b(?:(?:\s*[&,]|\s+and)\s+[a-z]+(?:\s+[a-z]+)?)?\s*(?::\s*(.*))?$/i;
const WARNING = /^(?:contains\b(?!:?\s*\d)|may (?:also )?contain|allerg|manufactured (?:in|on)|made (?:in a|on))/i;
/** A title such as "Allergen information:", with the foods on the next line. */
const WARNING_TITLE = /^(?:contains|may contain|allerg\w*(?:\s+(?:info(?:rmation)?|statement|warning|advice))?)\s*:?$/i;
const STOP = /^(?:nutrition|serving|calories|about \d+ servings|amount|directions|description|related|foods related|fast answers|prep|reviews)/i;
/** How far past the list an allergen line can be. Some pages put it after the nutrition table. */
const NEARBY = 60;

/** A real list has commas, which menus don't. */
const isList = (line: string) => line.length >= 12 && line.length <= LIMITS.label && line.split(",").length >= 3;
/** Shops fold long lists away behind these. */
const FOLDED = /\.{3}|…|\b(?:read|show|see|view) (?:more|all|full)\b/i;
/** Some pages lose their spaces ("DISTILLEDWHITEVINEGAR"), and a food inside a run like that can't be read. Long additive names are fine. */
const isGlued = (text: string) => (text.match(/\p{L}{16,}/gu) ?? []).some((w) => !/(?:ose|ates?|ides?|ine|in|ite)$/i.test(w));
/** An open bracket or a loose comma means it was cut short, and the missing part could name a food. */
const isWhole = (text: string) =>
  [["(", ")"], ["[", "]"]].every(([open, close]) => text.split(open).length === text.split(close).length) && !/(?:[,;:&(]|\b(?:and|or))$/i.test(text.trim());

/**
 * Finds a product's label on a page: everything under "Ingredients", and the allergen lines near
 * it. The words are copied as they stand. No model writes or fixes them. If it isn't clear where
 * the list ends, there's no suggestion, and the cook copies the pack.
 */
export function labelOn(markdown: string): string | null {
  const lines = words(markdown.slice(0, 400_000));
  for (const [i, line] of lines.entries()) {
    const heading = HEADING.exec(line.slice(0, LIMITS.label + 40));
    if (!heading) continue;
    const at = heading[1]?.trim() ? i : i + 1;
    const first = heading[1]?.trim() || (HEADING.exec(lines[at] ?? "")?.[1] ?? lines[at] ?? "");
    if (!isList(first)) continue;

    // A list can run over several lines, or come in parts: "Crust: ...", then "Filling: ...".
    let list = first;
    let next = at + 1;
    while (next < lines.length && !WARNING.test(lines[next]) && !STOP.test(lines[next])) {
      if (isWhole(list) && !lines[next].includes(",") && !/^\p{Ll}/u.test(lines[next])) break;
      list += `\n${lines[next]}`;
      next += 1;
    }
    if (!isWhole(list) || isGlued(list) || FOLDED.test(`${list} ${lines[next] ?? ""}`)) continue;

    const warnings = new Set<string>();
    for (let near = next; near < Math.min(lines.length, next + NEARBY); near += 1) {
      if (WARNING_TITLE.test(lines[near])) {
        const foods = lines[near + 1];
        if (!foods || STOP.test(foods)) return null;
        warnings.add(`${lines[near].replace(/\s*:$/, "")}: ${foods}`);
        near += 1;
      } else if (WARNING.test(lines[near])) warnings.add(lines[near]);
    }
    const label = [list, ...warnings].join("\n");
    if (label.length <= LIMITS.label) return label;
  }
  return null;
}

const plain = (text: string) => ` ${text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/bread crumbs/g, "breadcrumbs").replace(/[^a-z0-9]+/g, " ").trim()} `;

/** Shops and cooks use different words for the same shelf. */
const SHELVES = [["breadcrumbs", "crumbs", "panko"], ["broth", "stock", "bouillon"], ["pasta", "spaghetti", "noodles"], ["chocolate", "cocoa"], ["chips", "morsels"], ["butter", "margarine", "spread"]];
const shelfOf = (food: string) => {
  const kind = plain(food).trim().split(" ").at(-1) ?? "";
  return SHELVES.find((shelf) => shelf.includes(kind)) ?? [kind];
};
const names = (page: string, word: string) => page.includes(` ${word} `) || page.includes(` ${word}s `) || (word.endsWith("s") && page.includes(` ${word.slice(0, -1)} `));

/** What we search for and keep it under: the product, and the food it replaces when the name doesn't say. */
export function searchFor(product: string, replaced: string): string {
  const name = plain(product).trim();
  return shelfOf(replaced).some((w) => names(` ${name} `, w)) ? name : `${name} ${plain(replaced).trim()}`;
}

/** Words that make it another product with another label. Skipped unless the cook said them too. */
const VARIANTS = ["free", "organic", "vegan", "keto", "unsalted", "unseasoned", "reduced", "whole"];

/** "Panko" could be any brand, so there's nothing to look up until the cook names one. */
export const isSpecific = (product: string, replaced: string) =>
  plain(product).trim().split(" ").some((w) => w.length > 1 && !shelfOf(replaced).includes(w) && !plain(replaced).includes(` ${w} `));

/** The first page about this product, by every word of its name and the kind of food it is, that shows a whole label. */
export function labelFor(product: string, replaced: string, pages: Page[]): WebLabel | null {
  const name = plain(product).trim().split(" ").filter((w) => w.length > 1);
  if (name.length === 0) return null;
  for (const { url, title, markdown } of pages) {
    const about = plain(`${title} ${url}`);
    // A maker's own site often leaves the brand out of the title: it's in the address.
    const site = URL.parse(url)?.hostname ?? "";
    if (names(about, "recipe") || !shelfOf(replaced).some((w) => names(about, w))) continue;
    if (!name.every((w) => names(about, w) || (w.length > 3 && site.includes(w)))) continue;
    if (VARIANTS.some((w) => names(about, w) && !name.includes(w))) continue;
    const text = labelOn(markdown);
    if (text) return { url, title: title.slice(0, 120), text };
  }
  return null;
}
