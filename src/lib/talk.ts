import { ConvexError } from "convex/values";
import type { Status } from "./types";

/** Our own messages are written for people. Anything else gets a plain way forward. */
export function explain(error: unknown): string {
  if (error instanceof ConvexError) {
    if (typeof error.data === "string") return error.data;
    if ((error.data as { kind?: string })?.kind === "RateLimited") return "That's a lot of changes at once. Wait a minute and try again.";
  }
  return "That didn't reach the table. Check your connection and try again.";
}

export const CLEAR = "Not found in what we read";
export const statusText: Record<Status, string> = { found: "Named on the label", not_found: CLEAR, unread: "Not read yet" };
export const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
export const list = (words: string[]) => new Intl.ListFormat("en", { type: "conjunction" }).format(words);
export const timeOf = (at: number) => new Intl.DateTimeFormat("en", { hour: "numeric", minute: "2-digit" }).format(at);
