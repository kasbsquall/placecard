/**
 * Times a swap on the live app: from the cook's call to the moment a guest's own open connection says the
 * answer expired. Swaps the breadcrumbs and undoes it, 25 times. Run: node eval/speed.mjs
 */
import { writeFileSync } from "node:fs";
import { ConvexClient } from "convex/browser";
import { anyApi as api } from "convex/server";

const url = process.env.CONVEX_URL ?? "https://basic-pigeon-234.convex.cloud";
const cook = new ConvexClient(url);
const guest = new ConvexClient(url);
const [hostKey, inviteKey, guestKey] = Array.from({ length: 3 }, () => crypto.randomUUID());
await cook.mutation(api.dinners.createSample, { hostKey, inviteKey, guestKey });
const table = await cook.query(api.dinners.table, { hostKey });
const beans = table.dishes.find((d) => d.name === "Green beans");
const crumbs = beans.ingredients.find((i) => i.name === "breadcrumbs");

let told;
guest.onUpdate(api.guests.card, { guestKey }, (card) => told?.(card.dishes.find((d) => d.id === beans.id).answer.expired));
const until = (held) => new Promise((done) => { told = (now) => now === held && done(); });
await new Promise((r) => setTimeout(r, 1500));

const times = [];
for (let i = 0; i < 25; i++) {
  const seen = until(true);
  const start = performance.now();
  void cook.mutation(api.dishes.say, { hostKey, sentence: "I swapped the breadcrumbs" });
  await seen;
  times.push(Math.round(performance.now() - start));
  const back = until(false);
  await cook.mutation(api.dishes.undoSwap, { hostKey, ingredientId: crumbs.id });
  await back;
  await new Promise((r) => setTimeout(r, 900));
}
const sorted = times.toSorted((a, b) => a - b);
const result = { ran: new Date().toISOString().slice(0, 10), from: "Lima, Peru", swaps: times.length, medianMs: sorted[12], slowestMs: sorted.at(-1), times };
writeFileSync("eval/speed.json", JSON.stringify(result) + "\n");
console.log(result);
await Promise.all([cook.close(), guest.close()]);
