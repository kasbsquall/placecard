import { query } from "./_generated/server";
import { v } from "convex/values";

/** Where the page reports its own errors, or null where Sentry isn't set up. The address is public by design. */
export const address = query({ args: {}, returns: v.union(v.string(), v.null()), handler: async () => process.env.SENTRY_DSN ?? null });
