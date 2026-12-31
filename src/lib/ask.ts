import { MAJOR } from "../../convex/lib/foods";
import { answerFor, findIn } from "../../convex/lib/reading";
import { parseSwap } from "../../convex/lib/swapSentence";
import { byFood } from "./quotes";
import { clearFor, list } from "./talk";
import type { Dish, Guest, Table } from "./types";

const plain = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const QUESTION = /^\W*(?:can|could|may|is|are|what|which|does|do|will|would|who)\b/i;
const ABOUT_FOOD = /\b(?:have|eat|try|taste|ok|okay|safe|fine|good|flagged|allerg\w+|avoid)\b/i;
/** Words after a dish that don't make it another dish: "the Caesar tonight". */
const AFTER = "(?=(?:for|with|or|and|if|now|tonight|today|too|still|ok|okay|safe|fine|good|have|has|contain|contains|at|on|then|right|please)? )";
/** People who aren't one guest: "everyone", "they", "a child with a nut allergy". */
const ANYBODY = /^(?:a|an|the|this|that|these|those|my|our|any\w*|every\w*|all|some\w*|no|nobody|guests?|people|kids?|they|he|she|it|we|i|you|there)\b/;

const longestFirst = <T extends { name: string }>(all: T[]) => all.toSorted((a, b) => b.name.length - a.name.length);

/** Everyone named in full, taking the longest name first so "Ana Maria" isn't also heard as "Ana". */
function namedIn<T extends { name: string }>(all: T[], said: string): { found: T[]; rest: string } {
  let rest = said;
  const found = longestFirst(all).filter((one) => {
    const name = plain(one.name);
    if (!name.trim() || !rest.includes(name)) return false;
    rest = rest.replaceAll(name, "  ");
    return true;
  });
  return { found, rest };
}

/** Every dish a sentence could mean. "The salad" is all the salads, so none of them is left out of the answer. */
function dishesIn(table: Table, said: string): { found: Dish[]; rest: string } {
  const named = namedIn(table.dishes, said);
  if (named.found.length > 0) return named;
  const found = table.dishes.filter((d) => {
    const words = plain(d.name).trim().split(" ");
    return words.some((w, i) => w.length > 2 && (i === words.length - 1 ? said.includes(` ${w} `) : new RegExp(` ${w} ${AFTER}`, "u").test(`${said} `)));
  });
  const words = found.flatMap((d) => plain(d.name).trim().split(" "));
  return { found, rest: words.reduce((t, w) => t.replaceAll(` ${w} `, " "), said) };
}

/** The foods asked about: "have milk", "any wheat in", "nut free", "with a sesame allergy". */
function foodsIn(rest: string): string[] {
  const t = rest.replace(/\s+/g, " ").trim();
  const phrase = [/\b(\p{L}+(?: \p{L}+)?) free\b/u, /\bwith (?:an? )?(.+?) allerg/u, /\bthere (?:any )?(.+?) in\b/u, /\b(?:have|has|contain|contains|include) (?:any |some )?(.+)$/u]
    .map((r) => r.exec(t)?.[1]).find(Boolean);
  if (!phrase) return [];
  return phrase.replace(/\b(?:the|is|are|it|in|any|a|an|on|at|this|that)\b/g, " ").split(/ (?:and|or) /).flatMap((part) => {
    const word = part.replace(/\s+/g, " ").trim();
    if (!word) return [];
    const major = MAJOR.filter((food) => findIn(word, food).length > 0 && food.includes(word.replace(/s$/, "")));
    return major.length > 0 ? major : [word];
  });
}

const held = (dish: Dish) => `${dish.name}: on hold. The ${dish.lastSwap?.from ?? "label"} changed and nobody has read the new label.`;
const notRead = (dish: Dish, unread: string[]) =>
  unread.length > 0 ? `${dish.name}: can't answer yet. Nobody has read the ${list(unread)}.` : `${dish.name}: can't answer yet. Nothing is listed in it.`;
const PROMISE = "That isn't a promise it's safe.";

const forGuest = (dish: Dish, { id, name, avoids }: Guest) => {
  const answer = dish.answers.find((a) => a.guestId === id);
  if (dish.onHold || !answer || answer.expired) return held(dish);
  if (answer.status === "found") return `${dish.name}, for ${name}: ${list(byFood(answer.hits).map((hits) => `${hits[0].avoid}, found in “${hits[0].quote}”`))}.`;
  if (answer.status === "unread") return notRead(dish, answer.unread);
  return `${dish.name}, for ${name}: ${clearFor(avoids).replace(/^N/, "n")}. ${PROMISE}`;
};

const forFoods = (dish: Dish, foods: string[]) => {
  if (dish.onHold) return held(dish);
  const { status, hits, unread } = answerFor(foods, dish.ingredients.map((i) => ({ id: i.id, name: i.name, text: i.text ?? undefined })));
  if (status === "found") return `${dish.name}: ${list(byFood(hits).map((h) => `${h[0].avoid}, found in “${h[0].quote}”`))}.`;
  return status === "unread" ? notRead(dish, unread) : `${dish.name}: ${clearFor(foods).replace(/^N/, "n")}. ${PROMISE}`;
};

const forTable = (dish: Dish, guests: Guest[]) => {
  if (dish.onHold) return held(dish);
  const flagged = dish.answers.filter((a) => a.status === "found").map((a) => guests.find((g) => g.id === a.guestId)?.name ?? "");
  const unread = dish.ingredients.filter((i) => i.text === null).map((i) => i.name);
  if (flagged.length === 0) return unread.length > 0 || dish.ingredients.length === 0 ? notRead(dish, unread) : `${dish.name}: no match for anyone at this table, on the labels read. ${PROMISE}`;
  return `${dish.name}: flagged for ${list(flagged)}.${unread.length > 0 ? ` Nobody has read the ${list(unread)}.` : ""}`;
};

const wholeDinner = (table: Table, { id, name }: Guest) => {
  const is = (status: string) => table.dishes.filter((d) => !d.onHold && d.answers.some((a) => a.guestId === id && a.status === status)).map((d) => d.name.toLowerCase());
  const [flagged, unread, onHold] = [is("found"), is("unread"), table.dishes.filter((d) => d.onHold).map((d) => d.name.toLowerCase())];
  return [
    flagged.length > 0 ? `${name} is flagged for the ${list(flagged)}.` : `Nothing on the labels read is flagged for ${name}.`,
    unread.length > 0 && `Not read yet: the ${list(unread)}.`,
    onHold.length > 0 && `On hold: the ${list(onHold)}.`,
  ].filter(Boolean).join(" ");
};

/** Answers "Can Maya eat the green beans?" from what's on the table right now. Null means it wasn't a question we know. */
export function answerTo(table: Table, sentence: string): string | null {
  if (!QUESTION.test(sentence) && !sentence.trim().endsWith("?")) return null;
  // "I swapped the butter, can Leo still have it?" is a change first. The old label can't answer it.
  if (parseSwap(sentence, table.dishes.flatMap((d) => d.ingredients))?.ids.length) return null;
  const asked = plain(sentence.replace(QUESTION, " "));
  const dishes = dishesIn(table, asked);
  const guests = namedIn(table.guests, dishes.rest);

  const who = / ?(.+?) (?:still |also |please )?(?:have|eat|try|taste) /.exec(plain(sentence).replace(/^ (?:can|could|may|will|would) /, " | ").split(" |")[1] ?? "")?.[1] ?? "";
  const strangers = namedIn(table.guests, ` ${who} `).rest.split(/ and | or /).map((w) => w.trim()).filter((w) => w && !ANYBODY.test(w) && w.split(" ").length <= 2);
  if (strangers.length > 0) {
    if (guests.found.length === 0 && dishes.found.length === 0) return null;
    return `Nobody called ${list(strangers.map((w) => w.replace(/(?<!\p{L})\p{L}/gu, (c) => c.toUpperCase())))} is at this table.`;
  }

  if (guests.found.length > 0) {
    if (dishes.found.length > 0) return dishes.found.flatMap((d) => (d.onHold ? [held(d)] : guests.found.map((g) => forGuest(d, g)))).join(" ");
    if (!ABOUT_FOOD.test(sentence)) return null;
    const missing = / (?:have|eat|try|taste) (?:the|a|an|some|any|my|our) (.+?) $/.exec(asked)?.[1] ?? /^ (?:the|a|an|my|our) (.+?) (?:ok|okay|safe|fine|good) /.exec(asked)?.[1];
    if (missing) return `I can't find “${missing}” on this table.`;
    return guests.found.map((g) => wholeDinner(table, g)).join(" ");
  }
  const foods = foodsIn(dishes.rest);
  if (dishes.found.length > 0) return dishes.found.map((d) => (foods.length > 0 ? forFoods(d, foods) : forTable(d, table.guests))).join(" ");
  return null;
}

/** Reads an answer out loud, for a cook with busy hands. Resolves when it's done talking. */
export function sayAloud(text: string): Promise<void> {
  if (!("speechSynthesis" in window)) return Promise.resolve();
  return new Promise((done) => {
    const voice = new SpeechSynthesisUtterance(text.replace(/[“”]/g, ""));
    voice.lang = "en-US";
    const finish = () => { clearTimeout(limit); done(); };
    const limit = setTimeout(finish, 15_000);
    voice.onend = finish;
    voice.onerror = finish;
    speechSynthesis.cancel();
    speechSynthesis.speak(voice);
  });
}
