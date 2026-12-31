import { v } from "convex/values";
import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { internalMutation, type MutationCtx } from "./_generated/server";
import { requireHost } from "./lib/table";

/** Nobody signs in, so these caps protect the free demo as a whole and each dinner on its own. */
export const limits = new RateLimiter(components.rateLimiter, {
  newDinner: { kind: "token bucket", rate: 300, period: HOUR, capacity: 60 },
  allEdits: { kind: "token bucket", rate: 1500, period: MINUTE, capacity: 800 },
  hostEdit: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 40 },
  // A swap warns people, so it has its own allowance and nothing else can use it up.
  swap: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 40 },
  label: { kind: "token bucket", rate: 4, period: MINUTE, capacity: 4 },
  allLabel: { kind: "token bucket", rate: 40, period: 24 * HOUR, capacity: 25 },
  // Finding something else reads up to 12 pages, so it gets the smallest allowance. Shared results cost nothing.
  find: { kind: "token bucket", rate: 3, period: MINUTE, capacity: 3 },
  allFind: { kind: "token bucket", rate: 40, period: 24 * HOUR, capacity: 40 },
  voice: { kind: "token bucket", rate: 6, period: MINUTE, capacity: 4 },
  allVoice: { kind: "token bucket", rate: 60, period: HOUR, capacity: 30 },
  dayVoice: { kind: "token bucket", rate: 200, period: 24 * HOUR, capacity: 200 },
  recipe: { kind: "token bucket", rate: 4, period: MINUTE, capacity: 4 },
  allRecipe: { kind: "token bucket", rate: 150, period: 24 * HOUR, capacity: 60 },
  barcode: { kind: "token bucket", rate: 10, period: MINUTE, capacity: 8 },
  // Open Food Facts asks for no more than 15 lookups a minute.
  allBarcode: { kind: "token bucket", rate: 12, period: MINUTE, capacity: 12 },
  seen: { kind: "token bucket", rate: 120, period: MINUTE, capacity: 60 },
  phone: { kind: "token bucket", rate: 6, period: MINUTE, capacity: 6 },
  guestEdit: { kind: "token bucket", rate: 30, period: MINUTE, capacity: 30 },
});

/** Guests have their own allowance, so a busy guest can never hold up the cook's swap. */
export async function limitEdit(ctx: MutationCtx, name: "hostEdit" | "guestEdit", who: Id<"dinners"> | Id<"guests">) {
  await limits.limit(ctx, name, { key: who, throws: true });
  await limits.limit(ctx, "allEdits", { throws: true });
}

const WHOLE = { voice: "allVoice", recipe: "allRecipe", barcode: "allBarcode" } as const;

/** Checks the cook's link, then both allowances, before an action calls another company's service. */
export const spend = internalMutation({
  args: { hostKey: v.string(), on: v.union(v.literal("voice"), v.literal("recipe"), v.literal("barcode")), saved: v.optional(v.boolean()) },
  returns: v.id("dinners"),
  handler: async (ctx, { hostKey, on, saved }) => {
    const dinner = await requireHost(ctx, hostKey);
    await limits.limit(ctx, on, { key: dinner._id, throws: true });
    // A label we already keep costs the other company nothing.
    if (!saved) await limits.limit(ctx, WHOLE[on], { throws: true });
    if (on === "voice") await limits.limit(ctx, "dayVoice", { throws: true });
    return dinner._id;
  },
});
