import { defineApp } from "convex/server";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import staticHosting from "@convex-dev/static-hosting/convex.config";

// Our own HTTP routes live under /api so the static site can own the root.
const app = defineApp({ httpPrefix: "/api" });
app.use(rateLimiter);
app.use(staticHosting, { httpPrefix: "/" });

export default app;
