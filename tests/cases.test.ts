import { expect, test } from "vitest";
import cases from "../eval/cases.json";
import { answerFor } from "../convex/lib/reading";
import { cleanAvoids, tidy } from "../convex/lib/table";
import { labelOn } from "../convex/lib/webLabel";

// 775 cases a separate AI reviewer wrote in three rounds to break our rules, each one [what a guest avoids, words on a pack].
// The rules were fixed against them, so they guard what works now. They don't measure unseen labels.
const flags = ([avoid, text]: string[]) =>
  answerFor(cleanAvoids([avoid]), [{ id: 1, name: "item", text: tidy(text) }]).status === "found";
const missed = (list: string[][]) => list.filter((c) => !flags(c)).map((c) => c.join(" | "));

test("471 names a food goes by, none missed", () => {
  expect(cases.names.length).toBe(471);
  expect(missed(cases.names)).toEqual([]);
});

test("126 ways a guest writes an allergy, 1 missed: a typo", () => {
  expect(cases.typed.length).toBe(126);
  expect(missed(cases.typed)).toEqual(["penuts | peanuts"]);
});

test("137 lookalikes, 120 left alone; the rest are flagged to be careful", () => {
  expect([cases.lookalikes.length, cases.lookalikes.filter((c) => !flags(c)).length]).toEqual([137, 120]);
});

test("41 product pages, no warning lost", () => {
  expect(cases.pages.length).toBe(41);
  const lost = cases.pages.filter(([avoid, page]) => {
    const label = labelOn(page);
    return label !== null && !flags([avoid, label]);
  });
  expect(lost).toEqual([]);
});
