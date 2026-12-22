import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { answerFor } from "./reading";

export const LIMITS = { guests: 12, dishes: 12, ingredients: 30, avoids: 12, name: 60, label: 3000 };
export const DAY = 24 * 60 * 60 * 1000;

const fail = (message: string) => new ConvexError(message);

/** Trims text a person typed and refuses it when it's empty or too long. */
export function clean(value: string, max: number, what: string): string {
  const text = value.trim();
  if (!text) throw fail(`Add ${what}.`);
  if (text.length > max) throw fail(`Keep ${what} under ${max} characters.`);
  return text;
}

/** Keys are made in the browser. Short ones could be guessed, so they're refused. */
export function checkKey(key: string): string {
  if (!/^[A-Za-z0-9-]{32,64}$/.test(key)) throw fail("That link isn't valid.");
  return key;
}

export function cleanAvoids(avoids: string[]): string[] {
  const list = [...new Set(avoids.map((a) => a.trim().toLowerCase()).filter(Boolean))];
  if (list.length > LIMITS.avoids) throw fail(`List up to ${LIMITS.avoids} foods.`);
  if (list.some((a) => a.length < 2 || a.length > 40)) throw fail("Name each food in 2 to 40 letters.");
  return list;
}

export async function dinnerByHost(ctx: QueryCtx, hostKey: string): Promise<Doc<"dinners"> | null> {
  return await ctx.db.query("dinners").withIndex("by_hostKey", (q) => q.eq("hostKey", hostKey)).unique();
}

export async function requireHost(ctx: QueryCtx, hostKey: string): Promise<Doc<"dinners">> {
  const dinner = await dinnerByHost(ctx, hostKey);
  if (!dinner) throw fail("This dinner is over or the link is wrong.");
  return dinner;
}

export const guestsOf = (ctx: QueryCtx, dinnerId: Id<"dinners">) =>
  ctx.db.query("guests").withIndex("by_dinnerId", (q) => q.eq("dinnerId", dinnerId)).take(LIMITS.guests);

export const dishesOf = (ctx: QueryCtx, dinnerId: Id<"dinners">) =>
  ctx.db.query("dishes").withIndex("by_dinnerId", (q) => q.eq("dinnerId", dinnerId)).take(LIMITS.dishes);

export const ingredientsOf = (ctx: QueryCtx, dishId: Id<"dishes">) =>
  ctx.db.query("ingredients").withIndex("by_dishId", (q) => q.eq("dishId", dishId)).take(LIMITS.ingredients);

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
    const answer = { dinnerId: dish.dinnerId, dishId, guestId: guest._id, version: dish.version, ...verdict };
    const old = await ctx.db
      .query("answers")
      .withIndex("by_dishId_and_guestId", (q) => q.eq("dishId", dishId).eq("guestId", guest._id))
      .unique();
    if (old) await ctx.db.replace("answers", old._id, answer);
    else await ctx.db.insert("answers", answer);
  }
}

/** Every answer the dish had stops counting: its version moved and theirs didn't. */
export async function swapIngredient(ctx: MutationCtx, dinner: Doc<"dinners">, id: Id<"ingredients">, product: string) {
  const ingredient = await ctx.db.get("ingredients", id);
  if (!ingredient || ingredient.dinnerId !== dinner._id) throw fail("That ingredient isn't on this table.");
  const dish = await ctx.db.get("dishes", ingredient.dishId);
  if (!dish) throw fail("That dish isn't on this table.");
  const name = clean(product, LIMITS.name, "the new product");
  await ctx.db.patch("ingredients", id, {
    name,
    text: undefined,
    previousText: ingredient.text ?? ingredient.previousText,
  });
  await ctx.db.patch("dishes", dish._id, {
    version: dish.version + 1,
    waitingOn: [...new Set([...dish.waitingOn, id])],
    lastSwap: { from: ingredient.name, to: name, at: Date.now() },
  });
}
