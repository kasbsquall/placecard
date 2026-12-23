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
const WARNING = /^(?:contains\b|may (?:also )?contain|allergen|allergy|manufactured (?:in|on)|made (?:in a|on))/i;
const STOP = /^(?:nutrition|serving|calories|about \d+ servings|amount)/i;

/** A real list has commas, which menus don't. One with an open bracket was cut short, and the rest could name a food. */
const isWhole = (line: string) => [["(", ")"], ["[", "]"]].every(([open, close]) => line.split(open).length === line.split(close).length);
const isList = (line: string) => isWhole(line) && line.length >= 12 && line.length <= LIMITS.label && line.split(",").length >= 3;

/**
 * Finds a product's label on a page: the list under "Ingredients", and any allergen lines right
 * after it. The words are copied as they stand. No model writes or fixes them.
 */
export function labelOn(markdown: string): string | null {
  const lines = words(markdown.slice(0, 400_000));
  for (const [i, line] of lines.entries()) {
    const heading = HEADING.exec(line.slice(0, LIMITS.label + 40));
    if (!heading) continue;
    const at = heading[1]?.trim() ? i : i + 1;
    const list = heading[1]?.trim() || (HEADING.exec(lines[at] ?? "")?.[1] ?? lines[at] ?? "");
    if (!isList(list)) continue;
    const text = [list];
    for (let next = at + 1; next < Math.min(lines.length, at + 7) && !STOP.test(lines[next]); next += 1) {
      if (!WARNING.test(lines[next])) continue;
      // Some pages put "Contains" on its own line and the foods on the next.
      text.push(/^(?:contains|may contain|allergens?)\s*:?$/i.test(lines[next]) ? `${lines[next].replace(/:$/, "")}: ${lines[(next += 1)] ?? ""}` : lines[next]);
    }
    const label = text.join("\n");
    if (label.length <= LIMITS.label) return label;
  }
  return null;
}

const plain = (text: string) => ` ${text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/bread crumbs/g, "breadcrumbs").replace(/[^a-z0-9]+/g, " ").trim()} `;

/** What we search for and keep it under: the product, and the food it replaces when the name doesn't say. */
export function searchFor(product: string, replaced: string): string {
  const name = plain(product).trim();
  return plain(replaced).trim().split(" ").every((w) => name.includes(w)) ? name : `${name} ${plain(replaced).trim()}`;
}

/** The first page that is about this product, by every word of its name, and shows a label. */
export function labelFor(product: string, pages: Page[]): WebLabel | null {
  const name = plain(product).trim().split(" ").filter((w) => w.length > 1);
  if (name.length === 0) return null;
  for (const { url, title, markdown } of pages) {
    const about = plain(`${title} ${url}`);
    // A maker's own site often leaves the brand out of the title: it's in the address.
    const site = URL.parse(url)?.hostname ?? "";
    if (!name.every((w) => about.includes(` ${w} `) || about.includes(` ${w}s `) || (w.length > 3 && site.includes(w)))) continue;
    const text = labelOn(markdown);
    if (text) return { url, title: title.slice(0, 120), text };
  }
  return null;
}
