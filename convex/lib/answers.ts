import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { answerFor } from "./reading";
import { clean, fail, guestsOf, ingredientsOf, LIMITS } from "./table";

// The rule the app is built on: an answer counts only while its version is its dish's version.

/** Every answer the dish had stops counting: its version moved and theirs didn't. */
export async function swapIngredient(ctx: MutationCtx, dinner: Doc<"dinners">, id: Id<"ingredients">, product?: string) {
  const { ingredient, dish } = await onTable(ctx, dinner, id);
  const name = product === undefined ? ingredient.name : clean(product, LIMITS.name, "the new product");
  const wasRead = ingredient.text !== undefined;
  await ctx.db.patch("ingredients", id, {
    name,
    text: undefined,
    swaps: (ingredient.swaps ?? 0) + 1,
    previousName: wasRead ? ingredient.name : (ingredient.previousName ?? ingredient.name),
    previousText: ingredient.text ?? ingredient.previousText,
  });
  await ctx.db.patch("dishes", dish._id, {
    version: dish.version + 1,
    waitingOn: [...new Set([...dish.waitingOn, id])],
    lastSwap: { from: ingredient.name, to: name, at: Date.now() },
  });
}

/**
 * Writes this dish's answers at its current version. Does nothing while a swapped label is
 * waiting to be read: the old answers stay behind at their old version, which is what expires them.
 */
export async function answerDish(ctx: MutationCtx, dishId: Id<"dishes">, only?: Doc<"guests">) {
  const dish = await ctx.db.get("dishes", dishId);
  if (!dish || dish.waitingOn.length > 0) return;
  const read = (await ingredientsOf(ctx, dishId)).map((i) => ({ id: i._id, name: i.name, text: i.text }));
  for (const guest of only ? [only] : await guestsOf(ctx, dish.dinnerId)) {
    const verdict = answerFor(guest.avoids, read);
    const old = await ctx.db
      .query("answers")
      .withIndex("by_dishId_and_guestId", (q) => q.eq("dishId", dishId).eq("guestId", guest._id))
      .unique();
    const answer = { dinnerId: dish.dinnerId, dishId, guestId: guest._id, version: dish.version, ...verdict, seen: old?.seen };
    if (old) await ctx.db.replace("answers", old._id, answer);
    else await ctx.db.insert("answers", answer);
  }
}

/** Finds an ingredient and its dish, but only on the host's own table. */
export async function onTable(ctx: QueryCtx, dinner: Doc<"dinners">, id: Id<"ingredients">) {
  const ingredient = await ctx.db.get("ingredients", id);
  const dish = ingredient && (await ctx.db.get("dishes", ingredient.dishId));
  if (!ingredient || !dish || ingredient.dinnerId !== dinner._id) throw fail("That ingredient isn't on this table.");
  return { ingredient, dish };
}
