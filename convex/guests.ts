import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { answerDish, checkKey, clean, cleanAvoids, dishesOf, guestsOf, LIMITS } from "./lib/table";
import { limits } from "./limits";

/** What an invited guest sees before they sit down. */
export const invite = query({
  args: { inviteKey: v.string() },
  handler: async (ctx, { inviteKey }) => {
    const dinner = await ctx.db.query("dinners").withIndex("by_inviteKey", (q) => q.eq("inviteKey", inviteKey)).unique();
    return dinner && { title: dinner.title, when: dinner.when };
  },
});

/** Takes a seat. The guest's own key opens their card and nobody else's. */
export const join = mutation({
  args: { inviteKey: v.string(), guestKey: v.string(), name: v.string(), avoids: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const dinner = await ctx.db.query("dinners").withIndex("by_inviteKey", (q) => q.eq("inviteKey", args.inviteKey)).unique();
    if (!dinner) throw new ConvexError("This dinner is over or the link is wrong.");
    await limits.limit(ctx, "tableEdit", { key: dinner._id, throws: true });
    if ((await guestsOf(ctx, dinner._id)).length >= LIMITS.guests) throw new ConvexError("Every seat is taken.");
    const guestId = await ctx.db.insert("guests", {
      dinnerId: dinner._id,
      guestKey: checkKey(args.guestKey),
      name: clean(args.name, 30, "your name"),
      avoids: cleanAvoids(args.avoids),
    });
    const guest = (await ctx.db.get("guests", guestId))!;
    for (const dish of await dishesOf(ctx, dinner._id)) await answerDish(ctx, dish._id, guest);
    return null;
  },
});

/** Changes what a guest can't eat and answers every dish again for them. */
export const setAvoids = mutation({
  args: { guestKey: v.string(), avoids: v.array(v.string()) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const guest = await ctx.db.query("guests").withIndex("by_guestKey", (q) => q.eq("guestKey", args.guestKey)).unique();
    if (!guest) throw new ConvexError("This dinner is over or the link is wrong.");
    await limits.limit(ctx, "tableEdit", { key: guest.dinnerId, throws: true });
    const avoids = cleanAvoids(args.avoids);
    await ctx.db.patch("guests", guest._id, { avoids });
    for (const dish of await dishesOf(ctx, guest.dinnerId)) await answerDish(ctx, dish._id, { ...guest, avoids });
    return null;
  },
});

/** One guest's card, live. It says nothing about the other guests. */
export const card = query({
  args: { guestKey: v.string() },
  handler: async (ctx, { guestKey }) => {
    const guest = await ctx.db.query("guests").withIndex("by_guestKey", (q) => q.eq("guestKey", guestKey)).unique();
    const dinner = guest && (await ctx.db.get("dinners", guest.dinnerId));
    if (!guest || !dinner) return null;
    const answers = await ctx.db.query("answers").withIndex("by_guestId", (q) => q.eq("guestId", guest._id)).take(LIMITS.dishes);
    return {
      name: guest.name,
      avoids: guest.avoids,
      title: dinner.title,
      when: dinner.when,
      dishes: (await dishesOf(ctx, dinner._id)).map((dish) => {
        const answer = answers.find((a) => a.dishId === dish._id);
        return {
          id: dish._id,
          name: dish.name,
          art: dish.art,
          lastSwap: dish.lastSwap ?? null,
          answer: answer
            ? { expired: answer.version !== dish.version, status: answer.status, hits: answer.hits, unread: answer.unread }
            : null,
        };
      }),
    };
  },
});
