import { defineApp } from "convex/server";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import workpool from "@convex-dev/workpool/convex.config.js";
import staticHosting from "@convex-dev/static-hosting/convex.config";

// Our own HTTP routes live under /api so the static site can own the root.
const app = defineApp({ httpPrefix: "/api" });
app.use(rateLimiter);
// Warnings to closed phones are retried here, so a busy push service can't swallow one.
app.use(workpool, { name: "warnings" });
app.use(staticHosting, { httpPrefix: "/" });

export default app;
