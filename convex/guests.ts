import { ConvexError, v } from "convex/values";
import { mutation, query } from "./_generated/server";
import { answerDish } from "./lib/answers";
import { clean, cleanAvoids, dishesOf, guestsOf, LIMITS, newGuestKey, requireHost } from "./lib/table";
import { limitEdit, limits } from "./limits";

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
    await limitEdit(ctx, "guestEdit", dinner._id);
    if ((await guestsOf(ctx, dinner._id)).length >= LIMITS.guests) throw new ConvexError("Every seat is taken.");
    const guestId = await ctx.db.insert("guests", {
      dinnerId: dinner._id,
      guestKey: await newGuestKey(ctx, args.guestKey),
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
    await limitEdit(ctx, "guestEdit", guest._id);
    const avoids = cleanAvoids(args.avoids);
    await ctx.db.patch("guests", guest._id, { avoids });
    for (const dish of await dishesOf(ctx, guest.dinnerId)) await answerDish(ctx, dish._id, { ...guest, avoids });
    return null;
  },
});

/** The guest's own phone says which version of each dish it is showing. Only real changes are written. */
export const seen = mutation({
  args: { guestKey: v.string(), beside: v.optional(v.boolean()), dishes: v.array(v.object({ id: v.id("dishes"), version: v.number() })) },
  returns: v.null(),
  handler: async (ctx, args) => {
    const guest = await ctx.db.query("guests").withIndex("by_guestKey", (q) => q.eq("guestKey", args.guestKey)).unique();
    if (!guest) return null;
    // The sample shows a card beside the table. Once a real phone has asked for warnings, only that one counts.
    if (args.beside && (await ctx.db.query("phones").withIndex("by_guestId", (q) => q.eq("guestId", guest._id)).first())) return null;
    const answers = await ctx.db.query("answers").withIndex("by_guestId", (q) => q.eq("guestId", guest._id)).take(LIMITS.dishes);
    const news = answers.filter((a) => args.dishes.some((d) => d.id === a.dishId && d.version > (a.seen ?? 0)));
    if (news.length === 0) return null;
    if (!(await limits.limit(ctx, "seen", { key: guest.dinnerId })).ok) return null;
    for (const answer of news) {
      const dish = await ctx.db.get("dishes", answer.dishId);
      const shown = args.dishes.find((d) => d.id === answer.dishId)!.version;
      if (dish?.version === shown) await ctx.db.patch("answers", answer._id, { seen: shown });
    }
    return null;
  },
});

/** Clears a seat: the guest, their list and their answers. Only the cook can. */
export const remove = mutation({
  args: { hostKey: v.string(), guestId: v.id("guests") },
  returns: v.null(),
  handler: async (ctx, args) => {
    const dinner = await requireHost(ctx, args.hostKey);
    const guest = await ctx.db.get("guests", args.guestId);
    if (!guest || guest.dinnerId !== dinner._id) throw new ConvexError("That guest isn't at this table.");
    await limitEdit(ctx, "hostEdit", dinner._id);
    const answers = await ctx.db.query("answers").withIndex("by_guestId", (q) => q.eq("guestId", guest._id)).take(LIMITS.dishes);
    for (const { _id } of answers) await ctx.db.delete("answers", _id);
    for (const { _id } of await ctx.db.query("phones").withIndex("by_guestId", (q) => q.eq("guestId", guest._id)).take(5)) await ctx.db.delete("phones", _id);
    await ctx.db.delete("guests", guest._id);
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
          version: dish.version,
          lastSwap: dish.lastSwap ?? null,
          answer: answer
            ? { expired: answer.version !== dish.version, status: answer.status, hits: answer.hits, unread: answer.unread }
            : null,
        };
      }),
    };
  },
});
