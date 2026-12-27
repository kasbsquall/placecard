import rateLimiter from "@convex-dev/rate-limiter/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { recipeIn } from "../convex/lib/recipe";
import { api } from "../convex/_generated/api";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.ts");
const key = (n: number) => `${n}`.padStart(8, "0") + "-0000-4000-8000-000000000000";

function backend() {
  const t = convexTest(schema, modules);
  rateLimiter.register(t);
  return t;
}

async function sample(n = 1, t = backend()) {
  const k = { hostKey: key(n), inviteKey: key(n + 1), guestKey: key(n + 2) };
  await t.mutation(api.dinners.createSample, k);
  const table = async () => (await t.query(api.dinners.table, { hostKey: k.hostKey }))!;
  const dish = async (name: string) => (await table()).dishes.find((d) => d.name === name)!;
  const card = async () => (await t.query(api.guests.card, { guestKey: k.guestKey }))!;
  return { t, k, table, dish, card };
}

// Nothing here reaches the network. Tests that need a service give it a stand-in.
beforeEach(() => vi.stubGlobal("fetch", async () => new Response("{}", { status: 503 })));

describe("a swap", () => {
  test("expires every answer for that dish and no other", async () => {
    const { t, k, table } = await sample();
    await t.mutation(api.dishes.say, { hostKey: k.hostKey, sentence: "I swapped the breadcrumbs" });
    for (const d of (await table()).dishes) {
      expect(d.answers).toHaveLength(5);
      expect(d.answers.every((a) => a.expired === (d.name === "Green beans"))).toBe(true);
      expect(d.onHold).toBe(d.name === "Green beans");
    }
  });

  test("new answers come only with the new label, and quote it", async () => {
    const { t, k, dish, card } = await sample();
    const before = (await card()).dishes.find((d) => d.name === "Green beans")!;
    expect(before.answer).toMatchObject({ expired: false, status: "not_found" });
    await t.mutation(api.dishes.say, { hostKey: k.hostKey, sentence: "I swapped the breadcrumbs for Harvest crumbs" });
    expect((await card()).dishes.find((d) => d.name === "Green beans")!.answer?.expired).toBe(true);
    const crumbs = (await dish("Green beans")).ingredients.find((i) => i.name === "Harvest crumbs")!;
    expect(crumbs).toMatchObject({ text: null, previousText: "wheat flour, water, yeast, salt" });
    await t.mutation(api.dishes.readLabel, {
      hostKey: k.hostKey, ingredientId: crumbs.id, swaps: crumbs.swaps, text: "enriched wheat flour, sesame seeds, whey (milk), salt",
    });
    const after = (await card()).dishes.find((d) => d.name === "Green beans")!.answer!;
    expect(after).toMatchObject({ expired: false, status: "found" });
    expect(after.hits.map((h) => h.quote)).toEqual(["sesame seeds", "whey (milk)"]);
  });

  test("two swaps in one dish need both labels", async () => {
    const { t, k, dish } = await sample();
    const [a, b] = (await dish("Caesar salad")).ingredients;
    for (const i of [a, b]) await t.mutation(api.dishes.swap, { hostKey: k.hostKey, ingredientIds: [i.id], product: "New one" });
    await t.mutation(api.dishes.readLabel, { hostKey: k.hostKey, ingredientId: a.id, swaps: 1, text: "oil, water" });
    expect((await dish("Caesar salad")).answers.every((x) => x.expired)).toBe(true);
    await t.mutation(api.dishes.readLabel, { hostKey: k.hostKey, ingredientId: b.id, swaps: 1, text: "rice, salt" });
    expect((await dish("Caesar salad")).answers.every((x) => !x.expired)).toBe(true);
  });

  test("a label typed for one product can't land on the next", async () => {
    const { t, k, dish } = await sample();
    const crumbs = (await dish("Green beans")).ingredients[0];
    for (const product of ["Brand A", "Brand B"]) await t.mutation(api.dishes.swap, { hostKey: k.hostKey, ingredientIds: [crumbs.id], product });
    await expect(t.mutation(api.dishes.readLabel, { hostKey: k.hostKey, ingredientId: crumbs.id, swaps: 1, text: "rice" })).rejects.toThrow("swapped again");
    expect((await dish("Green beans")).onHold).toBe(true);
  });

  test("an ingredient in two dishes can be swapped in both at once", async () => {
    const { t, k, table } = await sample();
    const heard = await t.mutation(api.dishes.say, { hostKey: k.hostKey, sentence: "I swapped the olive oil" });
    if (heard.kind !== "which") throw new Error(heard.kind);
    await t.mutation(api.dishes.swap, { hostKey: k.hostKey, ingredientIds: heard.ingredientIds });
    expect((await table()).dishes.filter((d) => d.onHold).map((d) => d.name)).toEqual(["Roast chicken", "Green beans"]);
  });

  test("undo goes back to the last product that was read, with answers written again", async () => {
    const { t, k, dish } = await sample();
    const crumbs = (await dish("Green beans")).ingredients[0];
    for (const product of ["Brand A", "Brand B"]) await t.mutation(api.dishes.swap, { hostKey: k.hostKey, ingredientIds: [crumbs.id], product });
    await t.mutation(api.dishes.undoSwap, { hostKey: k.hostKey, ingredientId: crumbs.id });
    const beans = await dish("Green beans");
    expect(beans.ingredients[0]).toMatchObject({ name: "breadcrumbs", text: "wheat flour, water, yeast, salt" });
    expect(beans.onHold).toBe(false);
    expect(beans.answers.every((a) => !a.expired)).toBe(true);
    await expect(t.mutation(api.dishes.undoSwap, { hostKey: k.hostKey, ingredientId: crumbs.id })).rejects.toThrow("already been read");
  });

  test("with several swaps waiting, undoing the newest leaves the others on hold", async () => {
    const { t, k, dish } = await sample();
    const id = async (name: string) => (await dish("Green beans")).ingredients.find((i) => i.name === name)!.id;
    const [garlic, crumbs] = [await id("garlic"), await id("breadcrumbs")];
    const swap = (ingredient: typeof garlic, product: string) => t.mutation(api.dishes.swap, { hostKey: k.hostKey, ingredientIds: [ingredient], product });
    await swap(garlic, "shallots");
    await swap(crumbs, "Harvest panko");
    await swap(garlic, "onions");
    // The newest swap is last: it's the one the note names, opens and undoes.
    expect((await dish("Green beans")).waitingOn).toEqual([crumbs, garlic]);
    await t.mutation(api.dishes.undoSwap, { hostKey: k.hostKey, ingredientId: garlic });
    const beans = await dish("Green beans");
    expect(beans).toMatchObject({ onHold: true, waitingOn: [crumbs], lastSwap: { from: "breadcrumbs", to: "Harvest panko" } });
    expect(beans.answers.every((a) => a.expired)).toBe(true);
  });

  test("changing what you avoid can't bring an expired answer back", async () => {
    const { t, k, card } = await sample();
    await t.mutation(api.dishes.say, { hostKey: k.hostKey, sentence: "I changed the breadcrumbs" });
    await t.mutation(api.guests.setAvoids, { guestKey: k.guestKey, avoids: ["soy"] });
    expect((await card()).dishes.find((d) => d.name === "Green beans")!.answer?.expired).toBe(true);
  });
});

describe("links", () => {
  test("one table's link can't touch another's", async () => {
    const { t, k, dish } = await sample();
    const other = { hostKey: key(10), inviteKey: key(11), guestKey: key(12) };
    await t.mutation(api.dinners.createSample, other);
    const mine = (await dish("Green beans")).ingredients[0];
    await expect(t.mutation(api.dishes.swap, { hostKey: other.hostKey, ingredientIds: [mine.id], product: "x" })).rejects.toThrow("isn't on this table");
    await expect(t.mutation(api.dishes.readLabel, { hostKey: other.hostKey, ingredientId: mine.id, swaps: 0, text: "x" })).rejects.toThrow("isn't on this table");
    expect(await t.query(api.dinners.table, { hostKey: k.guestKey })).toBeNull();
  });
  test("neither view gives away a guest's key, and a card names no other guest", async () => {
    const { k, table, card } = await sample();
    expect(JSON.stringify(await table())).not.toContain(k.guestKey);
    for (const name of ["Theo", "Priya", "Sam", "Jo"]) expect(JSON.stringify(await card())).not.toContain(name);
  });
  test("a key in use can't open a second table or seat", async () => {
    const { t, k } = await sample();
    await expect(t.mutation(api.dinners.create, { hostKey: key(20), inviteKey: k.inviteKey, title: "x", when: "" })).rejects.toThrow("already in use");
    await expect(t.mutation(api.guests.join, { inviteKey: k.inviteKey, guestKey: k.guestKey, name: "Eve", avoids: [] })).rejects.toThrow("already in use");
  });
  test("only the cook can clear a seat, and it takes the answers with it", async () => {
    const { t, k, table } = await sample();
    const theo = (await table()).guests[1];
    await expect(t.mutation(api.guests.remove, { hostKey: k.inviteKey, guestId: theo.id })).rejects.toThrow("link is wrong");
    await t.mutation(api.guests.remove, { hostKey: k.hostKey, guestId: theo.id });
    const after = await table();
    expect(after.guests).toHaveLength(4);
    expect(JSON.stringify(after.dishes)).not.toContain(theo.id);
  });
  test("short keys are refused", async () => {
    const { t } = await sample();
    await expect(t.mutation(api.dinners.create, { hostKey: "1234", inviteKey: key(4), title: "x", when: "" })).rejects.toThrow("isn't valid");
  });
});

test("a new guest is answered for every dish, and a dish on hold gives them none", async () => {
  const { t, k } = await sample();
  await t.mutation(api.dishes.say, { hostKey: k.hostKey, sentence: "I changed the breadcrumbs" });
  await t.mutation(api.guests.join, { inviteKey: k.inviteKey, guestKey: key(5), name: "Ana", avoids: ["Fish", "fish "] });
  const card = (await t.query(api.guests.card, { guestKey: key(5) }))!;
  expect(card.avoids).toEqual(["fish"]);
  expect(card.dishes.find((d) => d.name === "Green beans")!.answer).toBeNull();
  expect(card.dishes.filter((d) => d.answer)).toHaveLength(4);
});

test("typed foods are split and trimmed before they're checked", async () => {
  const { t, k } = await sample();
  await t.mutation(api.guests.setAvoids, { guestKey: k.guestKey, avoids: ["Kiwi and mango.", "no celery / Milk"] });
  expect((await t.query(api.guests.card, { guestKey: k.guestKey }))!.avoids).toEqual(["kiwi", "mango", "celery", "milk"]);
});

test("clearing the table deletes everything on it and leaves other dinners alone", async () => {
  vi.useFakeTimers();
  const { t, k } = await sample();
  await t.mutation(api.dinners.createSample, { hostKey: key(30), inviteKey: key(31), guestKey: key(32) });
  await t.mutation(api.dinners.clear, { hostKey: k.hostKey });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  vi.useRealTimers();
  await t.run(async (ctx) => {
    expect(await ctx.db.query("dinners").take(5)).toHaveLength(1);
    expect(await ctx.db.query("guests").take(50)).toHaveLength(5);
    expect(await ctx.db.query("answers").take(90)).toHaveLength(25);
  });
});

test("the cook sees who has seen the news, and it starts over with every change", async () => {
  const { t, k, dish, card } = await sample();
  const show = async () => t.mutation(api.guests.seen, { guestKey: k.guestKey, dishes: (await card()).dishes.map(({ id, version }) => ({ id, version })) });
  const seenBy = async () => (await dish("Green beans")).answers.filter((a) => a.seen).length;
  await show();
  expect(await seenBy()).toBe(1);
  const old = (await card()).dishes.map(({ id, version }) => ({ id, version }));
  await t.mutation(api.dishes.say, { hostKey: k.hostKey, sentence: "I swapped the breadcrumbs" });
  await t.mutation(api.guests.seen, { guestKey: k.guestKey, dishes: old });
  expect(await seenBy()).toBe(0);
  await show();
  expect(await seenBy()).toBe(1);
  const crumbs = (await dish("Green beans")).ingredients[0];
  await t.mutation(api.dishes.readLabel, { hostKey: k.hostKey, ingredientId: crumbs.id, swaps: 1, text: "rice" });
  expect(await seenBy()).toBe(0);
});

describe("barcodes", () => {
  afterEach(() => vi.unstubAllGlobals());
  const entry = { product: { product_name: "Panko", brands: "Acme, Acme US", lang: "en", ingredients_text: "wheat flour, _milk_, salt", allergens_tags: ["en:gluten", "en:milk", "fr:lait"], traces_tags: ["en:sesame-seeds"], last_modified_t: 1700000000 } };
  const stub = (body: object, status = 200) => {
    const fetch = vi.fn(async (_url: string) => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal("fetch", fetch);
    return fetch;
  };
  test("brings back the label with its allergen notes, once per pack", async () => {
    const { t, k } = await sample();
    const fetch = stub(entry);
    const label = await t.action(api.barcodes.find, { hostKey: k.hostKey, barcode: "0 41196 91075 9" });
    expect(label).toMatchObject({ name: "Acme Panko", text: "wheat flour, milk, salt.\nContains: gluten, milk.\nMay contain: sesame seeds." });
    await t.action(api.barcodes.find, { hostKey: k.hostKey, barcode: label.code });
    // A search left over from an earlier test can still be running, so only this service is counted.
    expect(fetch.mock.calls.filter(([url]) => `${url}`.includes("openfoodfacts"))).toHaveLength(1);
  });
  test("refuses a misread number, another language, or no list at all", async () => {
    const { t, k } = await sample();
    const fetch = stub({ product: { ...entry.product, lang: "fr" } });
    await expect(t.action(api.barcodes.find, { hostKey: k.hostKey, barcode: "041196910758" })).rejects.toThrow("doesn't add up");
    expect(fetch).not.toHaveBeenCalled();
    await expect(t.action(api.barcodes.find, { hostKey: k.hostKey, barcode: "041196910759" })).rejects.toThrow("in English");
    stub({ status: 0 }, 404);
    await expect(t.action(api.barcodes.find, { hostKey: k.hostKey, barcode: "041196910759" })).rejects.toThrow("Copy the label");
  });
});

describe("a swap that names its product", () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });
  const web = (text: string) => vi.fn(async () => new Response(JSON.stringify({ data: { web: [{ url: "https://harvest.example/panko", title: "Harvest panko", markdown: `Ingredients\n\n${text}` }] } })));
  /** Lets the search finish without running the clock to the 75 seconds after which we stop waiting. */
  const arrive = async (t: Awaited<ReturnType<typeof sample>>["t"]) => { vi.advanceTimersByTime(1000); await t.finishInProgressScheduledFunctions(); };
  const label = "wheat flour, sesame seeds, salt";
  const crumbs = async (dish: (name: string) => Promise<{ ingredients: { name: string; lookup: unknown }[]; onHold: boolean }>) => (await dish("Green beans")).ingredients[0];
  test("expires the answers first, then brings its label, which counts for nothing until it's read", async () => {
    vi.useFakeTimers();
    const { t, k, dish } = await sample();
    vi.stubGlobal("fetch", web(label));
    await t.mutation(api.dishes.say, { hostKey: k.hostKey, sentence: "I swapped the breadcrumbs for Harvest panko" });
    expect((await dish("Green beans")).answers.every((a) => a.expired)).toBe(true);
    expect((await crumbs(dish)).lookup).toEqual({ state: "looking" });
    await arrive(t);
    expect((await crumbs(dish)).lookup).toMatchObject({ state: "found", text: label });
    expect((await dish("Green beans")).onHold).toBe(true);
    expect((await dish("Green beans")).answers.every((a) => a.expired)).toBe(true);
  });
  test("a label that arrives after another swap is dropped, and one already found is reused", async () => {
    vi.useFakeTimers();
    const { t, k, dish } = await sample();
    const fetch = web(label);
    vi.stubGlobal("fetch", fetch);
    const say = (sentence: string) => t.mutation(api.dishes.say, { hostKey: k.hostKey, sentence });
    await say("I swapped the breadcrumbs for Harvest panko");
    await say("I swapped the Harvest panko");
    await arrive(t);
    expect((await crumbs(dish)).lookup).toBeNull();
    // Nobody has confirmed it yet, so it isn't kept for other tables.
    expect(await t.run((ctx) => ctx.db.query("webLabels").collect())).toHaveLength(0);
    const { ingredients: [i] } = await dish("Green beans");
    await t.mutation(api.dishes.undoSwap, { hostKey: k.hostKey, ingredientId: i.id });
    await say("I swapped the breadcrumbs for Harvest panko");
    await arrive(t);
    const { ingredients: [found] } = await dish("Green beans");
    await t.mutation(api.dishes.readLabel, { hostKey: k.hostKey, ingredientId: found.id, swaps: found.swaps, text: label });
    const other = await sample(10, t);
    await t.mutation(api.dishes.say, { hostKey: other.k.hostKey, sentence: "I swapped the breadcrumbs for Harvest panko" });
    expect((await crumbs(other.dish)).lookup).toMatchObject({ state: "found" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  test("a search that never comes back stops after 75 seconds", async () => {
    vi.useFakeTimers();
    const { t, k, dish } = await sample();
    vi.stubGlobal("fetch", vi.fn(() => new Promise(() => {})));
    await t.mutation(api.dishes.say, { hostKey: k.hostKey, sentence: "I swapped the breadcrumbs for Harvest panko" });
    vi.advanceTimersByTime(74_000);
    expect((await crumbs(dish)).lookup).toEqual({ state: "looking" });
    vi.advanceTimersByTime(2000);
    vi.useRealTimers();
    await vi.waitFor(async () => expect((await crumbs(dish)).lookup).toEqual({ state: "none" }));
  });
  test("a failed search leaves the dish on hold and says so", async () => {
    vi.useFakeTimers();
    const { t, k, dish } = await sample();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("{}", { status: 429 })));
    await t.mutation(api.dishes.say, { hostKey: k.hostKey, sentence: "I swapped the breadcrumbs for Harvest panko" });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect((await crumbs(dish)).lookup).toEqual({ state: "none" });
    expect((await dish("Green beans")).onHold).toBe(true);
  });
});

test("a table lasts until two days after a dinner planned ahead", async () => {
  const { t } = await sample();
  const at = Date.now() + 20 * 24 * 3600_000;
  const keys = { hostKey: crypto.randomUUID(), inviteKey: crypto.randomUUID() };
  await t.mutation(api.dinners.create, { ...keys, title: "New Year", when: "", at });
  expect(await t.run(async (ctx) => (await ctx.db.query("dinners").order("desc").first())!.expiresAt)).toBe(at + 2 * 24 * 3600_000);
  await expect(t.mutation(api.dinners.create, { hostKey: crypto.randomUUID(), inviteKey: crypto.randomUUID(), title: "Far", when: "", at: at * 2 })).rejects.toThrow("four months");
});

describe("recipes", () => {
  afterEach(() => vi.unstubAllGlobals());
  const page = (data: object) => `<html><script type="application/ld+json">{bad</script><script type="application/ld+json">${JSON.stringify(data)}</script></html>`;
  test("finds the recipe on a page and never adds a dish by itself", async () => {
    const { t, k, table } = await sample();
    const data = { "@graph": [{ "@type": "WebPage" }, { "@type": ["Recipe"], name: "Lasagne &amp; salad", recipeIngredient: ["1 tbsp oil, preferably sesame", "2 x 400g cans chopped tomatoes", "½ cup butter, melted"] }] };
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ data: { rawHtml: page(data) } }))));
    const recipe = await t.action(api.firecrawl.readRecipe, { hostKey: k.hostKey, url: "https://example.com/lasagne" });
    expect(recipe).toEqual({ name: "Lasagne & salad", ingredients: [
      { name: "oil", line: "1 tbsp oil, preferably sesame" }, { name: "chopped tomatoes", line: "2 x 400g cans chopped tomatoes" }, { name: "butter", line: "½ cup butter, melted" },
    ] });
    expect((await table()).dishes).toHaveLength(5);
  });
  test("a hostile page is given up on quickly", async () => {
    const start = Date.now();
    for (const html of ["<script".repeat(200_000), "application/ld+json>".repeat(80_000), page({ recipeIngredient: ["<".repeat(400_000)] })]) expect(recipeIn(html)).toBeNull();
    expect(Date.now() - start).toBeLessThan(2000);
  });
  test("refuses links that aren't web pages, and pages with no recipe", async () => {
    const { t, k } = await sample();
    const fetch = vi.fn(async () => new Response(JSON.stringify({ data: { rawHtml: page({ name: "News" }) } })));
    vi.stubGlobal("fetch", fetch);
    for (const url of ["ftp://example.com", "localhost", "http://localhost/x", "javascript:alert(1)"]) {
      await expect(t.action(api.firecrawl.readRecipe, { hostKey: k.hostKey, url })).rejects.toThrow("full link");
    }
    expect(fetch).not.toHaveBeenCalled();
    await expect(t.action(api.firecrawl.readRecipe, { hostKey: k.hostKey, url: "https://example.com" })).rejects.toThrow("couldn't find an ingredient list");
  });
});

describe("voice", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  });
  const audio = new ArrayBuffer(2000);
  const answer = (body: object, status = 200) => {
    const fetch = vi.fn(async (_url: string, _init: RequestInit) => new Response(JSON.stringify(body), { status }));
    vi.stubGlobal("fetch", fetch);
    vi.stubEnv("ASSEMBLYAI_API_KEY", "test");
    return fetch;
  };

  test("spoken words follow the same rules as typed ones, with this table's ingredients as hints", async () => {
    const { t, k, dish } = await sample();
    const fetch = answer({ text: "I swapped the breadcrumbs." });
    const said = await t.action(api.assemblyai.hear, { hostKey: k.hostKey, audio, type: "audio/webm;codecs=opus" });
    expect(said).toMatchObject({ words: "I swapped the breadcrumbs.", heard: { kind: "swapped" } });
    expect((await dish("Green beans")).onHold).toBe(true);
    const config = (fetch.mock.calls[0][1].body as FormData).get("config") as Blob;
    expect(JSON.parse(await config.text()).keyterms_prompt).toContain("breadcrumbs");
  });
  test("a wrong link, a wrong format or a long recording never reaches AssemblyAI", async () => {
    const { t, k } = await sample();
    const fetch = answer({ text: "x" });
    await expect(t.action(api.assemblyai.hear, { hostKey: k.inviteKey, audio, type: "audio/webm" })).rejects.toThrow("link is wrong");
    await expect(t.action(api.assemblyai.hear, { hostKey: k.hostKey, audio, type: "text/html" })).rejects.toThrow("Type it instead");
    await expect(t.action(api.assemblyai.hear, { hostKey: k.hostKey, audio: new ArrayBuffer(500_000), type: "audio/webm" })).rejects.toThrow("long one");
    expect(fetch).not.toHaveBeenCalled();
  });
  test("a failure or silence changes nothing", async () => {
    const { t, k, dish } = await sample();
    vi.spyOn(console, "error").mockImplementation(() => {});
    answer({}, 503);
    await expect(t.action(api.assemblyai.hear, { hostKey: k.hostKey, audio, type: "audio/mp4" })).rejects.toThrow("Type it instead");
    answer({ text: " " });
    await expect(t.action(api.assemblyai.hear, { hostKey: k.hostKey, audio, type: "audio/mp4" })).rejects.toThrow("didn't hear any words");
    expect((await dish("Green beans")).onHold).toBe(false);
  });
});
