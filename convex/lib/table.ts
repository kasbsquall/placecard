import { ConvexError } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";

export const LIMITS = { guests: 12, dishes: 12, ingredients: 30, avoids: 12, name: 60, label: 3000 };
export const DAY = 24 * 60 * 60 * 1000;

export const fail = (message: string) => new ConvexError(message);

/** Packs and web pages carry invisible hyphens and joined letters that would hide a word. */
export const tidy = (text: string) =>
  text.normalize("NFC").replace(/[\u00ad\u200b\u2060\ufeff]/g, "").replace(/[\ufb00-\ufb06]/g, (c) => c.normalize("NFKC"));

/** Trims text a person typed and refuses it when it's empty or too long. */
export function clean(value: string, max: number, what: string): string {
  const text = tidy(value).trim();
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

/**
 * Where one thing a guest wrote ends and the next begins. "My son can't have almonds" and "no wheat
 * for me" keep both sides, because the food can be on either one. A stray word costs nothing.
 */
const BETWEEN = /[,;/&+()\n]|\b(?:and|or|for|from|with|without|but|because|allergic to|allerg(?:y|ies) to|reacts? to|reaction to|avoid(?:s|ing)?|fan of|hates?|dislikes?|(?:can'?t|cannot|don'?t|doesn'?t|won'?t|shouldn'?t|must not|never) (?:have|eats?|do|touch|tolerate|like))\b/;
/** Whole pieces that never name a food. */
const FILLER = /^(?:me|us|him|her|them|everyone|anyone|it|any|anything|everything|not|foods?|deathly|deadly|epi ?pen|(?:medical|health) reasons|son|daughter|kids?|child|children|baby|husband|wife|partner|mom|mum|dad|friend|sister|brother)$/;
const BEFORE = /^(?:no|any|all|kinds? of|a|an|the|my|i|i'?m|i am|am|have|has|with|very|severe(?:ly)?|mild(?:ly)?|strict(?:ly)?|allergic|allerg(?:y|ies)|anaphylactic|intolerant|sensitive|to|avoid(?:ing)?|free (?:from|of)|(?:can'?t|cannot|don'?t) (?:eat|have))(?=[\s:-]|$)[\s:-]*/;
const AFTER = /(?:^|[\s-]+)(?:allerg(?:y|ies|ic)|intoleran(?:t|ce)|sensitiv(?:e|ity)|disease|free|products?|diet|severe|mild|kinds?|please)$/;

/** Takes off whatever a guest wrote around the food: "severe peanut allergy" is peanut, "gluten-free" is gluten. */
function bare(phrase: string): string {
  const next = phrase.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "").replace(BEFORE, "").replace(AFTER, "").replace(/(\S) seeds?$/, "$1");
  return next === phrase ? phrase : bare(next);
}

/** "Kiwi and mango." becomes two foods, with nothing around them that would stop a match. */
export function cleanAvoids(avoids: string[]): string[] {
  const foods = avoids.flatMap((a) => tidy(a).toLowerCase().replace(/[\u2018\u2019]/g, "'").split(BETWEEN));
  const list = [...new Set(foods.map(bare).filter((f) => f && !FILLER.test(f)))];
  if (list.length === 0 && avoids.some((a) => a.trim())) throw fail("Write just the food, like kiwi.");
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
