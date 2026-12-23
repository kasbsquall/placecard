import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import type { MutationCtx } from "./_generated/server";

/** Nobody signs in, so these caps protect the free demo as a whole and each dinner on its own. */
export const limits = new RateLimiter(components.rateLimiter, {
  newDinner: { kind: "token bucket", rate: 300, period: HOUR, capacity: 60 },
  allEdits: { kind: "token bucket", rate: 1500, period: MINUTE, capacity: 800 },
  hostEdit: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 40 },
  voice: { kind: "token bucket", rate: 10, period: MINUTE, capacity: 6 },
  allVoice: { kind: "token bucket", rate: 200, period: HOUR, capacity: 60 },
  guestEdit: { kind: "token bucket", rate: 30, period: MINUTE, capacity: 30 },
});

/** Guests have their own allowance, so a busy guest can never hold up the cook's swap. */
export async function limitEdit(ctx: MutationCtx, name: "hostEdit" | "guestEdit", dinnerId: Id<"dinners">) {
  await limits.limit(ctx, name, { key: dinnerId, throws: true });
  await limits.limit(ctx, "allEdits", { throws: true });
}
