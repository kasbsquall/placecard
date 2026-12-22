import { describe, expect, test } from "vitest";
import { answerFor, findIn } from "../convex/lib/reading";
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
    expect(parseSwap("I swapped the bread crumbs for Harvest panko.", list)).toEqual({ ids: [1], product: "Harvest panko" });
  });
  test("works without a new product, and with part of a name", () => {
    expect(parseSwap("we changed the dressing", list)).toEqual({ ids: [2], product: null });
  });
  test("the new product is never taken for the old one", () => {
    expect(parseSwap("I replaced the breadcrumbs with butter", list)?.ids).toEqual([1]);
  });
  test("returns every match so the cook can be asked", () => {
    expect(parseSwap("I changed the butter lettuce", list)?.ids).toEqual([3, 4]);
  });
  test("ignores talk that isn't a swap", () => expect(parseSwap("the breadcrumbs look great", list)).toBeNull());
});
