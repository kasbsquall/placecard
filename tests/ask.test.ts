import { describe, expect, test } from "vitest";
import { answerFor } from "../convex/lib/reading";
import { parseSwap } from "../convex/lib/swapSentence";
import { answerTo } from "../src/lib/ask";
import type { Table } from "../src/lib/types";

const guests = [["g1", "Maya", ["sesame", "wheat"]], ["g2", "Leo", ["milk"]], ["g3", "Will", ["kiwi"]], ["g4", "Ana", ["fish"]], ["g5", "Ana Maria", ["peanuts"]]]
  .map(([id, name, avoids]) => ({ id, name, avoids: avoids as string[] }));
const dish = (name: string, given: [string, string | null][], onHold = false) => {
  const ingredients = given.map(([n, text], i) => ({ id: `${name}${i}`, name: n, kind: n, text }));
  return {
    id: name, name, onHold, lastSwap: onHold ? { from: given[0][0] } : undefined, ingredients,
    answers: guests.map((g) => ({ guestId: g.id, expired: onHold, ...answerFor(g.avoids, ingredients.map((i) => ({ id: i.id, name: i.name, text: i.text ?? undefined }))) })),
  };
};
const dishes = [
  dish("Garden salad", [["lettuce", "lettuce"]]), dish("Caesar salad", [["croutons", "wheat flour, salt"], ["dressing", "oil, anchovies, egg"]]), dish("Gravy", [["beef stock", "beef, salt"], ["butter", "cream, salt"]]),
  dish("Pie", [["apples", "apples"]]), dish("Peanut pie", [["filling", "peanuts, sugar"]]), dish("Green beans", [["breadcrumbs", "wheat flour"]], true), dish("Peach dip", [["peaches", null]]), dish("Brownies", []),
];
const table = { guests, dishes } as unknown as Table;
const ingredients = dishes.flatMap((d) => d.ingredients);

/** A wrong voice is worse than none, so each of these once got a different, wrong answer. */
describe("questions asked out loud", () => {
  test.each([
    ["Does the gravy have milk?", /milk, found in “cream”/], ["Is there wheat in the gravy?", /no wheat/], ["Is the peanut pie nut free?", /found in “peanuts”/],
    ["Can Maya have the salad?", /Garden salad.*Caesar salad, for Maya: wheat/], ["Can Ana Maria have the peanut pie?", /for Ana Maria: peanuts/], ["Is the peanut pie ok for Ana?", /^Peanut pie, for Ana: no fish/],
    ["Can Maya and Leo have the gravy?", /for Maya.*for Leo: milk/], ["Will Maya be ok with the Caesar salad?", /for Maya: wheat/], ["Can Priya have the pie?", /Nobody called Priya/],
    ["Can Maya have the cookies?", /can't find “cookies”/], ["Can Leo have a green smoothie?", /can't find “green smoothie”/], ["Can Leo eat the dip?", /Nobody has read the peaches/], ["Are the brownies ok?", /Nothing is listed/],
    ["Can Maya eat the green beans?", /on hold/], ["What can Leo eat?", /gravy\. Not read yet: the peach dip and brownies\. On hold: the green beans/],
    ["Is the gravy made with milk?", /milk, found/], ["Is milk in the gravy?", /milk, found/], ["Is the gravy free of milk?", /milk, found/], ["Can someone allergic to milk have the gravy?", /milk, found/], ["Is the gravy dairy free for Maya?", /for Maya: no.*milk, found/],
    ["Can Maya have stuffing?", /^I can't find “stuffing” on this table\.$/], ["Is stuffing safe for Maya?", /^I can't find “stuffing”/], ["Would Maya be ok with the brownies?", /Nothing is listed/], ["Can Maya have the pumpkin pie?", /^I can't find “pumpkin” on this table\.$/], ["Is the pie safe for Priya?", /Nobody called Priya/],
    ["Can Maya have the pie and the salad?", /Pie, for Maya.*Caesar salad, for Maya: wheat/], ["Can Leo have the gravy and the brownies?", /Gravy, for Leo: milk.*Brownies: can't answer/], ["Does the pie have apples?", /apples, found/],
  ])("%s", (question, answer) => expect(answerTo(table, question)).toMatch(answer));

  test.each(["Is Maya here yet?", "Can you pass the salt?", "I swapped the butter, can Leo still have the gravy?", "Can you note that I swapped the butter in the gravy?"])("doesn't answer: %s", (words) => expect(answerTo(table, words)).toBeNull());
  test("two guests with one name are both answered for", () => {
    const twins = { ...table, guests: [...table.guests.filter((g) => g.name === "Leo"), { ...table.guests[4], name: "Leo" }] } as Table;
    expect(answerTo(twins, "Can Leo have the peanut pie?")).toMatch(/no milk.*peanuts, found/);
  });
  test("egg stays a food when a dish has it in its name", () => {
    const more = { ...table, dishes: [...table.dishes, { ...dish("Egg salad", [["filling", "eggs"]]) }] } as unknown as Table;
    expect(answerTo(more, "Does the salad have egg?")).toMatch(/Garden salad: no egg.*Caesar salad: eggs, found/);
  });
  test("never calls anything safe", () => {
    for (const d of dishes) for (const g of guests) expect(answerTo(table, `Is the ${d.name} safe for ${g.name}?`)).not.toMatch(/(?<!promise it's )safe/);
  });
});

describe("changes said out loud", () => {
  test.each([
    ["I swapped in ghee for the butter", ["Gravy1"], "ghee"], ["We were out of butter so I used ghee", ["Gravy1"], "ghee"], ["I swapped the butter for flour, can Maya still have it?", ["Gravy1"], "flour"],
    ["We're out of dressing, I grabbed ranch", ["Caesar salad1"], null], ["I swapped the butter, had to get another brand", ["Gravy1"], null],
    ["Could you note that I swapped the butter for flour in the gravy?", ["Gravy1"], "flour in the gravy"], ["I didn't have panko so I swapped the croutons for rice cakes", ["Caesar salad0"], "rice cakes"],
  ])("%s", (words, ids, product) => expect(parseSwap(words, ingredients)).toMatchObject({ ids, product }));
  test.each(["Don't swap the butter", "I didn't change the dressing", "Should I swap the butter?", "I never swapped the croutons", "If we ran out of butter I'd cry", "We almost ran out of butter", "Can I swap the butter?"])("nothing happened: %s", (words) => expect(parseSwap(words, ingredients)).toBeNull());
});
