import { ConvexError } from "convex/values";

/** Our own messages are written for people. Anything else gets a plain way forward. */
export function explain(error: unknown): string {
  if (error instanceof ConvexError) {
    if (typeof error.data === "string") return error.data;
    if ((error.data as { kind?: string })?.kind === "RateLimited") return "That's a lot of changes at once. Wait a minute and try again.";
  }
  return "That didn't reach the table. Check your connection and try again.";
}

export const CLEAR = "No match on the labels read";
/** Names the foods, because "not found" on its own could be taken for a yes. */
export const clearFor = (avoids: string[]) =>
  avoids.length === 0 ? CLEAR : `No ${new Intl.ListFormat("en", { type: "disjunction" }).format(avoids)} in the words we read`;
/** Whether the guest's own phone has shown the latest: the hold first, then the new answer. */
export const sawIt = (seen: boolean, onHold: boolean) =>
  !seen ? "Not seen yet" : onHold ? "Saw the hold" : "Saw the update";
export const siteOf = (url: string) => URL.parse(url)?.hostname.replace(/^www\./, "") ?? "the web";
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const list = (words: string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(words);
export const dayOf = (at: number) => new Intl.DateTimeFormat("en", { month: "long", year: "numeric" }).format(at);
export const timeOf = (at: number) => new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(at);
