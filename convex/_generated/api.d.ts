/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as crons from "../crons.js";
import type * as dinners from "../dinners.js";
import type * as dishes from "../dishes.js";
import type * as guests from "../guests.js";
import type * as lib_reading from "../lib/reading.js";
import type * as lib_sample from "../lib/sample.js";
import type * as lib_swapSentence from "../lib/swapSentence.js";
import type * as lib_table from "../lib/table.js";
import type * as limits from "../limits.js";
import type * as voice from "../voice.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  crons: typeof crons;
  dinners: typeof dinners;
  dishes: typeof dishes;
  guests: typeof guests;
  "lib/reading": typeof lib_reading;
  "lib/sample": typeof lib_sample;
  "lib/swapSentence": typeof lib_swapSentence;
  "lib/table": typeof lib_table;
  limits: typeof limits;
  voice: typeof voice;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
};
