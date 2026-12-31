import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

/** The exact words on a label (or in an ingredient's name) that made us flag it. */
export const hit = v.object({
  avoid: v.string(),
  quote: v.string(),
  start: v.number(),
  end: v.number(),
  source: v.union(v.literal("label"), v.literal("name")),
  ingredientId: v.id("ingredients"),
  ingredient: v.string(),
});

/** There is no "safe". The best an answer can be is "not_found": not found in what we read. */
export const status = v.union(v.literal("found"), v.literal("not_found"), v.literal("unread"));

/** A swap that names its new product sends Firecrawl to look for that product's label. */
export const lookup = v.union(
  v.object({ state: v.literal("looking") }),
  v.object({ state: v.literal("none") }),
  v.object({ state: v.literal("found"), search: v.string(), title: v.string(), url: v.string(), text: v.string() }),
);

export default defineSchema({
  dinners: defineTable({
    title: v.string(),
    when: v.string(),
    // Links are the only keys: whoever holds the host link runs the table.
    hostKey: v.string(),
    inviteKey: v.string(),
    sample: v.boolean(),
    expiresAt: v.number(),
  })
    .index("by_hostKey", ["hostKey"])
    .index("by_inviteKey", ["inviteKey"])
    .index("by_expiresAt", ["expiresAt"]),

  guests: defineTable({
    dinnerId: v.id("dinners"),
    guestKey: v.string(),
    name: v.string(),
    avoids: v.array(v.string()),
  })
    .index("by_dinnerId", ["dinnerId"])
    .index("by_guestKey", ["guestKey"]),

  dishes: defineTable({
    dinnerId: v.id("dinners"),
    name: v.string(),
    art: v.string(),
    // Goes up on every ingredient change. An answer counts only while its version matches.
    version: v.number(),
    // Swapped ingredients whose new label nobody has read yet, newest last. Not empty means on hold.
    waitingOn: v.array(v.id("ingredients")),
    lastSwap: v.optional(v.object({ from: v.string(), to: v.string(), at: v.number() })),
  }).index("by_dinnerId", ["dinnerId"]),

  ingredients: defineTable({
    dinnerId: v.id("dinners"),
    dishId: v.id("dishes"),
    name: v.string(),
    // What was read, word for word. Missing means unread.
    text: v.optional(v.string()),
    // Goes up on every swap, so a label typed for one product can't land on the next.
    swaps: v.optional(v.number()),
    swappedAt: v.optional(v.number()),
    // The last product that was read, to compare with the new one or to go back to.
    previousName: v.optional(v.string()),
    previousText: v.optional(v.string()),
    // What it was before any swap: "breadcrumbs", even once a brand has taken its place.
    kind: v.optional(v.string()),
    // Only a suggestion: it counts for nothing until the cook checks it against the pack.
    lookup: v.optional(lookup),
  })
    .index("by_dishId", ["dishId"])
    .index("by_dinnerId", ["dinnerId"]),

  // Labels found by barcode in Open Food Facts, kept a week so the same pack isn't fetched twice.
  products: defineTable({
    code: v.string(),
    name: v.string(),
    text: v.string(),
    updatedAt: v.number(),
    fetchedAt: v.number(),
  })
    .index("by_code", ["code"])
    .index("by_fetchedAt", ["fetchedAt"]),

  // Labels Firecrawl found that a cook then confirmed, kept a month. The next cook who names it gets it at once.
  webLabels: defineTable({
    search: v.string(),
    title: v.string(),
    url: v.string(),
    text: v.string(),
    fetchedAt: v.number(),
  })
    .index("by_search", ["search"])
    .index("by_fetchedAt", ["fetchedAt"]),

  // A search for something else to use: every label Firecrawl brought back, as it stood on the page.
  // It holds the foods to avoid and no names, and any table asking for the same thing shares it for a month.
  finds: defineTable({
    search: v.string(),
    done: v.boolean(),
    pages: v.number(),
    options: v.array(v.object({ title: v.string(), url: v.string(), text: v.string() })),
    fetchedAt: v.number(),
  })
    .index("by_search", ["search"])
    .index("by_fetchedAt", ["fetchedAt"]),

  // Phones a guest asked us to ring when an answer expires while their card is closed.
  phones: defineTable({
    dinnerId: v.id("dinners"),
    guestId: v.id("guests"),
    endpoint: v.string(),
    p256dh: v.string(),
    auth: v.string(),
  })
    .index("by_dinnerId", ["dinnerId"])
    .index("by_guestId", ["guestId"]),

  answers: defineTable({
    dinnerId: v.id("dinners"),
    dishId: v.id("dishes"),
    guestId: v.id("guests"),
    version: v.number(),
    status,
    hits: v.array(hit),
    unread: v.array(v.string()),
    // The dish version this guest's own phone last showed, so the cook knows who got the news.
    seen: v.optional(v.number()),
  })
    .index("by_dinnerId", ["dinnerId"])
    .index("by_dishId_and_guestId", ["dishId", "guestId"])
    .index("by_guestId", ["guestId"]),
});
