import { byFood } from "./quotes";
import { clearFor, list } from "./talk";
import type { Dish, Table } from "./types";

const plain = (s: string) => ` ${s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, " ").trim()} `;
const QUESTION = /^\W*(?:can|could|may|is|are|what|which|does|will|would|who)\b/i;

/** The dish a sentence means, by its full name or any longer word of it. */
function dishIn(table: Table, said: string): Dish | undefined {
  return table.dishes.find((d) => said.includes(plain(d.name)))
    ?? table.dishes.find((d) => plain(d.name).trim().split(" ").some((w) => w.length > 3 && said.includes(` ${w} `)));
}

const spoken = (dish: Dish, guestId: string, name: string, avoids: string[]) => {
  const answer = dish.answers.find((a) => a.guestId === guestId);
  if (dish.onHold || !answer || answer.expired) return `${dish.name}: on hold. The ${dish.lastSwap?.from ?? "label"} changed and nobody has read the new label.`;
  if (answer.status === "found") return `${dish.name}, for ${name}: ${list(byFood(answer.hits).map((hits) => `${hits[0].avoid}, found in “${hits[0].quote}”`))}.`;
  if (answer.status === "unread") return `${dish.name}: can't answer yet. Nobody has read the ${list(answer.unread)}.`;
  return `${dish.name}, for ${name}: ${clearFor(avoids).replace(/^N/, "n")}. That isn't a promise it's safe.`;
};

/** Answers "Can Maya eat the green beans?" from what's on the table right now. Null means it wasn't a question we know. */
export function answerTo(table: Table, sentence: string): string | null {
  if (!QUESTION.test(sentence) && !sentence.trim().endsWith("?")) return null;
  const said = plain(sentence);
  const guest = table.guests.find((g) => said.includes(plain(g.name)));
  const dish = dishIn(table, said);
  if (guest && dish) return spoken(dish, guest.id, guest.name, guest.avoids);
  if (dish) {
    if (dish.onHold) return `${dish.name} is on hold. The ${dish.lastSwap?.from ?? "label"} changed and nobody has read the new label.`;
    const named = dish.answers.filter((a) => a.status === "found").map((a) => table.guests.find((g) => g.id === a.guestId)?.name ?? "");
    const unread = dish.ingredients.filter((i) => i.text === null).map((i) => i.name);
    return [named.length > 0 ? `${dish.name}: flagged for ${list(named)}.` : `${dish.name}: no match on the labels read.`, unread.length > 0 && `Nobody has read the ${list(unread)}.`].filter(Boolean).join(" ");
  }
  if (guest) {
    const flagged = table.dishes.filter((d) => d.answers.some((a) => a.guestId === guest.id && a.status === "found" && !a.expired)).map((d) => d.name.toLowerCase());
    const held = table.dishes.filter((d) => d.onHold).map((d) => d.name.toLowerCase());
    return [flagged.length > 0 ? `${guest.name} is flagged for the ${list(flagged)}.` : `Nothing on the labels read is flagged for ${guest.name}.`, held.length > 0 && `The ${list(held)} ${held.length > 1 ? "are" : "is"} on hold.`].filter(Boolean).join(" ");
  }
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
