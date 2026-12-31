import { ConvexError, v } from "convex/values";
import { action, internalAction, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { linesOnPage, recipeFrom, recipeIn, type Recipe } from "./lib/recipe";
import { report } from "./lib/report";
import { isAbout, labelFor, type Page, wholePage } from "./lib/webLabel";
import { lookup } from "./schema";

const TIMEOUT = 30_000;

async function firecrawl<T>(path: "scrape" | "search", body: object): Promise<T> {
  const key = process.env.FIRECRAWL_API_KEY;
  const ask = () => fetch(`https://api.firecrawl.dev/v2/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  let response = await ask();
  // Too many at once. The place in line comes back within seconds, and the table is still waiting.
  for (const wait of [3_000, 9_000]) {
    if (response.status !== 429) break;
    await new Promise((done) => setTimeout(done, wait));
    response = await ask();
  }
  if (!response.ok) throw new Error(`Firecrawl answered ${response.status}`);
  // A page it can't open still answers 200, with a code in place of the data.
  const { data, code } = (await response.json()) as { data?: T; code?: string };
  if (!data) throw new Error(`Firecrawl sent no page (${code ?? "no code"})`);
  return data;
}

const swapped = v.array(v.object({ id: v.id("ingredients"), swaps: v.number() }));

/**
 * Runs right after a swap that named its new product. Firecrawl searches the web and reads the
 * pages it finds, and our own rules copy the ingredient list. The dish stays on hold: this only
 * puts a suggestion in front of the cook, who compares it with the pack.
 */
export const findLabel = internalAction({
  args: { product: v.string(), replaced: v.string(), search: v.string(), swapped },
  returns: v.null(),
  handler: async (ctx, { product, replaced, search, swapped }) => {
    let label: ReturnType<typeof labelFor> = null;
    try {
      const { web = [] } = await firecrawl<{ web?: Partial<Page>[] }>("search", {
        query: `${search} ingredients`, limit: 3, sources: ["web"], country: "US",
        scrapeOptions: { formats: ["markdown"], onlyMainContent: false },
      });
      label = labelFor(product, replaced, web.map((p) => ({ url: p.url ?? "", title: p.title ?? "", markdown: p.markdown ?? "" })));
    } catch (error) {
      await report("label search", error);
    }
    await ctx.runMutation(internal.firecrawl.suggest, { swapped, lookup: label ? { state: "found", search, ...label } : { state: "none" } });
    return null;
  },
});

/**
 * Looks for something else the whole table can be checked against. Two searches run side by side,
 * and every page they bring goes through the same reader as a pack. Nothing here decides who can eat what.
 */
export const findOthers = internalAction({
  args: { findId: v.id("finds"), kind: v.string(), avoids: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, { findId, kind, avoids }) => {
    const queries = [`allergy friendly ${kind} free from top allergens ingredients list`, `buy ${kind} without ${avoids.slice(0, 8).join(" ")} product ingredients`];
    await Promise.all(queries.map(async (query) => {
      try {
        const { web = [] } = await firecrawl<{ web?: Partial<Page>[] }>("search", {
          query, limit: 8, sources: ["web"], country: "US", scrapeOptions: { formats: ["markdown"], onlyMainContent: false },
        });
        const labels = web.flatMap(({ url = "", title = "", markdown = "" }) => {
          const text = isAbout(kind, { url, title }) ? wholePage(markdown) : null;
          return text ? [{ url, title: title.slice(0, 120), text }] : [];
        });
        await ctx.runMutation(internal.finds.land, { findId, pages: web.length, labels });
      } catch (error) {
        await report("find", error);
      }
    }));
    await ctx.runMutation(internal.finds.finish, { findId });
    return null;
  },
});

/** Lands only on the product it was looked up for. Swapped again, undone or already read, it's dropped. */
export const suggest = internalMutation({
  args: { swapped, lookup },
  returns: v.null(),
  handler: async (ctx, args) => {
    for (const { id, swaps } of args.swapped) {
      const ingredient = await ctx.db.get("ingredients", id);
      if (ingredient?.swaps === swaps && ingredient.lookup?.state === "looking") await ctx.db.patch("ingredients", id, { lookup: args.lookup });
    }
    return null;
  },
});

/**
 * Reads a recipe page and hands back its ingredient list for the cook to check. Most sites publish
 * the list for search engines. For the rest, Firecrawl extracts it, and every line it returns has
 * to be on the page word for word.
 */
export const readRecipe = action({
  args: { hostKey: v.string(), url: v.string() },
  returns: v.object({ name: v.string(), ingredients: v.array(v.object({ name: v.string(), line: v.string() })) }),
  handler: async (ctx, args): Promise<Recipe> => {
    const url = publicPage(args.url);
    await ctx.runMutation(internal.limits.spend, { hostKey: args.hostKey, on: "recipe" });
    let recipe: Recipe | null;
    try {
      const page = await firecrawl<{ rawHtml?: string }>("scrape", { url, formats: ["rawHtml"], onlyMainContent: false });
      recipe = recipeIn(page.rawHtml ?? "");
      if (!recipe) {
        const { json, markdown } = await firecrawl<{ json?: { name?: string; ingredients?: string[] }; markdown?: string }>("scrape", {
          url, onlyMainContent: false, formats: ["markdown", { type: "json", schema: RECIPE, prompt: "The recipe's name and every ingredient line, copied word for word." }],
        });
        const lines = json?.ingredients ?? [];
        recipe = linesOnPage(lines, markdown ?? "") ? recipeFrom(json?.name ?? "", lines) : null;
      }
    } catch (error) {
      await report("recipe", error);
      throw new ConvexError("We couldn't open that page. Type the ingredients instead.");
    }
    if (!recipe) throw new ConvexError("We couldn't find an ingredient list on that page. Type it instead.");
    return recipe;
  },
});

const RECIPE = {
  type: "object",
  properties: { name: { type: "string" }, ingredients: { type: "array", items: { type: "string" } } },
  required: ["name", "ingredients"],
};

/** Only ordinary web pages. Firecrawl does the fetching, so nothing here can reach inside Convex. */
function publicPage(value: string): string {
  const url = URL.parse(value.trim());
  if (!url || !/^https?:$/.test(url.protocol) || !url.hostname.includes(".") || url.username || value.length > 500) {
    throw new ConvexError("Paste the full link to the recipe page.");
  }
  return url.href;
}
