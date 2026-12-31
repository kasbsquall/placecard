import { ConvexError, v } from "convex/values";
import type { Doc, Id } from "./_generated/dataModel";
import { mutation, type MutationCtx } from "./_generated/server";
import { answerDish, onTable, swapIngredients } from "./lib/answers";
import { parseSwap } from "./lib/swapSentence";
import { clean, dishesOf, LIMITS, requireHost } from "./lib/table";
import { isKind } from "./lib/webLabel";
import { limitEdit, limits } from "./limits";

/** One ingredient is settled. Once nothing is waiting, the dish gets new answers in the same transaction. */
async function settle(ctx: MutationCtx, dish: Doc<"dishes">, id: Id<"ingredients">) {
  await ctx.db.patch("dishes", dish._id, { version: dish.version + 1, waitingOn: dish.waitingOn.filter((w) => w !== id) });
  await answerDish(ctx, dish._id);
}

/** Puts a dish on the table. An ingredient with no text stays unread until someone reads its label. */
export const add = mutation({
  args: {
    hostKey: v.string(),
    name: v.string(),
    ingredients: v.array(v.object({ name: v.string(), text: v.optional(v.string()) })),
  },
  returns: v.id("dishes"),
  handler: async (ctx, args) => {
    const dinner = await requireHost(ctx, args.hostKey);
    await limitEdit(ctx, "hostEdit", dinner._id);
    if ((await dishesOf(ctx, dinner._id)).length >= LIMITS.dishes) throw new ConvexError("This table is full.");
    if (args.ingredients.length === 0) throw new ConvexError("Add at least one ingredient.");
    if (args.ingredients.length > LIMITS.ingredients) throw new ConvexError(`Add up to ${LIMITS.ingredients} ingredients.`);
    const dishId = await ctx.db.insert("dishes", {
      dinnerId: dinner._id,
      name: clean(args.name, LIMITS.name, "a name for the dish"),
      art: "covered",
      version: 1,
      waitingOn: [],
    });
    for (const { name, text } of args.ingredients) {
      await ctx.db.insert("ingredients", {
        dinnerId: dinner._id,
        dishId,
        name: clean(name, LIMITS.name, "each ingredient's name"),
        ...(text === undefined ? {} : { text: clean(text, LIMITS.label, "the label") }),
      });
    }
    await answerDish(ctx, dishId);
    return dishId;
  },
});

/** Swaps ingredients. In the same transaction, every answer for their dishes expires. */
export const swap = mutation({
  args: { hostKey: v.string(), ingredientIds: v.array(v.id("ingredients")), product: v.optional(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const dinner = await requireHost(ctx, args.hostKey);
    await limits.limit(ctx, "swap", { key: dinner._id, throws: true });
    if (args.ingredientIds.length > LIMITS.dishes) throw new ConvexError(`Swap up to ${LIMITS.dishes} at a time.`);
    await swapIngredients(ctx, dinner, args.ingredientIds, args.product);
    return null;
  },
});

/** Takes back a swap nobody has read a label for. The answers are written again, never revived. */
export const undoSwap = mutation({
  args: { hostKey: v.string(), ingredientId: v.id("ingredients") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const dinner = await requireHost(ctx, args.hostKey);
    await limitEdit(ctx, "hostEdit", dinner._id);
    const { ingredient, dish } = await onTable(ctx, dinner, args.ingredientId);
    if (!dish.waitingOn.includes(ingredient._id)) throw new ConvexError("That label has already been read.");
    await ctx.db.patch("ingredients", ingredient._id, {
      name: ingredient.previousName ?? ingredient.name,
      text: ingredient.previousText,
      swaps: (ingredient.swaps ?? 0) + 1,
      previousName: undefined,
      swappedAt: undefined,
      lookup: undefined,
      previousText: undefined,
    });
    // With another swap still waiting, that one becomes the news on every card.
    const next = dish.waitingOn.filter((w) => w !== ingredient._id).at(-1);
    const waiting = next && (await ctx.db.get("ingredients", next));
    if (waiting && dish.lastSwap) {
      await ctx.db.patch("dishes", dish._id, { lastSwap: { at: waiting.swappedAt ?? dish.lastSwap.at, from: waiting.previousName ?? waiting.name, to: waiting.name } });
    }
    await settle(ctx, dish, ingredient._id);
    return null;
  },
});

/** What a sentence came to: a swap made, a question for the cook, or nothing we could match. */
export const heard = v.union(
  v.object({ kind: v.literal("swapped"), ingredientId: v.id("ingredients") }),
  v.object({ kind: v.literal("which"), ingredientIds: v.array(v.id("ingredients")), product: v.union(v.string(), v.null()) }),
  v.object({ kind: v.literal("not_understood") }),
);

/** Hears a sentence like "I swapped the breadcrumbs". Asks unless it named one ingredient in full. */
export const say = mutation({
  args: { hostKey: v.string(), sentence: v.string() },
  returns: heard,
  handler: async (ctx, args) => {
    const dinner = await requireHost(ctx, args.hostKey);
    await limits.limit(ctx, "swap", { key: dinner._id, throws: true });
    const all = await ctx.db
      .query("ingredients")
      .withIndex("by_dinnerId", (q) => q.eq("dinnerId", dinner._id))
      .take(LIMITS.dishes * LIMITS.ingredients);
    const parsed = parseSwap(clean(args.sentence, 300, "what you changed"), all.map((i) => ({ id: i._id, name: i.name })));
    if (!parsed || parsed.ids.length === 0) return { kind: "not_understood" as const };
    if (!parsed.sure) return { kind: "which" as const, ingredientIds: parsed.ids, product: parsed.product };
    const [ingredientId] = parsed.ids;
    await swapIngredients(ctx, dinner, [ingredientId], parsed.product ?? undefined);
    return { kind: "swapped" as const, ingredientId };
  },
});

/**
 * A pack is being opened. If its label isn't the one on the table, that is a swap, whether or not
 * anyone thought to say so. The cook says which dishes it goes in, and those wait until the label
 * has been compared with the pack.
 */
export const openPack = mutation({
  args: { hostKey: v.string(), code: v.string(), ingredientIds: v.optional(v.array(v.id("ingredients"))) },
  returns: v.union(
    v.object({ kind: v.literal("same") }),
    v.object({ kind: v.literal("swapped"), ingredientId: v.id("ingredients") }),
    v.object({ kind: v.literal("which"), ingredientIds: v.array(v.id("ingredients")), likely: v.boolean() }),
  ),
  handler: async (ctx, args) => {
    const dinner = await requireHost(ctx, args.hostKey);
    await limits.limit(ctx, "swap", { key: dinner._id, throws: true });
    const pack = await ctx.db.query("products").withIndex("by_code", (q) => q.eq("code", args.code)).unique();
    if (!pack) throw new ConvexError("Scan that pack again.");
    if (args.ingredientIds) {
      const chosen = [...new Set(args.ingredientIds)].slice(0, LIMITS.dishes);
      if (chosen.length === 0) throw new ConvexError("Choose what this pack is for.");
      for (const id of chosen) await onTable(ctx, dinner, id);
      await swapIngredients(ctx, dinner, chosen, pack.name.slice(0, LIMITS.name), { title: pack.name, url: `https://world.openfoodfacts.org/product/${pack.code}`, text: pack.text });
      return { kind: "swapped" as const, ingredientId: chosen[0] };
    }
    const all = await ctx.db.query("ingredients").withIndex("by_dinnerId", (q) => q.eq("dinnerId", dinner._id)).take(LIMITS.dishes * LIMITS.ingredients);
    const alike = all.filter((i) => isKind(i.kind ?? i.name, pack.name));
    const isThis = (text?: string) => text?.trim() === pack.text.trim();
    const waiting = alike.find((i) => i.text === undefined && i.lookup?.state === "found" && isThis(i.lookup.text));
    const others = alike.filter((i) => i !== waiting && !isThis(i.text));
    if (alike.length > 0 && others.length === 0) return waiting ? { kind: "swapped" as const, ingredientId: waiting._id } : { kind: "same" as const };
    return { kind: "which" as const, ingredientIds: (others.length > 0 ? others : all).map((i) => i._id), likely: others.length > 0 };
  },
});

/** Stores a label word for word. Once nothing is waiting, the dish gets new answers at once. */
export const readLabel = mutation({
  args: { hostKey: v.string(), ingredientId: v.id("ingredients"), swaps: v.number(), text: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const dinner = await requireHost(ctx, args.hostKey);
    await limitEdit(ctx, "hostEdit", dinner._id);
    const { ingredient, dish } = await onTable(ctx, dinner, args.ingredientId);
    if ((ingredient.swaps ?? 0) !== args.swaps) throw new ConvexError("This was swapped again while you were typing. Read the newest label.");
    const text = clean(args.text, LIMITS.label, "the label");
    // Only a label a cook confirmed as it stands is kept for other tables.
    if (ingredient.lookup?.state === "found" && ingredient.lookup.text.trim() === text) {
      const { search, title, url } = ingredient.lookup;
      const kept = await ctx.db.query("webLabels").withIndex("by_search", (q) => q.eq("search", search)).first();
      if (!kept) await ctx.db.insert("webLabels", { search, title, url, text, fetchedAt: Date.now() });
    }
    await ctx.db.patch("ingredients", ingredient._id, { text, lookup: undefined });
    await settle(ctx, dish, ingredient._id);
    return null;
  },
});
