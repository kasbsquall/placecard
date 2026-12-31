import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, mutation, query, type QueryCtx } from "./_generated/server";
import { onTable, swapIngredients } from "./lib/answers";
import { answerFor } from "./lib/reading";
import { DAY, dinnerByHost, guestsOf, requireHost } from "./lib/table";
import { productName } from "./lib/webLabel";
import { limitEdit, limits } from "./limits";

// "Find one for this table": when a label flags someone, Placecard goes and looks for another product.
// Every label it brings back is read by the same rules as a pack, for every guest at the table.

const MOST = 12;
const label = v.object({ title: v.string(), url: v.string(), text: v.string() });

/** What this table needs: the kind of food, and everything anyone at it avoids. */
async function need(ctx: QueryCtx, dinner: Doc<"dinners">, ingredient: Doc<"ingredients">) {
  const guests = await guestsOf(ctx, dinner._id);
  const avoids = [...new Set(guests.flatMap((g) => g.avoids))].sort();
  const kind = (ingredient.kind ?? ingredient.name).toLowerCase();
  return { guests, avoids, kind, search: `${kind} | ${avoids.join(", ")}` };
}

const findBy = (ctx: QueryCtx, search: string) => ctx.db.query("finds").withIndex("by_search", (q) => q.eq("search", search)).unique();

/** Starts looking, unless another table already asked for the same thing this month. */
export const start = mutation({
  args: { hostKey: v.string(), ingredientId: v.id("ingredients") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const dinner = await requireHost(ctx, args.hostKey);
    const { ingredient } = await onTable(ctx, dinner, args.ingredientId);
    const { kind, avoids, search } = await need(ctx, dinner, ingredient);
    if (avoids.length === 0) throw new ConvexError("No one at this table has listed anything to avoid yet.");
    const kept = await findBy(ctx, search);
    if (kept && (!kept.done || (kept.options.length > 0 && kept.fetchedAt > Date.now() - 30 * DAY))) return null;
    await limits.limit(ctx, "find", { key: dinner._id, throws: true });
    if (!(await limits.limit(ctx, "allFind")).ok) throw new ConvexError("Placecard has used today's searches. Try again tomorrow, or type the product you have in mind.");
    if (kept) await ctx.db.delete("finds", kept._id);
    const findId = await ctx.db.insert("finds", { search, done: false, pages: 0, options: [], fetchedAt: Date.now() });
    await ctx.scheduler.runAfter(0, internal.firecrawl.findOthers, { findId, kind, avoids });
    // If the search never comes back, the cook isn't left waiting for it.
    await ctx.scheduler.runAfter(75_000, internal.finds.finish, { findId });
    return null;
  },
});

/** The labels found so far, read live for the guests at this table now. Whoever sits down later is counted too. */
export const of = query({
  args: { hostKey: v.string(), ingredientId: v.id("ingredients") },
  returns: v.union(v.null(), v.object({
    kind: v.string(), done: v.boolean(), pages: v.number(), guests: v.number(),
    options: v.array(v.object({ name: v.string(), url: v.string(), text: v.string(), flagged: v.array(v.object({ name: v.string(), hits: v.array(v.object({ avoid: v.string(), quote: v.string() })) })) })),
  })),
  handler: async (ctx, args) => {
    const dinner = await dinnerByHost(ctx, args.hostKey);
    const ingredient = dinner && (await ctx.db.get("ingredients", args.ingredientId));
    if (!dinner || !ingredient || ingredient.dinnerId !== dinner._id) return null;
    const { guests, kind, search } = await need(ctx, dinner, ingredient);
    const find = await findBy(ctx, search);
    if (!find) return null;
    const options = find.options.map(({ title, url, text }) => ({
      name: productName(title, url),
      url,
      text,
      flagged: guests
        .map((g) => ({ name: g.name, hits: answerFor(g.avoids, [{ id: ingredient._id, name: productName(title, url), text }]).hits.map(({ avoid, quote }) => ({ avoid, quote })) }))
        .filter((g) => g.hits.length > 0),
    }));
    return { kind, done: find.done, pages: find.pages, guests: guests.length, options: options.sort((a, b) => a.flagged.length - b.flagged.length) };
  },
});

/** Swaps to one of them. It's a swap like any other: answers expire and the dish waits for the real pack. */
export const use = mutation({
  args: { hostKey: v.string(), ingredientId: v.id("ingredients"), url: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const dinner = await requireHost(ctx, args.hostKey);
    await limitEdit(ctx, "hostEdit", dinner._id);
    const { ingredient } = await onTable(ctx, dinner, args.ingredientId);
    const find = await findBy(ctx, (await need(ctx, dinner, ingredient)).search);
    const option = find?.options.find((o) => o.url === args.url);
    if (!option) throw new ConvexError("The guest list changed, so that search is out of date. Look again.");
    await swapIngredients(ctx, dinner, [ingredient._id], productName(option.title, option.url), option);
    return null;
  },
});

/** Labels arrive a search at a time, so the cook sees them land. */
export const land = internalMutation({
  args: { findId: v.id("finds"), pages: v.number(), labels: v.array(label) },
  returns: v.null(),
  handler: async (ctx, { findId, pages, labels }) => {
    const find = await ctx.db.get("finds", findId);
    if (!find) return null;
    const options = [...find.options];
    for (const found of labels) if (!options.some((o) => o.url === found.url || o.text === found.text)) options.push(found);
    await ctx.db.patch("finds", findId, { pages: find.pages + pages, options: options.slice(0, MOST) });
    return null;
  },
});

export const finish = internalMutation({
  args: { findId: v.id("finds") },
  returns: v.null(),
  handler: async (ctx, { findId }) => {
    if (await ctx.db.get("finds", findId)) await ctx.db.patch("finds", findId, { done: true });
    return null;
  },
});
