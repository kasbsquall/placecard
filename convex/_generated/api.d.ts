/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as assemblyai from "../assemblyai.js";
import type * as barcodes from "../barcodes.js";
import type * as crons from "../crons.js";
import type * as dinners from "../dinners.js";
import type * as dishes from "../dishes.js";
import type * as finds from "../finds.js";
import type * as firecrawl from "../firecrawl.js";
import type * as guests from "../guests.js";
import type * as lib_answers from "../lib/answers.js";
import type * as lib_barcode from "../lib/barcode.js";
import type * as lib_foods from "../lib/foods.js";
import type * as lib_reading from "../lib/reading.js";
import type * as lib_recipe from "../lib/recipe.js";
import type * as lib_report from "../lib/report.js";
import type * as lib_sample from "../lib/sample.js";
import type * as lib_swapSentence from "../lib/swapSentence.js";
import type * as lib_table from "../lib/table.js";
import type * as lib_warnings from "../lib/warnings.js";
import type * as lib_webLabel from "../lib/webLabel.js";
import type * as limits from "../limits.js";
import type * as phones from "../phones.js";
import type * as push from "../push.js";
import type * as trouble from "../trouble.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  assemblyai: typeof assemblyai;
  barcodes: typeof barcodes;
  crons: typeof crons;
  dinners: typeof dinners;
  dishes: typeof dishes;
  finds: typeof finds;
  firecrawl: typeof firecrawl;
  guests: typeof guests;
  "lib/answers": typeof lib_answers;
  "lib/barcode": typeof lib_barcode;
  "lib/foods": typeof lib_foods;
  "lib/reading": typeof lib_reading;
  "lib/recipe": typeof lib_recipe;
  "lib/report": typeof lib_report;
  "lib/sample": typeof lib_sample;
  "lib/swapSentence": typeof lib_swapSentence;
  "lib/table": typeof lib_table;
  "lib/warnings": typeof lib_warnings;
  "lib/webLabel": typeof lib_webLabel;
  limits: typeof limits;
  phones: typeof phones;
  push: typeof push;
  trouble: typeof trouble;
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
  warnings: import("@convex-dev/workpool/_generated/component.js").ComponentApi<"warnings">;
  staticHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"staticHosting">;
};
