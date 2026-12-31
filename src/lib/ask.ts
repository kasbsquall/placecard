import { ALIASES, MAJOR } from "../../convex/lib/foods";
import { answerFor } from "../../convex/lib/reading";
import { parseSwap } from "../../convex/lib/swapSentence";
import { byFood } from "./quotes";
import { clearFor, list } from "./talk";
import type { Dish, Guest, Table } from "./types";

const plain = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const QUESTION = /^\W*(?:can|could|may|is|are|what|which|does|do|will|would|who)\b/i;
const ABOUT_FOOD = /\b(?:have|eat|try|taste|ok|okay|safe|fine|good|flagged|allerg\w+|avoid)\b/i;
/** People who aren't one guest: "everyone", "they", "a child with a nut allergy". */
const ANYBODY = /^(?:a|an|the|this|that|these|those|my|our|any\w*|every\w*|all|some\w*|no|nobody|guests?|people|kids?|they|he|she|it|we|i|you|there)\b/;
/** Words that don't change what is being asked. Any other word has to be a dish, a guest or a food, or the answer says it wasn't understood. */
const PLAIN_TALK = new Set(`a about ah all allergen allergic allergies allergy also am an and any anybody anyone anything are as at avoid be been bit but by can cannot can't child contain contains could did didn dish do does doesn don eat eating even everybody everyone everything
  fine flagged food for free from get give good got guest guests had has have having he her here hey him his how i if in into include includes is isn it its just know kid kids let like list listed made make me mean might my no nobody not now of off ok okay on one or our out people person please
  problem right s safe say served she should so some somebody someone something still sure t taste tell than thank thanks that the their them then there these they thing think this those to today tonight too trouble try uh um us use used was we well were what when whether which who why will with without won work would yes you your`.split(/\s+/));
/** Asks about the dinner as a whole, not about a dish. */
const WHOLE = /\b(?:what|which|everything|anything|all)\b/i;

const longestFirst = <T extends { name: string }>(all: T[]) => all.toSorted((a, b) => b.name.length - a.name.length);

/** Everyone named in full, taking the longest name first so "Ana Maria" isn't also heard as "Ana". Two Leos are both answered for. */
function namedIn<T extends { name: string }>(all: T[], said: string): { found: T[]; rest: string } {
  let rest = said;
  const names = new Set<string>();
  for (const one of longestFirst(all)) {
    const name = plain(one.name);
    if (!name.trim() || !rest.includes(name)) continue;
    names.add(name);
    rest = rest.replaceAll(name, "  ");
  }
  return { found: all.filter((one) => names.has(plain(one.name))), rest };
}

/** Every dish a sentence could mean. "The salad" is all the salads, so none of them is left out of the answer. */
function dishesIn(table: Table, said: string): { found: Dish[]; rest: string } {
  const named = namedIn(table.dishes, said);
  let rest = named.rest;
  const others = table.dishes.filter((d) => !named.found.includes(d)).map((d) => ({ d, words: plain(d.name).trim().split(" ") }));
  // The last word says what it is. An earlier one counts only on its own: "the Caesar", but not "a green smoothie".
  const found = others.filter(({ words }) => words.some((w, i) => {
    if (w.length < 3 || PLAIN_TALK.has(w) || !said.includes(` ${w} `) || !rest.includes(` ${w} `)) return false;
    const next = rest.split(` ${w} `)[1].trim().split(" ")[0];
    return i === words.length - 1 || !next || PLAIN_TALK.has(next);
  }));
  for (const w of new Set(found.flatMap(({ words }) => words.filter((x) => x.length > 2)))) if (found.some(({ words }) => words.at(-1) === w || !said.includes(` ${words.at(-1)} `))) rest = rest.replaceAll(` ${w} `, " ");
  return { found: [...named.found, ...found.map(({ d }) => d)], rest };
}

/** What's left once dishes, guests and small talk are gone: foods we know by name, and words we can't place. */
function leftIn(rest: string): { foods: string[]; unknown: string[] } {
  const phrases = rest.replace(/ tree nuts? /g, " tree_nuts ").trim().split(/\s+/).reduce<string[][]>((all, w) => {
    if (!w || PLAIN_TALK.has(w)) all.push([]);
    else all.at(-1)!.push(w.replace("_", " "));
    return all;
  }, [[]]).filter((p) => p.length > 0);
  const foods: string[] = [];
  const unknown: string[] = [];
  for (const phrase of phrases) {
    const words = phrase.map((word) => ({ word, majors: ALIASES[word] ?? MAJOR.filter((m) => m === word || m === `${word}s` || m.split(" ").at(-1) === `${word}s`) }));
    if (words.every(({ majors }) => majors.length > 0)) foods.push(...words.flatMap(({ majors }) => majors));
    else unknown.push(phrase.join(" "));
  }
  return { foods: [...new Set(foods)], unknown };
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

  const { foods, unknown } = leftIn(guests.rest);
  // "Is it safe for Priya?", when nobody here is called that.
  const absent = unknown.find((w) => asked.includes(` for ${w} `));
  if (absent && guests.found.length === 0 && dishes.found.length > 0) return `Nobody called ${absent[0].toUpperCase()}${absent.slice(1)} is at this table.`;
  const missing = unknown.map((w) => `I can't find “${w}” on this table.`);
  if (guests.found.length > 0) {
    if (dishes.found.length > 0) {
      // With a word we didn't get, only what was found is worth saying. "No match" could be about something else.
      const sure = (d: Dish, g: Guest) => missing.length === 0 || d.answers.find((a) => a.guestId === g.id)?.status !== "not_found";
      return [...missing, ...dishes.found.flatMap((d) => (d.onHold ? [held(d)] : [...guests.found.filter((g) => sure(d, g)).map((g) => forGuest(d, g)), ...(foods.length > 0 && missing.length === 0 ? [forFoods(d, foods)] : [])]))].join(" ");
    }
    if (!ABOUT_FOOD.test(sentence)) return null;
    if (missing.length > 0) return missing.join(" ");
    return WHOLE.test(sentence) ? guests.found.map((g) => wholeDinner(table, g)).join(" ") : null;
  }
  // With no guest named, a word we can't place is most likely a food: look for it on the labels.
  const wanted = [...foods, ...unknown];
  if (dishes.found.length > 0) return dishes.found.map((d) => (wanted.length > 0 ? forFoods(d, wanted) : forTable(d, table.guests))).join(" ");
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
