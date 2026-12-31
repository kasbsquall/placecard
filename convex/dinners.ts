import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { internalMutation, mutation, query } from "./_generated/server";
import { answerDish } from "./lib/answers";
import { SAMPLE_DISHES, SAMPLE_GUESTS } from "./lib/sample";
import { clean, DAY, dinnerByHost, dishesOf, guestsOf, LIMITS, newDinnerKeys, newGuestKey, requireHost } from "./lib/table";
import { limits } from "./limits";

const keys = { hostKey: v.string(), inviteKey: v.string() };

/** Starts an empty table. It clears itself a week from now, or two days after the dinner if that's later. */
export const create = mutation({
  args: { ...keys, title: v.string(), when: v.string(), at: v.optional(v.number()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    await limits.limit(ctx, "newDinner", { throws: true });
    const now = Date.now();
    if (args.at !== undefined && !(args.at > now - DAY && args.at < now + 120 * DAY)) throw new ConvexError("Pick a day in the next four months.");
    await ctx.db.insert("dinners", {
      ...(await newDinnerKeys(ctx, args.hostKey, args.inviteKey)),
      title: clean(args.title, LIMITS.name, "a name for the dinner"),
      when: args.when.trim().slice(0, 40),
      sample: false,
      expiresAt: Math.max(now + 7 * DAY, (args.at ?? 0) + 2 * DAY),
    });
    return null;
  },
});

/** Lays a private copy of the sample dinner, so two visitors never change each other's table. */
export const createSample = mutation({
  args: { ...keys, guestKey: v.string() },
  returns: v.null(),
  handler: async (ctx, args) => {
    await limits.limit(ctx, "newDinner", { throws: true });
    const dinnerId = await ctx.db.insert("dinners", {
      ...(await newDinnerKeys(ctx, args.hostKey, args.inviteKey)),
      title: "Saturday dinner",
      when: "7:30 PM",
      sample: true,
      expiresAt: Date.now() + DAY,
    });
    for (const [seat, guest] of SAMPLE_GUESTS.entries()) {
      // The first guest gets the visitor's own key, so their card can open beside the table.
      const guestKey = seat === 0 ? await newGuestKey(ctx, args.guestKey) : crypto.randomUUID();
      await ctx.db.insert("guests", { dinnerId, guestKey, ...guest });
    }
    for (const { ingredients, ...dish } of SAMPLE_DISHES) {
      const dishId = await ctx.db.insert("dishes", { dinnerId, ...dish, version: 1, waitingOn: [] });
      for (const ingredient of ingredients) await ctx.db.insert("ingredients", { dinnerId, dishId, ...ingredient });
      await answerDish(ctx, dishId);
    }
    return null;
  },
});

/** The whole table, live. Only the host's link opens it; guest links are never sent back. */
export const table = query({
  args: { hostKey: v.string() },
  handler: async (ctx, { hostKey }) => {
    const dinner = await dinnerByHost(ctx, hostKey);
    if (!dinner) return null;
    const [guests, dishes, answers, ingredients] = await Promise.all([
      guestsOf(ctx, dinner._id),
      dishesOf(ctx, dinner._id),
      ctx.db.query("answers").withIndex("by_dinnerId", (q) => q.eq("dinnerId", dinner._id)).take(LIMITS.guests * LIMITS.dishes),
      ctx.db.query("ingredients").withIndex("by_dinnerId", (q) => q.eq("dinnerId", dinner._id)).take(LIMITS.dishes * LIMITS.ingredients),
    ]);
    return {
      title: dinner.title,
      when: dinner.when,
      sample: dinner.sample,
      inviteKey: dinner.inviteKey,
      guests: guests.map(({ _id, name, avoids }) => ({ id: _id, name, avoids })),
      dishes: dishes.map((dish) => ({
        id: dish._id,
        name: dish.name,
        art: dish.art,
        onHold: dish.waitingOn.length > 0,
        waitingOn: dish.waitingOn,
        lastSwap: dish.lastSwap ?? null,
        ingredients: ingredients
          .filter((i) => i.dishId === dish._id)
          .map(({ _id, name, text, swaps, kind, swappedAt, previousName, previousText, lookup }) => ({ id: _id, kind: kind ?? name, swappedAt: swappedAt ?? null, lookup: lookup ?? null, name, text: text ?? null, swaps: swaps ?? 0, previousName: previousName ?? null, previousText: previousText ?? null })),
        answers: answers
          .filter((a) => a.dishId === dish._id)
          .map((a) => ({
            guestId: a.guestId,
            expired: a.version !== dish.version,
            status: a.status,
            hits: a.hits,
            unread: a.unread,
            seen: a.seen === dish.version,
          })),
      })),
    };
  },
});

/** Ends the dinner now and deletes everything on it, guests' names and lists included. */
export const clear = mutation({
  args: { hostKey: v.string() },
  returns: v.null(),
  handler: async (ctx, { hostKey }) => {
    const dinner = await requireHost(ctx, hostKey);
    await ctx.db.patch("dinners", dinner._id, { expiresAt: 0 });
    await ctx.scheduler.runAfter(0, internal.dinners.clearFinished, {});
    return null;
  },
});

const BATCH = 40;

/** Deletes one finished dinner a batch at a time, then runs again while any are left. */
export const clearFinished = internalMutation({
  args: {},
  returns: v.null(),
  handler: async (ctx) => {
    const dinner = await ctx.db.query("dinners").withIndex("by_expiresAt", (q) => q.lt("expiresAt", Date.now())).first();
    if (!dinner) return null;
    await ctx.scheduler.runAfter(0, internal.dinners.clearFinished, {});
    for (const table of ["answers", "phones", "ingredients", "dishes", "guests"] as const) {
      const rows = await ctx.db.query(table).withIndex("by_dinnerId", (q) => q.eq("dinnerId", dinner._id)).take(BATCH);
      for (const row of rows) await ctx.db.delete(table, row._id);
      if (rows.length > 0) return null;
    }
    await ctx.db.delete("dinners", dinner._id);
    return null;
  },
});
