import rateLimiter from "@convex-dev/rate-limiter/test";
import workpool from "@convex-dev/workpool/test";
import { convexTest } from "convex-test";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../convex/_generated/api";
import { answerFor, findIn } from "../convex/lib/reading";
import { isAbout, productName, wholePage } from "../convex/lib/webLabel";
import schema from "../convex/schema";

const modules = import.meta.glob("../convex/**/*.ts");
const key = (n: number) => `${n}`.padStart(8, "0") + "-0000-4000-8000-000000000000";

async function sample(n = 1, t = convexTest(schema, modules)) {
  if (n === 1) {
    rateLimiter.register(t);
    workpool.register(t, "warnings");
  }
  const k = { hostKey: key(n), inviteKey: key(n + 1), guestKey: key(n + 2) };
  await t.mutation(api.dinners.createSample, k);
  const dish = async () => (await t.query(api.dinners.table, { hostKey: k.hostKey }))!.dishes.find((d) => d.name === "Green beans")!;
  const crumbs = (await dish()).ingredients.find((i) => i.name === "breadcrumbs")!;
  const at = { hostKey: k.hostKey, ingredientId: crumbs.id };
  return { t, k, dish, at };
}

const page = (title: string, list: string, url: string) => ({ url, title, markdown: `# ${title}\n\nIngredients: ${list}\n\nNutrition facts` });
const WEB = [
  page("Plain Rice Panko", "rice flour, xanthan gum, salt", "https://plain.example/panko"),
  page("Gluten Free Bread Crumbs", "rice flour, egg whites, salt", "https://gf.example/crumbs"),
  page("Bread Crumbs recipe", "rice flour, salt, sugar", "https://blog.example/recipe"),
  page("Rice Noodles", "rice flour, water, salt", "https://noodles.example/rice"),
];
let calls = 0;
beforeEach(() => {
  vi.useFakeTimers();
  calls = 0;
  process.env.VAPID_PUBLIC_KEY = "public";
  vi.stubGlobal("fetch", async () => (calls += 1, Response.json({ data: { web: WEB } })));
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe("finding one for this table", () => {
  test("reads each label for every guest and puts the ones nobody is flagged for first", async () => {
    const { t, at } = await sample();
    expect(await t.query(api.finds.of, at)).toBeNull();
    await t.mutation(api.finds.start, at);
    expect(await t.query(api.finds.of, at)).toMatchObject({ kind: "breadcrumbs", done: false, options: [] });
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const find = (await t.query(api.finds.of, at))!;
    expect(find).toMatchObject({ done: true, pages: 8, guests: 5 });
    expect(find.options.map((o) => [o.name, o.flagged.map((f) => `${f.name}: ${f.hits[0].quote}`)])).toEqual([
      ["Plain Rice Panko", []],
      ["Gluten Free Bread Crumbs", ["Jo: egg whites"]],
    ]);
  });

  test("another table asking for the same thing shares it, and pays nothing", async () => {
    const { t, at } = await sample();
    await t.mutation(api.finds.start, at);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    const other = await sample(10, t);
    await t.mutation(api.finds.start, other.at);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    expect(calls).toBe(2);
    expect((await t.query(api.finds.of, other.at))!.options).toHaveLength(2);
  });

  test("picking one is a swap: answers expire, and it waits for the real pack", async () => {
    const { t, k, dish, at } = await sample();
    await t.mutation(api.finds.start, at);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    await t.mutation(api.finds.use, { ...at, url: "https://plain.example/panko" });
    const held = await dish();
    expect(held.onHold).toBe(true);
    expect(held.answers.every((a) => a.expired)).toBe(true);
    const crumbs = held.ingredients.find((i) => i.id === at.ingredientId)!;
    expect(crumbs).toMatchObject({ name: "Plain Rice Panko", text: null, lookup: { state: "found", url: "https://plain.example/panko" } });
    await t.mutation(api.dishes.readLabel, { ...at, swaps: crumbs.swaps, text: "rice flour, xanthan gum, salt" });
    expect((await dish()).answers.every((a) => a.status === "not_found" && !a.expired)).toBe(true);
    // Still looking for breadcrumbs, whatever brand is there now.
    expect((await t.query(api.finds.of, { hostKey: k.hostKey, ingredientId: at.ingredientId }))!.kind).toBe("breadcrumbs");
  });

  test("a new guest changes what counts, so the old search is let go", async () => {
    const { t, k, at } = await sample();
    await t.mutation(api.finds.start, at);
    await t.finishAllScheduledFunctions(vi.runAllTimers);
    await t.mutation(api.guests.join, { inviteKey: k.inviteKey, guestKey: key(99), name: "Rui", avoids: ["rice"] });
    expect(await t.query(api.finds.of, at)).toBeNull();
    await expect(t.mutation(api.finds.use, { ...at, url: "https://plain.example/panko" })).rejects.toThrow("out of date");
  });

  test("another table's link can't look or pick", async () => {
    const { t, at } = await sample();
    const other = await sample(10, t);
    const wrong = { hostKey: other.k.hostKey, ingredientId: at.ingredientId };
    expect(await t.query(api.finds.of, wrong)).toBeNull();
    await expect(t.mutation(api.finds.start, wrong)).rejects.toThrow("isn't on this table");
  });
});

describe("ringing a closed phone", () => {
  const phone = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", p256dh: "p", auth: "a" };
  const queued = (t: Awaited<ReturnType<typeof sample>>["t"]) => t.run(async (ctx) => (await ctx.db.system.query("_scheduled_functions").collect()).filter((f) => f.name.includes("phones")).length);

  test("a swap queues a warning only when a phone asked for one", async () => {
    const { t, k } = await sample();
    await t.mutation(api.dishes.say, { hostKey: k.hostKey, sentence: "I swapped the breadcrumbs" });
    expect(await queued(t)).toBe(0);
    await t.mutation(api.phones.add, { guestKey: k.guestKey, ...phone });
    await t.mutation(api.dishes.say, { hostKey: k.hostKey, sentence: "I swapped the parmesan" });
    expect(await queued(t)).toBeGreaterThan(0);
  });

  test("an open card that already shows the news isn't rung", async () => {
    const { t, k, dish } = await sample();
    await t.mutation(api.phones.add, { guestKey: k.guestKey, ...phone });
    await t.mutation(api.dishes.say, { hostKey: k.hostKey, sentence: "I swapped the breadcrumbs" });
    const { id } = await dish();
    const version = 2;
    await t.mutation(api.guests.seen, { guestKey: k.guestKey, dishes: [{ id, version }] });
    // Without a push service in the test, a queued warning would be the only write to the pool.
    await t.mutation(internal.phones.ring, { dishId: id, version });
    expect(calls).toBe(0);
  });

  test("only real push services are written to", async () => {
    const { t, k } = await sample();
    for (const endpoint of ["https://evil.example/x", "http://fcm.googleapis.com/x", "https://fcm.googleapis.com.evil.example/x", "nonsense"]) {
      await expect(t.mutation(api.phones.add, { guestKey: k.guestKey, ...phone, endpoint })).rejects.toThrow("can't be warned");
    }
  });
});

describe("what a page says it leaves out", () => {
  const ALL = "Contains: All our products are FREE FROM GLUTEN, WHEAT, DAIRY, CASEIN, TREE NUTS, PEANUTS, SOY, SESAME, FISH, SHELLFISH, BHA.";
  test.each(["wheat", "milk", "tree nuts", "peanuts", "soy", "sesame", "fish", "shellfish"])("a free-from list doesn't flag %s", (food) => expect(findIn(ALL, food)).toEqual([]));
  test.each([
    ["free from soy, wheat flour, salt", "wheat"], ["Free from gluten. Contains milk.", "milk"], ["free from nuts but may contain sesame", "sesame"],
    ["Free from soybean and its derivatives, milk powder", "milk"], ["rice flour, chips free from soy, milk, salt", "milk"], ["Free from soy and wheat flour", "wheat"],
    ["free of artificial colors, milk", "milk"], ["free from egg whites", "eggs"], ["Free from gluten, contains fish", "fish"], ["not free from milk protein", "milk"],
    ["Rice, salt. We cannot guarantee our products are free from peanuts.", "peanuts"], ["Rice, salt. Not all varieties are free from milk.", "milk"], ["Warning: none of our baked goods are free from eggs.", "eggs"],
    ["Not produced in a facility free from tree nuts.", "tree nuts"], ["Free from gluten, milk and soy are used in this kitchen", "milk"], ["Rice flour, chocolate chips\nfree from soy, milk, salt.", "milk"], ["Free from wheat, eggs*, milk* *may contain traces", "milk"],
    ["We try to ensure our products are free from peanuts.", "peanuts"], ["We cannot promise that chips by Acme Inc. are free from peanuts.", "peanuts"],
  ])("anything past the claim still counts: %s", (text, food) => expect(findIn(text, food).length).toBeGreaterThan(0));
});

test.each([
  ["wheat", "rice panko", "rice flour, salt", "not_found"], ["wheat", "panko", undefined, "found"], ["wheat", "panko", "wheat flour, salt", "found"],
  ["wheat", "wheat crackers", "corn, salt", "found"], ["milk", "vegan parmesan", "potato starch, palm oil", "not_found"], ["milk", "butter", "cream, salt", "found"],
  ["peanuts", "peanut noodles", "rice, salt", "found"], ["parmesan", "parmesan", "potato starch, salt", "found"],
])("%s in %s, with the label %s: %s", (avoid, name, text, status) => expect(answerFor([avoid], [{ id: 1, name, text }]).status).toBe(status));

test("a warning far from the list still counts when we suggest a product", () => {
  const page = `# Pure 70% Dark Chocolate\n\nIt is made on equipment shared with milk, wheat and tree nuts, in a facility that handles sesame.\n\n${"Some other line\n\n".repeat(60)}## Ingredients\n\nCocoa Beans, Cane Sugar, Cocoa Butter.\n`;
  const text = wholePage(page)!;
  for (const food of ["milk", "wheat", "tree nuts", "sesame"]) expect(findIn(text, food).length).toBeGreaterThan(0);
  expect(findIn(text, "eggs")).toEqual([]);
  expect(findIn(wholePage("# Bar\n\n## Ingredients\n\nCocoa Beans, Cane Sugar, Cocoa Butter.\n\nFree from milk, wheat, eggs.")!, "milk")).toEqual([]);
});

test("names the product without the shop", () => {
  expect(productName("Real Panko Original | Aleia's Gluten Free Foods", "https://aleias.com/x")).toBe("Aleia's Real Panko Original");
  expect(productName("Ian's Italian Gluten Free Bread Crumbs | Shipt", "https://shipt.com/x")).toBe("Ian's Italian Gluten Free Bread Crumbs");
  expect(productName("Gluten Free Breadcrumbs 430g | Little Farms", "https://littlefarms.com/x")).toBe("Gluten Free Breadcrumbs 430g");
  expect(productName("Kroger", "https://kroger.com/p/simple-truth-72-cacao-dark-chocolate/123")).toBe("Simple truth 72 cacao dark chocolate");
  expect(isAbout("dark chocolate", { title: "Dark Chocolate Buttons", url: "https://shop.example.co.uk/p" })).toBe(false);
  expect(isAbout("parmesan", { title: "The Best Dairy-Free Parmesan Cheese (Taste Test)", url: "https://a.example/p" })).toBe(false);
  expect(isAbout("breadcrumbs", { title: "Panko, 8 oz", url: "https://a.example/p" })).toBe(true);
  expect(isAbout("breadcrumbs", { title: "How to make panko: a recipe", url: "https://a.example/p" })).toBe(false);
});

describe("a warning anywhere on the page", () => {
  const list = "## Ingredients\n\nRice Flour, Cane Sugar, Palm Oil, Sea Salt.\n\n";
  const far = `# Crisps\n\n${list}${"Shop more snacks\n\n".repeat(130)}`;
  test.each([
    ["Our chips are made in facilities that also process peanuts and milk.", "peanuts"], ["Heads up: we use shared production lines with wheat.", "wheat"], ["Runs on the same production line as our peanut bars.", "peanuts"],
    ["Packaged in a plant that also handles sesame.", "sesame"], ["Baked in a bakery that also uses eggs.", "eggs"], ["This product may have come into contact with peanuts.", "peanuts"], ["Not suitable for people with a milk allergy.", "milk"],
    ["We cannot guarantee that our products are free from tree nuts.", "tree nuts"], ["Contains: Milk, Soy.", "soy"], ["May contain:\n\n- Milk\n\n- Peanuts", "peanuts"], ["May contain mustard.", "mustard"], ["Could have trace amounts of milk.", "milk"],
    ["Allergens milk and soy, free from artificial flavors.", "milk"], ["Contains no MSG, allergens: wheat, soy.", "wheat"], ["Packed alongside peanuts.", "peanuts"], ["Made with no preservatives, allergy advice milk.", "milk"], ["Free from gluten, made alongside wheat products.", "wheat"], ["Contains no nuts, packed next to peanuts.", "peanuts"],
    ["Made without dairy in a home where milk is present.", "milk"], ["Free of nuts, however peanuts are handled on site.", "peanuts"], ["Made in a facility that also processes:\n\n- Peanuts", "peanuts"], ["Potential allergens:\n\nMilk", "milk"], ["Does not contain milk ingredients, may have trace milk.", "milk"],
    ["We cannot guarantee that anything from Acme Inc. is free from peanuts.", "peanuts"], ["We try to ensure all our products are free from peanuts.", "peanuts"], ["This product may contain:\n\n- Peanuts", "peanuts"], ["May contain:\n\n- Mustard\n\n- Milk", "milk"],
  ])("%s", (warning, food) => expect(findIn(wholePage(`${far}${warning}\n`)!, food).length).toBeGreaterThan(0));
  test.each([
    "Behold the country's most allergy-friendly panko breadcrumbs ever.", "This product does not contain any ingredients derived from wheat, soy, eggs, milk, tree nuts, or peanuts.", "Our Dedicated Bakehouse is free from top allergens including wheat, dairy, tree nuts.",
    "Our pie shell is allergy friendly and does not contain any of the top eight allergens (milk, eggs, wheat, fish) or corn.", "Allergy Friendly and made without milk, eggs, peanuts, tree nuts, soy, wheat, sesame and fish",
  ])("isn't a warning: %s", (claim) => expect(["wheat", "milk", "eggs", "tree nuts"].flatMap((food) => findIn(wholePage(`${far}${claim}\n`)!, food))).toEqual([]));
  test.each([
    ["Allergy note: made without milk but on equipment that also runs milk.", "milk"], ["Contains no milk. Produced in a facility with milk.", "milk"], ["Free from milk, although our kitchen uses butter.", "milk"], ["Allergens: does not contain wheat, may contain milk.", "milk"],
    ["Not certified free from milk allergens.", "milk"], ["We can't say our cookies are made without milk, says our allergy team.", "milk"], ["Allergy advice: made without wheat, contains milk.", "milk"],
  ])("still is: %s", (warning, food) => expect(findIn(wholePage(`${far}${warning}\n`)!, food).length).toBeGreaterThan(0));
  test("a heading that says only Warnings keeps what's under it", () => {
    expect(findIn(wholePage(`# Dough\n\n${list}Warnings\n\nOur bakery also handles almonds, pecans and milk.\n`)!, "milk").length).toBeGreaterThan(0);
  });
  test.each([
    ["the last line looks unfinished", "# Bar\n\nIngredients: Rice Flour, Cane Sugar, Organic Whole\nMilk Powder\n\nNutrition Facts\n"],
    ["it lists one ingredient a line", "# Bar\n\nIngredients: Rice Flour, Cane Sugar, Palm Oil\n\nNatural Flavor\n\nWhey Powder\n\nNutrition Facts\n"],
    ["two flavors share a page", "# Crisps\n\nIngredients: Rice Flour, Palm Oil, Salt.\n\nCheddar\n\nIngredients: Rice Flour, Cheddar Cheese, Salt.\n"],
  ])("suggests nothing when %s", (_, page) => expect(wholePage(page)).toBeNull());
  test.each([["butter", "Peanut Butter Creamy"], ["butter", "Butter Chicken Sauce"], ["breadcrumbs", "Panko Crusted Shrimp"]])("%s isn't %s", (kind, title) => expect(isAbout(kind, { title, url: "https://a.example/p" })).toBe(false));
});

describe("opening a pack", () => {
  const pack = (text: string, code: string, name = "Vigo Italian style bread crumbs") => ({ code, name, text, updatedAt: 1, fetchedAt: Date.now() });
  test("another label expires the answers and waits for the cook to compare it", async () => {
    const { t, k, dish } = await sample();
    await t.run((ctx) => ctx.db.insert("products", pack("wheat flour, whey, salt", "0071072013618")));
    const which = await t.mutation(api.dishes.openPack, { hostKey: k.hostKey, code: "0071072013618" });
    if (which.kind !== "which") throw new Error(which.kind);
    expect(which).toMatchObject({ likely: true, ingredientIds: [(await dish()).ingredients[0].id] });
    expect((await dish()).onHold).toBe(false);
    await t.mutation(api.dishes.openPack, { hostKey: k.hostKey, code: "0071072013618", ingredientIds: which.ingredientIds });
    const beans = await dish();
    expect(beans.onHold).toBe(true);
    expect(beans.answers.every((a) => a.expired)).toBe(true);
    expect(beans.ingredients[0]).toMatchObject({ name: "Vigo Italian style bread crumbs", text: null, lookup: { state: "found", text: "wheat flour, whey, salt" } });
    // Scanned twice, it's still one swap.
    await t.mutation(api.dishes.openPack, { hostKey: k.hostKey, code: "0071072013618" });
    expect((await dish()).ingredients[0].swaps).toBe(1);
  });
  test("a pack used in two dishes puts both on hold", async () => {
    const { t, k } = await sample();
    await t.run((ctx) => ctx.db.insert("products", pack("olives, peanut oil", "0071072013618", "House olive oil")));
    const which = await t.mutation(api.dishes.openPack, { hostKey: k.hostKey, code: "0071072013618" });
    if (which.kind !== "which") throw new Error(which.kind);
    expect(which.ingredientIds).toHaveLength(2);
    await t.mutation(api.dishes.openPack, { hostKey: k.hostKey, code: "0071072013618", ingredientIds: which.ingredientIds });
    const table = (await t.query(api.dinners.table, { hostKey: k.hostKey }))!;
    expect(table.dishes.filter((d) => d.onHold).map((d) => d.name)).toEqual(["Roast chicken", "Green beans"]);
  });
  test("the same label changes nothing", async () => {
    const { t, k, dish } = await sample();
    await t.run((ctx) => ctx.db.insert("products", pack("rice flour, water, yeast, salt", "0041387530209")));
    expect(await t.mutation(api.dishes.openPack, { hostKey: k.hostKey, code: "0041387530209" })).toMatchObject({ kind: "same" });
    expect((await dish()).onHold).toBe(false);
  });
  test("a pack that could be anything asks what it's for, and nobody else's table can open one", async () => {
    const { t, k } = await sample();
    await t.run((ctx) => ctx.db.insert("products", pack("corn, salt", "00929783", "Family size")));
    const asked = await t.mutation(api.dishes.openPack, { hostKey: k.hostKey, code: "00929783" });
    expect(asked.kind).toBe("which");
    await expect(t.mutation(api.dishes.openPack, { hostKey: "nobody", code: "00929783" })).rejects.toThrow();
  });
});
