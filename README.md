# Placecard

You swapped the breadcrumbs. Maya's answer just expired.

**Try it: https://basic-pigeon-234.convex.site** (no account, the sample dinner is one click)

Placecard is a live table for dinners with food allergies. Guests say what they can't eat. The cook adds dishes and reads labels. Each answer quotes the exact words that caused it.

When an ingredient changes, every answer for that dish expires on every guest's phone. The dish stays on hold until someone reads the new label.

## Why a swap matters

We compared real US labels from Open Food Facts. Between two different packs of breadcrumbs, the second one names a major allergen the first didn't in 3,013 of 6,806 ordered pairs (44%, 83 labels). For Worcestershire sauce it's 1,794 of 3,782 (47%, 62 labels).

On 696 labels of nine kinds of product, our rules find 746 of the 766 allergens listed for them in the ingredient list alone. We read the other 20: their ingredient list never names the food. That's why the app asks for the pack's "Contains" line too, and why a barcode lookup brings the listed allergens along. With those added, all 766 are found. The first run also caught a real gap, a pesto that spells "cashewnuts" and "pinenuts" as one word, and we fixed it.

These are pairs of labels, not shopping trips. Open Food Facts works out part of its allergen lists from the same text, so this isn't an independent lab test. The numbers are checked by `npm test` (`tests/labels.test.ts`).

## How it works

- Every dish has a `version`, and every answer stores the version it was written for. A swap raises the dish's version, so the old answers stop counting in the same transaction.
- `convex/lib/reading.ts` decides, with no AI. It looks for the words of the nine major US allergens, plus anything else a guest types, and returns the quote and its position on the label.
- The cook can say it instead of typing. `convex/assemblyai.ts` sends the clip to AssemblyAI with the table's ingredients as expected words, then the text goes through the same rules. Placecard doesn't store the recording.
- The cook can paste a recipe link. `convex/firecrawl.ts` opens the page with Firecrawl and copies its ingredient list for the cook to check. Every ingredient still needs its own label.
- A label can come from its barcode, by camera or by typing the digits. `convex/barcodes.ts` looks it up in Open Food Facts and keeps it a week. The cook compares it with the pack before it counts.
- Each guest's phone reports which version it is showing, so the cook knows who has seen the latest answer and who still needs telling.
- The cook's table and each guest's card are separate Convex queries. A guest's card holds only that guest's answers.
- There are no accounts. Each link carries a random key after the `#`, which browsers don't send to the web server.
- Finished dinners are deleted by an hourly cron.

## What it doesn't do

It checks the words you give it. It knows nothing about shared pans or "may contain" risks. "Not found in what we read" is the best answer it gives, and it never calls a dish safe.

The dinner, guests and labels in the sample are made up.

## Run it

```sh
npm install
npx convex dev
npm run dev
```

`npx convex dev` writes the local addresses to `.env.local`. Run the tests with `npm test`.

Voice needs an AssemblyAI key: `npx convex env set ASSEMBLYAI_API_KEY`. Without it, typing still works. Recipe links work without a key, within Firecrawl's daily limit. Set `FIRECRAWL_API_KEY` for more.

`npm run deploy` puts the backend and the site on Convex.

Barcode labels come from [Open Food Facts](https://world.openfoodfacts.org), under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Sounds are by [Kenney](https://kenney.nl), CC0. The table pictures were made with an image model.
