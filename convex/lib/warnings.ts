import { Workpool } from "@convex-dev/workpool";
import { components, internal } from "../_generated/api";
import type { Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";

const pool = new Workpool(components.warnings, {
  maxParallelism: 5,
  retryActionsByDefault: true,
  defaultRetryBehavior: { maxAttempts: 4, initialBackoffMs: 1_000, base: 3 },
});

/** An open card shows the news at once. Give it this long to say so before ringing the phone. */
const OPEN_CARD = 3_000;

/** Queued in the same transaction as the swap, so a warning can't be lost or sent for a swap that didn't happen. */
export async function warnPhones(ctx: MutationCtx, dishId: Id<"dishes">, version: number) {
  const dish = await ctx.db.get("dishes", dishId);
  const phone = dish && (await ctx.db.query("phones").withIndex("by_dinnerId", (q) => q.eq("dinnerId", dish.dinnerId)).first());
  if (phone) await ctx.scheduler.runAfter(OPEN_CARD, internal.phones.ring, { dishId, version });
}

export const queueWarning = (ctx: MutationCtx, warning: { phoneId: Id<"phones">; endpoint: string; p256dh: string; auth: string; message: string }) =>
  pool.enqueueAction(ctx, internal.push.send, warning);
