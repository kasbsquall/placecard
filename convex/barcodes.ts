import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { action, internalMutation, internalQuery } from "./_generated/server";
import { labelFrom, realBarcode } from "./lib/barcode";
import { report } from "./lib/report";
import { DAY } from "./lib/table";

const PRODUCT = "https://world.openfoodfacts.org/api/v2/product";
const FIELDS = "product_name,brands,lang,ingredients_text,ingredients_text_en,allergens_tags,traces_tags,last_modified_t";
const FRESH = 7 * DAY;

const found = v.object({ code: v.string(), name: v.string(), text: v.string(), updatedAt: v.number() });

/**
 * Finds the label behind a barcode in Open Food Facts, which people fill in by hand. The cook
 * checks it against the pack in their hand before it counts, so this only saves the typing.
 */
export const find = action({
  args: { hostKey: v.string(), barcode: v.string() },
  returns: found,
  handler: async (ctx, args): Promise<{ code: string; name: string; text: string; updatedAt: number }> => {
    const code = realBarcode(args.barcode);
    if (!code) throw new ConvexError("That number doesn't add up. Check the digits under the bars.");
    const known: Doc<"products"> | null = await ctx.runQuery(internal.barcodes.known, { code });
    const saved = known !== null && known.fetchedAt > Date.now() - FRESH;
    await ctx.runMutation(internal.limits.spend, { hostKey: args.hostKey, on: "barcode", saved });
    if (saved) return pick(known);

    let label: ReturnType<typeof labelFrom>;
    try {
      const response = await fetch(`${PRODUCT}/${code}.json?fields=${FIELDS}`, {
        headers: { "User-Agent": "Placecard/1.0" },
        signal: AbortSignal.timeout(12_000),
      });
      if (!response.ok && response.status !== 404) throw new Error(`Open Food Facts answered ${response.status}`);
      label = labelFrom(await response.json());
    } catch (error) {
      await report("barcode", error);
      throw new ConvexError("We couldn't look that up right now. Copy the label instead.");
    }
    if (!label) throw new ConvexError("There's no ingredient list in English for that barcode. Copy the label instead.");
    await ctx.runMutation(internal.barcodes.remember, { code, ...label });
    return { code, ...label };
  },
});

const pick = ({ code, name, text, updatedAt }: Doc<"products">) => ({ code, name, text, updatedAt });

export const known = internalQuery({
  args: { code: v.string() },
  handler: (ctx, { code }) => ctx.db.query("products").withIndex("by_code", (q) => q.eq("code", code)).unique(),
});

export const remember = internalMutation({
  args: found.fields,
  returns: v.null(),
  handler: async (ctx, label) => {
    const old = await ctx.db.query("products").withIndex("by_code", (q) => q.eq("code", label.code)).unique();
    const product = { ...label, fetchedAt: Date.now() };
    if (old) await ctx.db.replace("products", old._id, product);
    else await ctx.db.insert("products", product);
    return null;
  },
});

/** Labels past their week, or their month for ones from the web, go a batch at a time. */
export const forget = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const old = await ctx.db.query("products").withIndex("by_fetchedAt", (q) => q.lt("fetchedAt", Date.now() - FRESH)).take(200);
    for (const product of old) await ctx.db.delete("products", product._id);
    const web = await ctx.db.query("webLabels").withIndex("by_fetchedAt", (q) => q.lt("fetchedAt", Date.now() - 30 * DAY)).take(200);
    for (const label of web) await ctx.db.delete("webLabels", label._id);
    const finds = await ctx.db.query("finds").withIndex("by_fetchedAt", (q) => q.lt("fetchedAt", Date.now() - 30 * DAY)).take(50);
    for (const find of finds) await ctx.db.delete("finds", find._id);
    if (old.length === 200 || web.length === 200 || finds.length === 50) await ctx.scheduler.runAfter(0, internal.barcodes.forget, {});
    return null;
  },
});
