"use node";
import { v } from "convex/values";
import { sendNotification, WebPushError } from "web-push";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { report } from "./lib/report";

const HOUR = 60 * 60;

/** Sends one warning, sealed for that one browser. A failure is thrown so the pool tries it again. */
export const send = internalAction({
  args: { phoneId: v.id("phones"), endpoint: v.string(), p256dh: v.string(), auth: v.string(), message: v.string() },
  returns: v.null(),
  handler: async (ctx, { phoneId, endpoint, p256dh, auth, message }) => {
    const { VAPID_PUBLIC_KEY: publicKey, VAPID_PRIVATE_KEY: privateKey } = process.env;
    if (!publicKey || !privateKey) return null;
    try {
      await sendNotification({ endpoint, keys: { p256dh, auth } }, message, {
        vapidDetails: { subject: "https://github.com/kasbsquall/placecard", publicKey, privateKey },
        TTL: 2 * HOUR, urgency: "high", timeout: 10_000,
      });
    } catch (error) {
      const status = error instanceof WebPushError ? error.statusCode : 0;
      if (status === 404 || status === 410) {
        await ctx.runMutation(internal.phones.gone, { phoneId });
        return null;
      }
      await report("push", new Error(`push service answered ${status}`));
      throw new Error(`push service answered ${status}`);
    }
    return null;
  },
});
