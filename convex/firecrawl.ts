import { ConvexError, v } from "convex/values";
import { action, internalAction, internalMutation } from "./_generated/server";
import { internal } from "./_generated/api";
import { linesOnPage, recipeFrom, recipeIn, type Recipe } from "./lib/recipe";
import { labelFor, type Page } from "./lib/webLabel";
import { lookup } from "./schema";

const TIMEOUT = 30_000;

async function firecrawl<T>(path: "scrape" | "search", body: object): Promise<T> {
  const key = process.env.FIRECRAWL_API_KEY;
  const response = await fetch(`https://api.firecrawl.dev/v2/${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(TIMEOUT),
  });
  if (!response.ok) throw new Error(`Firecrawl answered ${response.status}`);
  return ((await response.json()) as { data: T }).data;
}

const swapped = v.array(v.object({ id: v.id("ingredients"), swaps: v.number() }));

/**
 * Runs right after a swap that named its new product. Firecrawl searches the web and reads the
 * pages it finds, and our own rules copy the ingredient list. The dish stays on hold: this only
 * puts a suggestion in front of the cook, who compares it with the pack.
 */
export const findLabel = internalAction({
  args: { product: v.string(), search: v.string(), swapped },
  returns: v.null(),
  handler: async (ctx, { product, search, swapped }) => {
    let label: ReturnType<typeof labelFor> = null;
    try {
      const { web = [] } = await firecrawl<{ web?: Partial<Page>[] }>("search", {
        query: `${search} ingredients`, limit: 3, sources: ["web"], country: "US",
        scrapeOptions: { formats: ["markdown"], onlyMainContent: false },
      });
      label = labelFor(product, web.map((p) => ({ url: p.url ?? "", title: p.title ?? "", markdown: p.markdown ?? "" })));
    } catch (error) {
      console.error("label search", error instanceof Error ? error.message : "failed");
    }
    await ctx.runMutation(internal.firecrawl.suggest, { search, swapped, lookup: label ? { state: "found", ...label } : { state: "none" } });
    return null;
  },
});

/** Lands only on the product it was looked up for. Swapped again, undone or already read, it's dropped. */
export const suggest = internalMutation({
  args: { search: v.string(), swapped, lookup },
  returns: v.null(),
  handler: async (ctx, args) => {
    if (args.lookup.state === "found") {
      const { title, url, text } = args.lookup;
      await ctx.db.insert("webLabels", { search: args.search, title, url, text, fetchedAt: Date.now() });
    }
    for (const { id, swaps } of args.swapped) {
      const ingredient = await ctx.db.get("ingredients", id);
      if (ingredient?.swaps === swaps && ingredient.text === undefined) await ctx.db.patch("ingredients", id, { lookup: args.lookup });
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
      console.error("recipe", error instanceof Error ? error.message : "failed");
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
