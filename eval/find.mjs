/**
 * Asks the live app to replace eight ingredients of the sample dinner, whose five guests avoid sesame,
 * milk, fish, tree nuts, wheat and eggs, and saves every label it read. Run: node eval/find.mjs
 */
import { writeFileSync } from "node:fs";
import { ConvexHttpClient } from "convex/browser";
import { anyApi as api } from "convex/server";

const app = new ConvexHttpClient(process.env.CONVEX_URL ?? "https://basic-pigeon-234.convex.cloud");
const TABLES = [["breadcrumbs", "parmesan", "croutons"], ["egg-free Caesar dressing", "tart shell", "dark chocolate"], ["vegetable broth", "wheat flour"]];

async function replace(hostKey, table, name) {
  const ingredient = table.dishes.flatMap((d) => d.ingredients).find((i) => i.name === name);
  const start = Date.now();
  let found = await app.query(api.finds.of, { hostKey, ingredientId: ingredient.id });
  const kept = found !== null;
  if (!kept) await app.mutation(api.finds.start, { hostKey, ingredientId: ingredient.id });
  while (!found?.done && Date.now() - start < 80_000) {
    await new Promise((r) => setTimeout(r, 400));
    found = await app.query(api.finds.of, { hostKey, ingredientId: ingredient.id });
  }
  return { ingredient: name, kept, ms: Date.now() - start, pages: found.pages, clear: found.options.filter((o) => o.flagged.length === 0).length, options: found.options };
}

const rows = (await Promise.all(TABLES.map(async (names) => {
  const [hostKey, inviteKey, guestKey] = Array.from({ length: 3 }, () => crypto.randomUUID());
  await app.mutation(api.dinners.createSample, { hostKey, inviteKey, guestKey });
  const table = await app.query(api.dinners.table, { hostKey });
  return Promise.all(names.map((n) => replace(hostKey, table, n)));
}))).flat();
writeFileSync("eval/find.json", JSON.stringify(rows, null, 1) + "\n");
for (const r of rows) console.log(r.ingredient, r.kept ? "kept" : `${r.ms} ms`, `${r.pages} pages, ${r.options.length} labels, ${r.clear} clear`);
