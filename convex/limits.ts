import { HOUR, MINUTE, RateLimiter } from "@convex-dev/rate-limiter";
import { components } from "./_generated/api";

/** Nobody signs in, so these caps protect the free demo as a whole and each dinner on its own. */
export const limits = new RateLimiter(components.rateLimiter, {
  newDinner: { kind: "token bucket", rate: 300, period: HOUR, capacity: 60 },
  tableEdit: { kind: "token bucket", rate: 60, period: MINUTE, capacity: 40 },
});
