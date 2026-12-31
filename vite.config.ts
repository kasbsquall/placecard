import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

// Links carry the keys to a table, so the built page may only run its own code and talk to Convex.
const policy = [
  "default-src 'self'",
  "connect-src 'self' https://*.convex.cloud wss://*.convex.cloud wss://streaming.assemblyai.com https://*.ingest.us.sentry.io https://*.ingest.de.sentry.io https://*.ingest.sentry.io",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "media-src 'self' blob:",
  "object-src 'none'",
  "base-uri 'none'",
  "form-action 'self'",
].join("; ");

export default defineConfig({
  plugins: [
    react(),
    {
      name: "page-policy",
      apply: "build",
      transformIndexHtml: () => [{ tag: "meta", attrs: { "http-equiv": "Content-Security-Policy", content: policy }, injectTo: "head-prepend" }],
    },
  ],
});
