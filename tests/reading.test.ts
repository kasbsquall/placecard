import { describe, expect, test } from "vitest";
import { answerFor, findIn } from "../convex/lib/reading";
import { realBarcode } from "../convex/lib/barcode";
import { ingredientName } from "../convex/lib/recipe";
import { cleanAvoids } from "../convex/lib/table";
import { isSpecific, labelFor, labelOn, searchFor } from "../convex/lib/webLabel";
import { parseSwap } from "../convex/lib/swapSentence";

const quotes = (text: string, avoid: string) => findIn(text, avoid).map((s) => s.quote);

describe("quoting the label", () => {
  const label = "INGREDIENTS: enriched wheat flour, sesame seeds, whey (milk), salt.";
  test("quotes the whole ingredient", () => {
    expect(quotes(label, "sesame")).toEqual(["sesame seeds"]);
    expect(quotes(label, "milk")).toEqual(["whey (milk)"]);
    expect(quotes(label, "wheat")).toEqual(["enriched wheat flour"]);
  });
  test("every quote is really in the text at its offsets", () => {
    for (const avoid of ["milk", "wheat", "sesame"]) {
      for (const s of findIn(label, avoid)) expect(label.slice(s.start, s.end)).toBe(s.quote);
    }
  });
  test("keeps brackets balanced", () => {
    expect(quotes("water, anchovy paste (anchovies, salt), sugar", "fish")[0]).toBe("anchovy paste");
    expect(quotes("cheese cultures (salt, milk), rice", "milk")).toContain("milk");
  });
});

describe("words that look like something else", () => {
  test.each([
    ["cocoa butter, sugar", "milk"], ["coconut milk", "milk"], ["cream of tartar", "milk"],
    ["buckwheat", "wheat"], ["rice flour", "wheat"], ["eggplant", "eggs"], ["nutmeg", "tree nuts"],
    ["butternut squash", "tree nuts"], ["roasted peanuts", "tree nuts"],
  ])("%s is not %s", (text, avoid) => expect(findIn(text, avoid)).toEqual([]));
  test.each([
    ["almond milk", "tree nuts"], ["soy milk", "soy"], ["peanut butter", "peanuts"],
    ["Worcestershire sauce", "fish"], ["tahini", "sesame"], ["panko", "wheat"], ["cocoa butter, butter", "milk"],
  ])("%s does name %s", (text, avoid) => expect(findIn(text, avoid)).not.toEqual([]));
  test("a guest can avoid something that isn't a major allergen", () => {
    expect(quotes("Cremini mushrooms, thyme", "mushroom")).toEqual(["Cremini mushrooms"]);
    expect(quotes("tomato paste", "tomatoes")).toEqual(["tomato paste"]);
  });
});

describe("never missing a food that's there", () => {
  test.each([
    ["dairy", "butter, cream, whey"], ["egg", "mayonnaise"], ["tree nut", "almonds"], ["nut", "walnuts"], ["nuts", "peanuts"],
    ["peanut", "groundnut oil"], ["gluten", "wheat flour"], ["gluten", "barley malt"], ["shell fish", "shrimp"], ["seafood", "cod"],
    ["sulfites", "contains sulfite"], ["grapes", "grape juice"], ["apples", "apple juice"], ["olives", "olive oil"], ["limes", "lime"],
    ["strawberry", "strawberries"], ["cherries", "cherry"], ["tomatoes", "tomato"], ["maní", "aceite de maní"], ["jalapeno", "jalapeño"], ["açaí", "acai pulp"],
  ])("%s is in %s", (avoid, text) => expect(findIn(text, avoid)).not.toEqual([]));
  test.each([
    ["milk", ["cheeses", "caseinates", "buttercream", "half and half", "half-and-half", "paneer", "kefir", "pecorino", "crème fraîche", "almond milk chocolate", "MILK", "nonfat\u00a0milk"]],
    ["eggs", ["yolk", "eggwhite", "egg whites", "lysozyme", "hollandaise"]],
    ["fish", ["catfish", "whitefish", "snapper", "surimi", "caviar", "anchovies", "anchovy"]],
    ["shellfish", ["crabmeat", "oyster sauce", "mussels", "scallops", "squid"]],
    ["tree nuts", ["nut butter", "chestnuts", "pesto", "nutella", "pine nuts", "brazil nut"]],
    ["peanuts", ["ground nuts", "arachis oil", "monkey nuts", "satay"]],
    ["wheat", ["breadcrumb", "noodle", "flours", "wholewheat", "wholemeal", "orzo", "matzo", "cornbread stuffing (enriched flour)"]],
    ["soy", ["soymilk", "soyabean", "soya", "natto"]],
    ["sesame", ["hummus", "halvah", "tahina", "za'atar", "za’atar"]],
  ])("%s goes by many names", (avoid, texts) => {
    expect(texts.filter((t) => findIn(t, avoid).length === 0)).toEqual([]);
  });
  test("accents don't move the quote", () => {
    const label = "piñón, crème fraîche (milk), jalapeño";
    expect(quotes(label, "milk")).toEqual(["crème fraîche (milk)"]);
    expect(quotes(label, "jalapeno")).toEqual(["jalapeño"]);
  });
  test("a label that repeats a word can't bloat the answer", () => {
    expect(answerFor(["aa"], [{ id: 1, name: "x", text: "aa,".repeat(900) }]).hits).toHaveLength(12);
  });
});

describe("what a guest writes around a food", () => {
  test.each([["gluten free", "enriched wheat flour"], ["dairy-free", "whole milk"], ["I'm allergic to peanuts", "peanuts"], ["severe peanut allergy", "peanuts"], ["peanuts (severe)", "peanuts"], ["raw eggs", "eggs"], ["peanuts or tree nuts", "almonds"], ["deathly allergic to shrimp", "shrimp"], ["my son can't have almonds", "almonds"], ["my son can't have kiwi", "kiwi puree"], ["anything with walnuts", "walnuts"], ["anything with corn", "cornstarch"], ["roasted cashews", "cashews"], ["EpiPen for cashews", "cashews"], ["no wheat for me", "wheat flour"], ["avoiding soy for medical reasons", "tofu"], ["no kiwi for my son", "kiwi"], ["nuts can't have any", "walnuts"], ["not a fan of mushrooms", "mushrooms"], ["mustard seeds", "mustard flour"], ["wheat products", "linguine"]])(
    "%s is flagged by %s", (typed, text) => expect(answerFor(cleanAvoids([typed]), [{ id: 1, name: "item", text }]).status).toBe("found"));
  test("filler is dropped, and a list with nothing but filler is refused", () => {
    expect(cleanAvoids(["no peanuts for my son"])).toEqual(["peanuts"]);
    expect(() => cleanAvoids(["my allergy"])).toThrow("Write just the food");
    expect(cleanAvoids([""])).toEqual([]);
  });
  test("a phrase only widens to the family it names", () => {
    expect(quotes("almonds", "pine nuts")).toEqual([]);
    expect(quotes("whole milk", "coconut milk")).toEqual([]);
  });
});

describe("answers", () => {
  test("an unread ingredient never comes out clear", () => {
    expect(answerFor(["fish"], [{ id: 1, name: "salt", text: "salt" }, { id: 2, name: "sauce" }]).status).toBe("unread");
  });
  test("a dish with nothing listed is unread", () => expect(answerFor(["fish"], []).status).toBe("unread"));
  test("an unread product is still flagged by its own name", () => {
    const a = answerFor(["fish"], [{ id: 1, name: "Anchovy paste" }]);
    expect(a.status).toBe("found");
    expect(a.hits[0].source).toBe("name");
  });
  test("read in full with nothing named", () => {
    expect(answerFor(["fish"], [{ id: 1, name: "salt", text: "salt" }]).status).toBe("not_found");
  });
});

describe("hearing a swap", () => {
  const list = [{ id: 1, name: "breadcrumbs" }, { id: 2, name: "Caesar dressing" }, { id: 3, name: "butter" }, { id: 4, name: "butter lettuce" }];
  test("names the ingredient and the new product", () => {
    expect(parseSwap("I swapped the bread crumbs for Harvest panko.", list)).toEqual({ ids: [1], product: "Harvest panko", sure: true });
  });
  test("works without a new product, and with part of a name", () => {
    expect(parseSwap("we changed the dressing", list)).toEqual({ ids: [2], product: null, sure: false });
  });
  test.each([
    ["I used Harvest panko instead of the breadcrumbs.", "Harvest panko"],
    ["We ran out of breadcrumbs, so I used panko.", "panko"],
    ["I swapped out the breadcrumbs", null],
    ["We ran out of breadcrumbs, so I used a different one.", null],
    ["I changed the breadcrumbs to another brand", null],
  ])("hears it the way people say it: %s", (words, product) => {
    expect(parseSwap(words, list)).toEqual({ ids: [1], product, sure: true });
  });
  test("the new product is never taken for the old one", () => {
    expect(parseSwap("I replaced the breadcrumbs with butter", list)?.ids).toEqual([1]);
  });
  test("returns every match so the cook can be asked", () => {
    expect(parseSwap("I changed the butter lettuce", list)?.ids).toEqual([3, 4]);
  });
  test.each(["I swapped the butter chicken", "I swapped the dressing", "I swapped the breadcrumbs and the butter"])("asks before acting on %s", (words) => {
    expect(parseSwap(words, list)?.sure).toBe(false);
  });
  test("ignores talk that isn't a swap", () => expect(parseSwap("the breadcrumbs look great", list)).toBeNull());
});

describe("recipe lines", () => {
  test.each([
    ["2 garlic cloves finely chopped", "garlic cloves"], ["1 tbsp olive oil plus extra for the dish", "olive oil"], ["2 x 400g cans chopped tomatoes", "chopped tomatoes"], ["500g beef mince", "beef mince"], ["1 1/2 cups all-purpose flour", "all-purpose flour"],
    ["125g ball mozzarella roughly torn", "mozzarella"], ["large handful basil leaves torn (optional)", "basil leaves"],
    ["1/2 teaspoon Worcestershire sauce", "Worcestershire sauce"], ["salt", "salt"], ["1 lb boneless, skinless chicken thighs", "skinless chicken thighs"], ["1 cup unsalted, roasted cashews", "roasted cashews"], ["2 large eggs, beaten", "eggs"], ["1 (14 oz) can coconut milk", "coconut milk"], ["400ml/14fl oz milk", "oz milk"],
  ])("%s is %s", (line, name) => expect(ingredientName(line)).toBe(name));
});

test("barcodes are checked like a till does", () => {
  for (const code of ["041196910759", "0041196910759", "96385074", "4006381333931"]) expect(realBarcode(code)).toBe(code);
  expect(realBarcode("04252614")).toBe("042100005264");
  for (const code of ["041196910758", "123", "abc", "0411969107590000"]) expect(realBarcode(code)).toBeNull();
});

describe("a label that names only the family", () => {
  test.each([["cashews", "Contains: tree nuts"], ["walnuts", "contains nuts"], ["salmon", "Contains: fish"], ["shrimp", "Contains: crustacean shellfish"], ["whey", "Contains: milk"],
    ["celiac", "wheat flour"], ["celiac", "malted barley"], ["mayo", "Contains: egg"]])("%s is flagged by %s", (avoid, text) => expect(findIn(text, avoid)).toHaveLength(1));
  test.each([["cashews", "almonds, coconut"], ["salmon", "tuna"], ["cashews", "nutmeg"], ["whey", "coconut milk"], ["milk", "dairy-free spread"], ["wheat", "gluten free oats"], ["eggs", "egg-free Caesar dressing"], ["peanuts", "nut-free bakery"]])("%s isn't flagged by %s", (avoid, text) => expect(findIn(text, avoid)).toHaveLength(0));
  test.each([["eggs", "Pasteurised Egg Free Range"], ["wheat", "Not gluten free"], ["wheat", "This product is not wheat free"], ["milk", "not certified dairy-free"], ["milk", "isn't milk free"], ["celiac disease", "wheat flour"]])("%s is still flagged by %s", (avoid, text) => expect(findIn(text, cleanAvoids([avoid])[0])).toHaveLength(1));
  test("what guests type around a food is dropped", () => expect(cleanAvoids(["Nut allergy", "allergic to shrimp", "celiac disease", "lactose intolerant"])).toEqual(["nut", "shrimp", "celiac", "lactose"]));
});

describe("labels found on the web", () => {
  const page = (markdown: string, title = "Harvest Panko Bread Crumbs", url = "https://example.com/p") => ({ title, url, markdown });
  test("copies the list and the allergen lines after it", () => {
    expect(labelOn("## Ingredients & Allergens:\n\nIngredients: Unsweetened chocolate, cane sugar, **soy** lecithin.\n\nMay contain milk.\n\n### 20% off")).toBe("Unsweetened chocolate, cane sugar, soy lecithin.\nMay contain milk.");
    expect(labelOn("Ingredients\n\nWheat Flour, Cane Sugar, Yeast, Salt.\n\nContains\n\nWheat.\n\nNutrition Facts\n\nContains 4 servings")).toBe("Wheat Flour, Cane Sugar, Yeast, Salt.\nContains: Wheat.");
  });
  test("doesn't take menus or one-word entries for a label", () => {
    expect(labelOn("[Baking Ingredients](https://a.com/x,y,z)\n\nPantry\n\nIngredients\n\nAdd to cart")).toBeNull();
    expect(labelOn("no list here")).toBeNull();
    expect(labelOn("Ingredients: bread crumbs [enriched flour (wheat flour, niacin, iron) corn syrup")).toBeNull();
  });
  test("puts a list back together, and gives up when it was cut short", () => {
    expect(labelOn("Ingredients: Wheat flour, water, salt,\nwhey, butter, sesame seeds.\n\nReviews")).toBe("Wheat flour, water, salt,\nwhey, butter, sesame seeds.");
    expect(labelOn("Ingredients:\nCrust: flour, water, salt.\nFilling: cream, egg, sugar.\nNutrition facts")).toContain("cream, egg, sugar");
    expect(labelOn("Ingredients: wheat flour, water, salt.\nNutrition facts\nCalories 110\nContains: milk.")).toContain("Contains: milk.");
    expect(labelOn("Ingredients: wheat flour, water, salt.\nAllergen Information:\nMilk, egg")).toContain("Allergen Information: Milk, egg");
  });
  test("keeps the small print that starts like a warning, and refuses one cut short", () => {
    expect(labelOn("Ingredients: Wheat Flour, Water, Salt.\nContains 2% or less of sesame seeds.\nNutrition facts")).toContain("sesame seeds");
    expect(labelOn("Ingredients: Wheat Flour, Water, Salt.\nContains: Wheat, Soy,\nMilk, Sesame.")).toContain("Milk, Sesame.");
    expect(labelOn("Ingredients: Wheat Flour, Water, Salt.\nContains: Wheat, Soy,")).toBeNull();
  });
  test.each(["wheat flour, water, salt,", "wheat flour, water, salt and", "wheat flour, water, salt.\nAllergen Information:", "wheat flour, water, yeast... Read more", "wheat flour, water, yeast\nShow more", "DISTILLEDWHITEVINEGAR, SOYLECITHIN, SALT"])(
    "a cut list is refused: %s", (cut) => expect(labelOn(`Ingredients: ${cut}`)).toBeNull());
  test("only believes a page about that product", () => {
    const text = "Ingredients: wheat flour, salt, yeast";
    const find = (product: string, title: string, url?: string) => labelFor(product, "breadcrumbs", [page(text, title, url)]);
    expect(labelFor("Harvest panko", "breadcrumbs", [page(text, "Kikko panko"), page(text)])?.title).toBe("Harvest Panko Bread Crumbs");
    expect(find("Harvest panko", "Panko", "https://www.harvestfoods.com/panko")).not.toBeNull();
    for (const [product, title] of [["Harvest panko", "Best panko of 2026"], ["Progresso", "Progresso Chicken Noodle Soup"], ["Harvest panko", "Harvest Panko Chicken recipe"], ["Harvest panko", "Harvest Gluten-Free Panko"], ["Harvest panko", "Harvest Creamy Panko"]]) expect(find(product, title)).toBeNull();
  });
  test("searches for the product, and adds the food only when its name doesn't say", () => {
    expect(searchFor("Swanson chicken broth", "vegetable broth")).toBe("swanson chicken broth");
    expect(searchFor("Progresso Italian Style", "breadcrumbs")).toBe("progresso italian style breadcrumbs");
    expect(labelOn("Ingredients: flour, whey, sesame seeds.\nFoods related to flour, plain, by Acme")).toBe("flour, whey, sesame seeds.");
  });
  test("a kind of food without a brand isn't looked up", () => {
    expect(["panko", "crumbs", "Harvest panko", "Progresso"].map((p) => isSpecific(p, "breadcrumbs"))).toEqual([false, false, true, true]);
  });
});
