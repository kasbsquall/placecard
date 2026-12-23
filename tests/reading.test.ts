import { describe, expect, test } from "vitest";
import { answerFor, findIn } from "../convex/lib/reading";
import { realBarcode } from "../convex/lib/barcode";
import { ingredientName } from "../convex/lib/recipe";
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
    expect(answerFor(["aa"], [{ id: 1, name: "x", text: "aa,".repeat(900) }]).hits).toHaveLength(2);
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
    ["1/2 teaspoon Worcestershire sauce", "Worcestershire sauce"], ["salt", "salt"], ["2 large eggs, beaten", "eggs"], ["1 (14 oz) can coconut milk", "coconut milk"], ["400ml/14fl oz milk", "oz milk"],
  ])("%s is %s", (line, name) => expect(ingredientName(line)).toBe(name));
});

test("barcodes are checked like a till does", () => {
  for (const code of ["041196910759", "0041196910759", "96385074", "4006381333931"]) expect(realBarcode(code)).toBe(code);
  for (const code of ["041196910758", "123", "abc", "0411969107590000"]) expect(realBarcode(code)).toBeNull();
});
