import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalQuery } from "./_generated/server";
import { report } from "./lib/report";
import { LIMITS } from "./lib/table";
import { productName } from "./lib/webLabel";

const TOKEN = "https://token.assemblyai.com/v1/token";
const STREAM = "wss://streaming.assemblyai.com/v3/ws";
const MODEL = "assemblyai-stt-3-7-realtime-agent";
/** How long one press keeps listening. */
const SESSION = 180;

/**
 * Lets the cook's browser stream straight to AssemblyAI while they cook. Our key stays here: the
 * browser gets a token that opens speech to text only, has a minute to be used and ends by itself.
 * The words come back live, and the same plain rules as typing decide what they mean.
 */
export const listen = action({
  args: { hostKey: v.string() },
  returns: v.object({ url: v.string(), seconds: v.number() }),
  handler: async (ctx, { hostKey }) => {
    const key = process.env.ASSEMBLYAI_API_KEY;
    if (!key) throw new ConvexError("Voice isn't available right now. Type it instead.");
    const dinnerId = await ctx.runMutation(internal.limits.spend, { hostKey, on: "voice" });
    const keyterms = await ctx.runQuery(internal.assemblyai.expectedWords, { dinnerId });
    let token: string;
    try {
      const response = await fetch(TOKEN, {
        method: "POST",
        headers: { Authorization: key, "Content-Type": "application/json" },
        body: JSON.stringify({
          product: "streaming", expires_in_seconds: 60, max_session_duration_seconds: SESSION,
          access: Object.fromEntries(["speech_to_speech", "sync", "dictation", "tts", "llm_gateway"].map((product) => [product, { enabled: false }])),
        }),
        signal: AbortSignal.timeout(8_000),
      });
      if (!response.ok) throw new Error(`AssemblyAI answered ${response.status}`);
      token = ((await response.json()) as { token: string }).token;
    } catch (error) {
      await report("voice", error);
      throw new ConvexError("We couldn't start listening. Type it instead.");
    }
    const url = new URL(STREAM);
    url.search = new URLSearchParams({
      token, speech_model: MODEL, sample_rate: "16000",
      // The phone sits on the counter, so the model is told to follow the cook and drop the room.
      voice_focus: "far-field",
      prompt: "A home cook says which ingredient they swapped, or asks what a dinner guest can eat.",
      keyterms_prompt: JSON.stringify(keyterms),
    }).toString();
    return { url: url.href, seconds: SESSION };
  },
});

/** This table's guests and ingredients, and products cooks have confirmed, so "Kikkoman panko" isn't heard as something else in a loud kitchen. */
export const expectedWords = internalQuery({
  args: { dinnerId: v.id("dinners") },
  returns: v.array(v.string()),
  handler: async (ctx, { dinnerId }) => {
    const ingredients = await ctx.db
      .query("ingredients")
      .withIndex("by_dinnerId", (q) => q.eq("dinnerId", dinnerId))
      .take(LIMITS.dishes * LIMITS.ingredients);
    const guests = await ctx.db.query("guests").withIndex("by_dinnerId", (q) => q.eq("dinnerId", dinnerId)).take(LIMITS.guests);
    const products = await ctx.db.query("webLabels").withIndex("by_fetchedAt").order("desc").take(25);
    const words = [...guests.map((g) => g.name), ...ingredients.map((i) => i.name).slice(0, 60), ...products.map((p) => productName(p.title, p.url))];
    return [...new Set(words)].filter((w) => w.length <= 50).slice(0, 95);
  },
});
