import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import { limits } from "../limits";
import { answerFor } from "./reading";
import { isSpecific, searchFor } from "./webLabel";
import { warnPhones } from "./warnings";
import { clean, fail, guestsOf, ingredientsOf, LIMITS } from "./table";

// The rule the app is built on: an answer counts only while its version is its dish's version.

/**
 * Swaps ingredients. Every answer for their dishes expires in this transaction, and if the new
 * product has a name, the search for its label is scheduled in it too: both happen or neither does.
 */
export async function swapIngredients(ctx: MutationCtx, dinner: Doc<"dinners">, ids: Id<"ingredients">[], product?: string, label?: { title: string; url: string; text: string }) {
  const swapped: { id: Id<"ingredients">; swaps: number; from: string }[] = [];
  for (const id of new Set(ids)) swapped.push(await swapOne(ctx, dinner, id, product));
  // The cook picked it from a search, so its label is already here. It still has to match the pack.
  if (label && swapped.length > 0) {
    const search = searchFor(product ?? label.title, swapped[0].from);
    for (const { id } of swapped) await ctx.db.patch("ingredients", id, { lookup: { state: "found", search, ...label } });
    return;
  }
  if (!product || swapped.length === 0 || !isSpecific(product, swapped[0].from)) return;
  const search = searchFor(product, swapped[0].from);
  const kept = await ctx.db.query("webLabels").withIndex("by_search", (q) => q.eq("search", search)).first();
  const put = async (lookup: Doc<"ingredients">["lookup"]) => {
    for (const { id } of swapped) await ctx.db.patch("ingredients", id, { lookup });
  };
  if (kept) return put({ state: "found", search, title: kept.title, url: kept.url, text: kept.text });
  // Out of allowance only means no suggestion. It never stops a swap.
  const allowed = (await limits.limit(ctx, "label", { key: dinner._id })).ok && (await limits.limit(ctx, "allLabel")).ok;
  if (!allowed) return put({ state: "none" });
  await put({ state: "looking" });
  const waiting = swapped.map(({ id, swaps }) => ({ id, swaps }));
  await ctx.scheduler.runAfter(0, internal.firecrawl.findLabel, { product: product.trim(), replaced: swapped[0].from, search, swapped: waiting });
  // If the search never comes back, the cook isn't left waiting for it.
  await ctx.scheduler.runAfter(75_000, internal.firecrawl.suggest, { swapped: waiting, lookup: { state: "none" } });
}

/** Every answer the dish had stops counting: its version moved and theirs didn't. */
async function swapOne(ctx: MutationCtx, dinner: Doc<"dinners">, id: Id<"ingredients">, product?: string) {
  const { ingredient, dish } = await onTable(ctx, dinner, id);
  const name = product === undefined ? ingredient.name : clean(product, LIMITS.name, "the new product");
  const wasRead = ingredient.text !== undefined;
  const swaps = (ingredient.swaps ?? 0) + 1;
  await ctx.db.patch("ingredients", id, {
    name,
    text: undefined,
    lookup: undefined,
    swaps,
    swappedAt: Date.now(),
    kind: ingredient.kind ?? ingredient.name,
    previousName: wasRead ? ingredient.name : (ingredient.previousName ?? ingredient.name),
    previousText: ingredient.text ?? ingredient.previousText,
  });
  await ctx.db.patch("dishes", dish._id, {
    version: dish.version + 1,
    waitingOn: [...dish.waitingOn.filter((w) => w !== id), id],
    lastSwap: { from: ingredient.name, to: name, at: Date.now() },
  });
  await warnPhones(ctx, dish._id, dish.version + 1);
  return { id, swaps, from: ingredient.name };
}

/**
 * Writes this dish's answers at its current version. Does nothing while a swapped label is
 * waiting to be read: the old answers stay behind at their old version, which is what expires them.
 */
export async function answerDish(ctx: MutationCtx, dishId: Id<"dishes">, only?: Doc<"guests">) {
  const dish = await ctx.db.get("dishes", dishId);
  if (!dish || dish.waitingOn.length > 0) return;
  if (!only && dish.lastSwap) await warnPhones(ctx, dishId, dish.version);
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
