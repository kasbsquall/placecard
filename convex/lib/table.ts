import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { answerFor } from "./reading";

export const LIMITS = { guests: 12, dishes: 12, ingredients: 30, avoids: 12, name: 60, label: 3000 };
export const DAY = 24 * 60 * 60 * 1000;

const fail = (message: string) => new ConvexError(message);

/** Trims text a person typed and refuses it when it's empty or too long. */
export function clean(value: string, max: number, what: string): string {
  const text = value.normalize("NFC").trim();
  if (!text) throw fail(`Add ${what}.`);
  if (text.length > max) throw fail(`Keep ${what} under ${max} characters.`);
  return text;
}

/** Keys are random UUIDs made in the browser. Anything else could be guessed, so it's refused. */
export function checkKey(key: string): string {
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(key)) throw fail("That link isn't valid.");
  return key;
}

/** A key already in use can't open a second table or seat: that would lock out whoever holds it. */
export async function newDinnerKeys(ctx: QueryCtx, hostKey: string, inviteKey: string) {
  const { db } = ctx;
  const taken = checkKey(hostKey) === checkKey(inviteKey)
    || (await db.query("dinners").withIndex("by_hostKey", (q) => q.eq("hostKey", hostKey)).first())
    || (await db.query("dinners").withIndex("by_inviteKey", (q) => q.eq("inviteKey", inviteKey)).first());
  if (taken) throw fail("That link is already in use.");
  return { hostKey, inviteKey };
}

export async function newGuestKey(ctx: QueryCtx, guestKey: string): Promise<string> {
  const taken = await ctx.db.query("guests").withIndex("by_guestKey", (q) => q.eq("guestKey", checkKey(guestKey))).first();
  if (taken) throw fail("That link is already in use.");
  return guestKey;
}

/** "Kiwi and mango." becomes two foods, with nothing around them that would stop a match. */
export function cleanAvoids(avoids: string[]): string[] {
  const foods = avoids.flatMap((a) => a.normalize("NFC").toLowerCase().split(/[,;/&\n]|\band\b/));
  const list = [...new Set(foods.map((f) => f.trim().replace(/^(?:no|any|all)\s+/, "").replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")).filter(Boolean))];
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
