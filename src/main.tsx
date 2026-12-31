import "@fontsource-variable/albert-sans";
import "@fontsource-variable/petrona";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { api } from "../convex/_generated/api";
import { watch } from "./lib/trouble";
import { Trouble } from "./pages/States";

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string);

// Sentry is loaded after the page, and only if this deployment has somewhere to report to.
void convex.query(api.trouble.address, {}).then((dsn) => (dsn ? watch(dsn) : undefined)).catch(() => undefined);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ConvexProvider client={convex}>
      <Trouble><App /></Trouble>
    </ConvexProvider>
  </StrictMode>,
);
