import "@fontsource-variable/albert-sans";
import "@fontsource-variable/petrona";
import { ConvexProvider, ConvexReactClient } from "convex/react";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import "./index.css";
import { Trouble } from "./pages/States";

const convex = new ConvexReactClient(import.meta.env.VITE_CONVEX_URL as string);

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ConvexProvider client={convex}>
      <Trouble><App /></Trouble>
    </ConvexProvider>
  </StrictMode>,
);
