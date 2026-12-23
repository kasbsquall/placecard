/**
 * Looks up real products the way a swap does, with the same rules as the app, and saves what came back.
 * The first list showed us what to fix. The second was written after those fixes, to check them.
 * Run: npx rolldown eval/search.ts -d node_modules/.eval && node node_modules/.eval/search.js
 */
import { writeFileSync } from "node:fs";
import { labelFor, searchFor, type Page } from "../convex/lib/webLabel";
import { MAJOR } from "../convex/lib/foods";
import { findIn } from "../convex/lib/reading";

const FIRST = [
  ["Progresso Italian Style", "breadcrumbs"], ["Kikkoman panko", "breadcrumbs"], ["4C plain breadcrumbs", "breadcrumbs"],
  ["Lea & Perrins", "Worcestershire sauce"], ["French's", "Worcestershire sauce"],
  ["Swanson chicken broth", "vegetable broth"], ["Better Than Bouillon roasted chicken", "bouillon"],
  ["Ritz", "crackers"], ["Newman's Own Caesar", "dressing"], ["Sweet Baby Ray's", "barbecue sauce"],
  ["Ghirardelli semi-sweet", "chocolate chips"], ["Barilla basil pesto", "pesto"],
];
const SECOND = [
  ["Ian's panko", "breadcrumbs"], ["Vigo Italian style", "breadcrumbs"], ["Hidden Valley ranch", "dressing"],
  ["Ken's Steak House Caesar", "dressing"], ["Pacific Foods chicken broth", "vegetable broth"], ["College Inn beef broth", "vegetable broth"],
  ["Country Crock original", "butter"], ["Earth Balance original", "butter"], ["Triscuit original", "crackers"],
  ["Nestle Toll House semi-sweet", "chocolate chips"], ["Stubb's original", "barbecue sauce"], ["Classico basil pesto", "pesto"],
];
const PRODUCTS = process.argv[2] === "first" ? FIRST : SECOND;

const rows = [];
for (const [product, replaced] of PRODUCTS) {
  const start = Date.now();
  const response = await fetch("https://api.firecrawl.dev/v2/search", {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(process.env.FIRECRAWL_API_KEY ? { Authorization: `Bearer ${process.env.FIRECRAWL_API_KEY}` } : {}) },
    body: JSON.stringify({
      query: `${searchFor(product, replaced)} ingredients`, limit: 3, sources: ["web"], country: "US",
      scrapeOptions: { formats: ["markdown"], onlyMainContent: false },
    }),
  });
  if (!response.ok) {
    rows.push({ product, replaced, status: response.status });
    if (response.status === 429 || response.status === 402) break;
    continue;
  }
  const { data } = (await response.json()) as { data: { web?: Partial<Page>[] } };
  const pages = (data.web ?? []).map((p) => ({ url: p.url ?? "", title: p.title ?? "", markdown: p.markdown ?? "" }));
  const label = labelFor(product, replaced, pages);
  rows.push({
    product, replaced, ms: Date.now() - start, label,
    allergens: label && MAJOR.filter((m) => findIn(label.text, m).length > 0),
    pages: pages.map(({ url, title }) => ({ url, title })),
  });
}
writeFileSync(`eval/search-${process.argv[2] === "first" ? "first" : "second"}.json`, JSON.stringify(rows, null, 1) + "\n");
console.log(`${rows.filter((r) => r.label).length} labels for ${rows.length} products`);
