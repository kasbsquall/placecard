import { ConvexError, v } from "convex/values";
import { action } from "./_generated/server";
import { internal } from "./_generated/api";
import { recipeIn } from "./lib/recipe";

const SCRAPE = "https://api.firecrawl.dev/v2/scrape";
const TIMEOUT = 25_000;

/**
 * Reads a recipe page with Firecrawl and hands back its ingredient list for the cook to check.
 * Nothing goes on the table from here, and every ingredient still needs its own label read.
 */
export const readRecipe = action({
  args: { hostKey: v.string(), url: v.string() },
  returns: v.object({ name: v.string(), ingredients: v.array(v.object({ name: v.string(), line: v.string() })) }),
  handler: async (ctx, args) => {
    const url = publicPage(args.url);
    await ctx.runMutation(internal.limits.spend, { hostKey: args.hostKey, on: "recipe" });
    const key = process.env.FIRECRAWL_API_KEY;
    let html = "";
    try {
      const response = await fetch(SCRAPE, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(key ? { Authorization: `Bearer ${key}` } : {}) },
        // The raw page keeps the recipe data that sites publish for search engines.
        body: JSON.stringify({ url, formats: ["rawHtml"], onlyMainContent: false }),
        signal: AbortSignal.timeout(TIMEOUT),
      });
      if (!response.ok) throw new Error(`Firecrawl answered ${response.status}`);
      html = ((await response.json()) as { data?: { rawHtml?: string } }).data?.rawHtml ?? "";
    } catch (error) {
      console.error("recipe", error instanceof Error ? error.message : "failed");
      throw new ConvexError("We couldn't open that page. Type the ingredients instead.");
    }
    const recipe = recipeIn(html);
    if (!recipe) throw new ConvexError("We couldn't find an ingredient list on that page. Type it instead.");
    return recipe;
  },
});

/** Only ordinary web pages. Firecrawl does the fetching, so nothing here can reach inside Convex. */
function publicPage(value: string): string {
  const url = URL.parse(value.trim());
  if (!url || !/^https?:$/.test(url.protocol) || !url.hostname.includes(".") || url.username || value.length > 500) {
    throw new ConvexError("Paste the full link to the recipe page.");
  }
  return url.href;
}
