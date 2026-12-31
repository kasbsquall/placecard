import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query } from "./_generated/server";
import { guestsOf, LIMITS } from "./lib/table";
import { queueWarning } from "./lib/warnings";
import { limits } from "./limits";

/** The push services browsers use. We only ever send to these, so a made-up address goes nowhere. */
const PUSH_HOSTS = /^(?:fcm\.googleapis\.com|(?:[\w-]+\.)*push\.services\.mozilla\.com|(?:[\w-]+\.)*push\.apple\.com|(?:[\w-]+\.)*notify\.windows\.com)$/;

/** The public half of our push key, or null where warnings aren't set up. */
export const key = query({ args: {}, returns: v.union(v.string(), v.null()), handler: async () => process.env.VAPID_PUBLIC_KEY ?? null });

/** A guest asks to be told when an answer expires while their card is closed. */
export const add = mutation({
  args: { guestKey: v.string(), endpoint: v.string(), p256dh: v.string(), auth: v.string() },
  returns: v.null(),
  handler: async (ctx, { guestKey, ...phone }) => {
    const guest = await ctx.db.query("guests").withIndex("by_guestKey", (q) => q.eq("guestKey", guestKey)).unique();
    if (!guest) throw new ConvexError("This dinner is over or the link is wrong.");
    await limits.limit(ctx, "phone", { key: guest._id, throws: true });
    const url = URL.parse(phone.endpoint);
    if (url?.protocol !== "https:" || !PUSH_HOSTS.test(url.hostname) || phone.endpoint.length > 1000 || phone.p256dh.length > 200 || phone.auth.length > 100) {
      throw new ConvexError("This browser can't be warned. Keep the card open instead.");
    }
    const mine = await ctx.db.query("phones").withIndex("by_guestId", (q) => q.eq("guestId", guest._id)).take(5);
    if (mine.some((p) => p.endpoint === phone.endpoint)) return null;
    if (mine.length === 5) await ctx.db.delete("phones", mine[0]._id);
    await ctx.db.insert("phones", { dinnerId: guest.dinnerId, guestId: guest._id, ...phone });
    return null;
  },
});

export const remove = mutation({
  args: { guestKey: v.string(), endpoint: v.string() },
  returns: v.null(),
  handler: async (ctx, { guestKey, endpoint }) => {
    const guest = await ctx.db.query("guests").withIndex("by_guestKey", (q) => q.eq("guestKey", guestKey)).unique();
    if (!guest) return null;
    const mine = await ctx.db.query("phones").withIndex("by_guestId", (q) => q.eq("guestId", guest._id)).take(5);
    for (const phone of mine) if (phone.endpoint === endpoint) await ctx.db.delete("phones", phone._id);
    return null;
  },
});

/** Rings only the guests whose own screen hasn't shown this version, and only while it's still the newest. */
export const ring = internalMutation({
  args: { dishId: v.id("dishes"), version: v.number() },
  returns: v.null(),
  handler: async (ctx, { dishId, version }) => {
    const dish = await ctx.db.get("dishes", dishId);
    if (!dish || dish.version !== version) return null;
    const phones = await ctx.db.query("phones").withIndex("by_dinnerId", (q) => q.eq("dinnerId", dish.dinnerId)).take(LIMITS.guests * 5);
    const guests = await guestsOf(ctx, dish.dinnerId);
    for (const guest of guests) {
      const answer = await ctx.db.query("answers").withIndex("by_dishId_and_guestId", (q) => q.eq("dishId", dishId).eq("guestId", guest._id)).unique();
      if (answer?.seen === version) continue;
      // No food is named on a lock screen: what a guest can't eat is their business.
      const news = answer?.version === version ? "There's a new answer. Open your card to read it." : "Your answer expired: an ingredient changed. Wait for the new label.";
      const message = JSON.stringify({ title: dish.name, body: news, tag: dishId, open: `/card#${guest.guestKey}` });
      for (const { _id, endpoint, p256dh, auth } of phones.filter((p) => p.guestId === guest._id)) {
        await queueWarning(ctx, { phoneId: _id, endpoint, p256dh, auth, message });
      }
    }
    return null;
  },
});

/** The browser took its permission back, so we stop writing to it. */
export const gone = internalMutation({
  args: { phoneId: v.id("phones") },
  returns: v.null(),
  handler: async (ctx, { phoneId }) => {
    if (await ctx.db.get("phones", phoneId)) await ctx.db.delete("phones", phoneId);
    return null;
  },
});
