import { MAJOR } from "./foods";
import { findIn } from "./reading";
import { LIMITS, tidy } from "./table";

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
const MADE = "(?:manufactured|made|processed|produced|packaged|packed|prepared)";
const WARNING = new RegExp(`^(?:contains\\b(?!:?\\s*(?:\\d|less|one or more))|may (?:also )?(?:contain|be ${MADE})|allerg|warning|traces|cross.?contaminat|shared (?:equipment|facility)|not suitable for|${MADE} (?:in|on)\\b|(?:this|these|our) (?:products?|items?|foods?|snacks?)\\b.{0,20}\\b(?:contains?|may|${MADE})\\b)`, "i");
/** "Contains 2% or less of: ..." starts like a warning, but it's the end of the list. */
const SMALL_PRINT = /^contains:?\s*(?:\d+\s*%|less|one or more)/i;
/** A title such as "Allergen information:", with the foods on the next line. */
const WARNING_TITLE = /^(?:contains|may contain|warnings?|(?:potential |possible |food |known )?allerg\w*(?:\s+(?:info(?:rmation)?|statement|warning|advice))?)\s*:?$/i;
const STOP = /^(?:nutrition|serving|calories|about \d+ servings|amount|directions|description|related|foods related|fast answers|prep(?:aration)?\b|reviews)/i;
/** A second list with its own name, still part of the same product. */
const PART = /^(?:topping|filling|crust|sauce|coating|frosting|icing|glaze|seasoning|dressing|dough|base)\b.{0,20}$/i;
/** How far an allergen line can be from the list. Some pages put it after the nutrition table, a few in a section above. */
const NEARBY = 120;
const BEFORE = 40;

const namesFood = (line: string) => line.length <= 80 && MAJOR.some((food) => findIn(line, food).length > 0);
/** "NONFAT" on one line and "MILK" on the next. */
const isWrapped = (list: string, line: string) =>
  !/\.$/.test(list) && list === list.toUpperCase() && line === line.toUpperCase() && line.split(" ").length <= 3 && namesFood(line);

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
  const lines = words(tidy(markdown.slice(0, 400_000)));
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
      if (isWhole(list) && !lines[next].includes(",") && !SMALL_PRINT.test(lines[next]) && !/^\p{Ll}/u.test(lines[next]) && !isWrapped(list, lines[next]) && !PART.test(lines[next])) break;
      list += `\n${lines[next]}`;
      next += 1;
    }
    // A short line naming a food right under an unfinished list is most likely the rest of it.
    const below = lines.slice(next, next + 4);
    const end = below.findIndex((l) => WARNING.test(l) || STOP.test(l) || HEADING.test(l));
    if (!/[.!)]$/.test(list) && below.slice(0, end === -1 ? 4 : end).some(namesFood)) return null;
    if (!isWhole(list) || isGlued(list) || FOLDED.test(`${list} ${lines[next] ?? ""}`)) continue;

    const warnings = new Set(lines.slice(Math.max(0, i - BEFORE), i).filter((l) => WARNING.test(l) && namesFood(l)));
    for (let near = next; near < Math.min(lines.length, next + NEARBY); near += 1) {
      if (!WARNING.test(lines[near])) continue;
      let warning = lines[near];
      if (WARNING_TITLE.test(warning)) {
        const foods = lines[near + 1];
        if (!foods || STOP.test(foods)) return null;
        if (WARNING.test(foods)) continue;
        warning = `${warning.replace(/\s*:$/, "")}: ${foods}`;
        near += 1;
      }
      // Foods under it, one per line, belong to the same warning.
      while (!/\.$/.test(warning) && lines[near + 1] && !WARNING.test(lines[near + 1]) && namesFood(lines[near + 1])) {
        near += 1;
        warning += `\n${lines[near]}`;
      }
      if (!isWhole(warning)) return null;
      warnings.add(warning);
    }
    const label = [list, ...warnings].join("\n");
    if (label.length <= LIMITS.label) return label;
  }
  return null;
}

const PLACE = "(?:equipment|machinery|facilit(?:y|ies)|(?:production |processing )?lines?|plants?|factor(?:y|ies)|baker(?:y|ies)|kitchens?)";
const SHARED = new RegExp(`\\b(?:traces?|alongside|next to|(?:is|are) (?:present|handled)|ensure|strive|cross.?conta\\w+|contact with|not suitable for|guarantee|allerg(?:y|ies|ic|ens?)(?![- ]friendly)|(?:shared|same) (?:\\w+ )?${PLACE}|${PLACE} (?:that|which|shared|with|where|also|uses?)|also (?:process|handle|make|use|pack|run)\\w*|${MADE} (?:in|on) (?:a |an |the )?${PLACE})\\b`, "i");
/** These name what they warn about, whatever food it is: "May contain mustard." */
const NAMES_IT = /\bmay (?:also )?contain\b|^contains\b/i;
/** "Does not contain wheat, soy or eggs" in the shop's own words. It's no warning, unless the same sentence hedges. */
const ABSENT = /\b(?:(?:does|do) ?(?:not|n't) contain|contains? no|made (?:without|with no)|free (?:from|of))\b/i;
const HEDGED = new RegExp(`\\b(?:may|might|could|can|cannot|but|however|except|although|though|unless|traces?|contact|guarantee|promise|ensure|certif\\w+|none|never|uses?|used|also|not (?!contain)|(?!don|doesn)\\w+n't|contains?(?! no| any)(?<!(?:not|n't) contain)|with (?!no\\b)|${PLACE})\\b`, "i");
/** After the denial, only foods and the few words that hold such a list together. Anything else could be the start of a warning. */
const LISTED = /\b(?:and|or|any|no|of|the|as|such|like|from|including|includes?|ingredients?|foods?|derived|derivat(?:es?|ives?)|products?|top|major|main|common|big|eight|nine|\d+|allergens?|gluten|wheat|cereals?|milk|dairy|casein|lactose|eggs?|fish|shell ?fish|crustaceans?|molluscs?|(?:tree ?)?nuts?|peanuts?|soy(?:a|beans?)?|sesame|seeds?|corn|mustard|celery|sulfites?|artificial|flavou?rs?|colou?rs?|preservatives|gmos?)\b/gi;
const FOOD = /\b(?:gluten|wheat|milk|dairy|eggs?|fish|shell ?fish|nuts?|peanuts?|soy|sesame)\b/i;
const isAbsent = (said: string) => {
  const claim = ABSENT.exec(said);
  if (!claim || HEDGED.test(said.replace(/\u2019/g, "'"))) return false;
  const after = said.slice(claim.index + claim[0].length);
  const end = after.search(/\(/) === -1 ? after.search(/\)|\s[-\u2013\u2014]\s/) : -1;
  const [list, tail] = end === -1 ? [after, ""] : [after.slice(0, end), after.slice(end)];
  return !FOOD.test(said.slice(0, claim.index)) && !/\ballergens?\s*:/i.test(list) && !/\p{L}/u.test(list.replace(LISTED, " ")) && !SHARED.test(tail) && !/\b(?:made|packed|present|handled)\b(?! (?:with )?no)/i.test(tail);
};
const ONE_LIST = /\bingredients?\s*:\s*(.+)$/i;

/**
 * The label, plus every warning anywhere else on the page. A page can keep "Made on equipment that also
 * processes milk" far from the list, and nobody has the pack in hand yet when we suggest a product.
 * It can pick up a neighbor's warning too. That only ever flags more. Two different lists on one page
 * could be two flavors, so there's no suggestion.
 */
export function wholePage(markdown: string): string | null {
  const label = labelOn(markdown);
  if (!label) return null;
  const lines = words(tidy(markdown.slice(0, 400_000)));
  const same = plain(label);
  const lists = lines.flatMap((line, i) => (HEADING.test(line.slice(0, LIMITS.label + 40)) ? [HEADING.exec(line)?.[1]?.trim() || (lines[i + 1] ?? "")] : [ONE_LIST.exec(line)?.[1] ?? ""]));
  if (lists.some((l) => isList(l) && !FOLDED.test(l) && !same.includes(plain(l).trim()))) return null;

  const more = new Set<string>();
  for (const [i, line] of lines.entries()) {
    if (WARNING_TITLE.test(line) || (/:$/.test(line) && (/\bcontains?\s*:$/i.test(line) || SHARED.test(line)))) {
      const under = lines.slice(i + 1, i + 12);
      // Under "May contain:" any short line counts, since mustard isn't one of the nine.
      const end = under.findIndex((l) => (/contains?\s*:?$/i.test(line) ? l.length > 30 || STOP.test(l) || HEADING.test(l) : !namesFood(l)));
      const foods = under.slice(0, end === -1 ? under.length : end);
      if (foods.length > 0) more.add(`${line.replace(/\s*:$/, "")}: ${foods.join(", ")}`);
      continue;
    }
    for (const said of line.split(/(?<=[.!?]["\u201d]?)(?<!\b(?:Inc|Co|Ltd|Corp|Dr|Mr|Mrs|St|No|approx)\.)\s+/i)) {
      // "Packaging may contain additional information" isn't about food.
      if (/\bmay contain (?:more|additional)\b/i.test(said) && !MAJOR.some((food) => findIn(said, food).length > 0)) continue;
      if (isAbsent(said)) continue;
      if (said.length <= 400 && (NAMES_IT.test(said) || (SHARED.test(said) && MAJOR.some((food) => findIn(said, food).length > 0)))) more.add(said);
    }
  }
  const all = [label, ...[...more].filter((s) => !label.includes(s))].join("\n");
  return all.length <= LIMITS.label ? all : null;
}

const plain = (text: string) => ` ${text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/bread crumbs/g, "breadcrumbs").replace(/[^a-z0-9]+/g, " ").trim()} `;

/** Shops and cooks use different words for the same shelf. */
const SHELVES = [["breadcrumbs", "crumbs", "panko"], ["broth", "stock", "bouillon"], ["pasta", "spaghetti", "noodles"], ["chocolate", "cocoa"], ["chips", "morsels"], ["butter", "margarine", "spread"]];
const shelfOf = (food: string) => {
  const kind = plain(food).trim().split(" ").at(-1) ?? "";
  return SHELVES.find((shelf) => shelf.includes(kind)) ?? [kind];
};
const names = (page: string, word: string) => page.includes(` ${word} `) || page.includes(` ${word}s `) || (word.endsWith("s") && page.includes(` ${word.slice(0, -1)} `));

/** The same kind of food, by any of its names: "Panko" for breadcrumbs. */
export const isKind = (kind: string, product: string) => shelfOf(kind).some((w) => names(plain(product), w));

/** Articles, cases for restaurants, and shops abroad: nothing there can be bought for tonight. */
const NOT_FOR_TONIGHT = /\?$|\b(?:recipes?|best|taste test|reviews?|how to|vs|per case|case of|\d+ ?pcs|\d+ ?kg)\b/i;
const ABROAD = /\.(?:uk|au|nz|ie|ca|in|sg|za|eu)$/i;

/** Other food with this one in its name: peanut butter isn't butter, and crusted shrimp isn't breadcrumbs. */
const ANOTHER_FOOD = /\b(?:peanut|almond|cashew|nut|seed|sunflower|apple|cookie|body|shea|cocoa) butter\b|\bbutter (?:chicken|beans?|lettuce|crackers?|cookies?|popcorn)\b|\b(?:crusted|breaded|coated|flavou?red)\b/;

/** A US shop's or maker's page about this kind of food, whatever the brand. */
export const isAbout = (kind: string, { title, url }: Pick<Page, "title" | "url">) => {
  const about = plain(`${title} ${url}`);
  const other = ANOTHER_FOOD.exec(plain(title))?.[0];
  if (other && !plain(kind).includes(other)) return false;
  return !NOT_FOR_TONIGHT.test(title.trim()) && !names(about, "recipe") && !ABROAD.test(URL.parse(url)?.hostname ?? "") && shelfOf(kind).some((w) => names(about, w));
};

const SHOP = /shop|store|market|farm|grocer|food|mart|shipt|kroger|target|amazon|heb|instacart|safeway|publix|wegmans|ralphs|qfc|costco|vitacost|iherb|thrive/i;

/** A page title down to the product: "Real Panko Original | Aleia's" with the shop's own name taken off. */
export function productName(title: string, url: string): string {
  const [first, ...rest] = title.split(/\s+[|\u2013\u2014]\s+|\s+-\s+/).map((part) => part.replace(/\s+/g, " ").trim()).filter(Boolean);
  const page = URL.parse(url);
  const site = (page?.hostname ?? "").replace(/^www\./, "").split(".")[0];
  // Some shops title every page with their own name. The address still says what's on it.
  if (!first || plain(first).replace(/ /g, "") === site) {
    const slug = (page?.pathname ?? "").split("/").filter((part) => part.split("-").length > 2).at(-1) ?? "";
    const said = slug.replace(/-/g, " ").trim().slice(0, 60);
    return said ? said[0].toUpperCase() + said.slice(1) : first || "This product";
  }
  // A shop puts its own name on everything it sells, so only a maker's name is kept.
  const maker = SHOP.test(site) ? "" : rest.find((part) => site.length > 3 && plain(part).replace(/ /g, "").includes(site)) ?? "";
  const brand = maker && !plain(first).includes(plain(maker).trim().split(" ")[0]) ? `${maker.split(" ")[0]} ` : "";
  const name = `${brand}${first}`.slice(0, 60).trim();
  return name[0].toUpperCase() + name.slice(1);
}

/** What we search for and keep it under: the product, and the food it replaces when the name doesn't say. */
export function searchFor(product: string, replaced: string): string {
  const name = plain(product).trim();
  return shelfOf(replaced).some((w) => names(` ${name} `, w)) ? name : `${name} ${plain(replaced).trim()}`;
}

/** Words that make it another product with another label. Skipped unless the cook said them too. */
const VARIANTS = ["free", "organic", "vegan", "keto", "unsalted", "unseasoned", "reduced", "whole", "creamy"];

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
