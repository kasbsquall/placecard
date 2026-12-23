import { ConvexError, v, type Infer } from "convex/values";
import { api, internal } from "./_generated/api";
import { action, internalQuery } from "./_generated/server";
import { heard } from "./dishes";
import { LIMITS } from "./lib/table";

const TRANSCRIBE = "https://sync.assemblyai.com/v1/transcribe";
/** What phones and laptops record. AssemblyAI takes them as they are. */
const FORMATS = ["audio/webm", "audio/mp4", "audio/ogg", "audio/wav"];
const MAX_BYTES = 400_000;
const TIMEOUT = 12_000;

const typeInstead = (why: string) => new ConvexError(`${why} Type it instead.`);

/**
 * Hears the cook say what changed. AssemblyAI writes the words down, primed with the ingredients
 * on this table. Then the same plain rules as typing decide what they mean. The recording isn't kept.
 */
export const hear = action({
  args: { hostKey: v.string(), audio: v.bytes(), type: v.string() },
  returns: v.object({ words: v.string(), heard }),
  handler: async (ctx, { hostKey, audio, type }): Promise<{ words: string; heard: Infer<typeof heard> }> => {
    const format = type.split(";")[0];
    if (!FORMATS.includes(format)) throw typeInstead("We can't use this browser's recordings.");
    if (audio.byteLength > MAX_BYTES) throw new ConvexError("That was a long one. Say just what you swapped.");
    const key = process.env.ASSEMBLYAI_API_KEY;
    if (!key) throw typeInstead("Voice isn't available right now.");

    const dinnerId = await ctx.runMutation(internal.limits.spend, { hostKey, on: "voice" });
    const keyterms = await ctx.runQuery(internal.assemblyai.expectedWords, { dinnerId });
    const form = new FormData();
    const config = { language_codes: ["en"], prompt: "A home cook says which ingredient they swapped.", keyterms_prompt: keyterms };
    form.append("config", new Blob([JSON.stringify(config)], { type: "application/json" }));
    form.append("audio", new Blob([audio], { type: format }), "swap");

    let words = "";
    try {
      const response = await fetch(TRANSCRIBE, {
        method: "POST",
        headers: { Authorization: key, "X-AAI-Model": "universal-3-6-pro" },
        body: form,
        signal: AbortSignal.timeout(TIMEOUT),
      });
      if (!response.ok) throw new Error(`AssemblyAI answered ${response.status}`);
      words = ((await response.json()) as { text?: string }).text?.trim().slice(0, 300) ?? "";
    } catch (error) {
      console.error("voice", error instanceof Error ? error.message : "failed");
      throw typeInstead("We couldn't hear that.");
    }
    if (!words) throw new ConvexError("We didn't hear any words. Try again, closer to the microphone.");
    return { words, heard: await ctx.runMutation(api.dishes.say, { hostKey, sentence: words }) };
  },
});

/** The ingredients on this table, and products whose labels cooks have confirmed, so "Kikkoman panko" isn't heard as something else in a loud kitchen. */
export const expectedWords = internalQuery({
  args: { dinnerId: v.id("dinners") },
  returns: v.array(v.string()),
  handler: async (ctx, { dinnerId }) => {
    const ingredients = await ctx.db
      .query("ingredients")
      .withIndex("by_dinnerId", (q) => q.eq("dinnerId", dinnerId))
      .take(LIMITS.dishes * LIMITS.ingredients);
    const products = await ctx.db.query("webLabels").withIndex("by_fetchedAt").order("desc").take(30);
    return [...new Set([...ingredients.map((i) => i.name).slice(0, 70), ...products.map((p) => p.search.replace(/\b[a-z]/g, (c) => c.toUpperCase()))])];
  },
});
