import { ConvexError, v } from "convex/values";
import { mutation } from "./_generated/server";
import { parseSwap } from "./lib/swapSentence";
import { answerDish, clean, dishesOf, LIMITS, requireHost, swapIngredient } from "./lib/table";
import { limits } from "./limits";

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
    await limits.limit(ctx, "tableEdit", { key: dinner._id, throws: true });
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

/** Swaps one ingredient. In the same transaction, every answer for its dish expires. */
export const swap = mutation({
  args: { hostKey: v.string(), ingredientId: v.id("ingredients"), product: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const dinner = await requireHost(ctx, args.hostKey);
    await limits.limit(ctx, "tableEdit", { key: dinner._id, throws: true });
    await swapIngredient(ctx, dinner, args.ingredientId, args.product);
    return null;
  },
});

/** Hears a sentence like "I swapped the breadcrumbs". Asks when it could mean more than one thing. */
export const say = mutation({
  args: { hostKey: v.string(), sentence: v.string() },
  returns: v.union(
    v.object({ kind: v.literal("swapped"), ingredientId: v.id("ingredients") }),
    v.object({ kind: v.literal("which"), ingredientIds: v.array(v.id("ingredients")), product: v.union(v.string(), v.null()) }),
    v.object({ kind: v.literal("not_understood") }),
  ),
  handler: async (ctx, args) => {
    const dinner = await requireHost(ctx, args.hostKey);
    await limits.limit(ctx, "tableEdit", { key: dinner._id, throws: true });
    const all = await ctx.db
      .query("ingredients")
      .withIndex("by_dinnerId", (q) => q.eq("dinnerId", dinner._id))
      .take(LIMITS.dishes * LIMITS.ingredients);
    const heard = parseSwap(clean(args.sentence, 300, "what you changed"), all.map((i) => ({ id: i._id, name: i.name })));
    if (!heard || heard.ids.length === 0) return { kind: "not_understood" as const };
    if (heard.ids.length > 1) return { kind: "which" as const, ingredientIds: heard.ids, product: heard.product };
    const [ingredientId] = heard.ids;
    const old = all.find((i) => i._id === ingredientId)!;
    await swapIngredient(ctx, dinner, ingredientId, heard.product ?? old.name);
    return { kind: "swapped" as const, ingredientId };
  },
});

/** Stores a label word for word. Once nothing is waiting, the dish gets new answers at once. */
export const readLabel = mutation({
  args: { hostKey: v.string(), ingredientId: v.id("ingredients"), text: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    const dinner = await requireHost(ctx, args.hostKey);
    await limits.limit(ctx, "tableEdit", { key: dinner._id, throws: true });
    const ingredient = await ctx.db.get("ingredients", args.ingredientId);
    if (!ingredient || ingredient.dinnerId !== dinner._id) throw new ConvexError("That ingredient isn't on this table.");
    const dish = await ctx.db.get("dishes", ingredient.dishId);
    if (!dish) throw new ConvexError("That dish isn't on this table.");
    await ctx.db.patch("ingredients", ingredient._id, { text: clean(args.text, LIMITS.label, "the label") });
    await ctx.db.patch("dishes", dish._id, {
      version: dish.version + 1,
      waitingOn: dish.waitingOn.filter((id) => id !== ingredient._id),
    });
    await answerDish(ctx, dish._id);
    return null;
  },
});
