# Placecard

You swapped the breadcrumbs. Maya's answer just expired.

**Try it: https://basic-pigeon-234.convex.site** (no account, the sample dinner is one click)

Watch it in 92 seconds: https://youtu.be/OhxwpdVtBJo

Placecard is a live table for dinners with food allergies. Guests say what they can't eat. The cook adds dishes and reads labels. Each answer quotes the exact words that caused it.

When an ingredient changes, every answer for that dish expires on every guest's phone, even with the card closed. The dish stays on hold until someone reads the new label. If the new label names something, Placecard looks for a product that names nothing for anyone at the table.

## Why a swap matters

We compared real US labels from Open Food Facts. Between two different packs of breadcrumbs, the second one names a major allergen the first didn't in 3,013 of 6,806 ordered pairs (44%, 83 labels). For Worcestershire sauce it's 1,746 of 3,782 (46%, 62 labels).

On 696 labels of nine kinds of product, our rules find 746 of the 766 allergens listed for them in the ingredient list alone. Searching for the plain names finds 620. We read the 20 it misses: their ingredient list never names the food, which is why the app asks for the pack's "Contains" line too. We also read the 72 flags the lists don't have. Most are foods the lists missed, like pine nuts. The rest are the rules being careful, like taking Worcestershire sauce for fish.

These are pairs of labels, not shopping trips. Open Food Facts works out part of its allergen lists from the same text, so this isn't an independent lab test. The numbers are checked by `npm test` (`tests/labels.test.ts`).

A separate AI reviewer also wrote 775 cases in three rounds to break the rules, such as "severe peanut allergy" typed by a guest or a warning split over two lines. Each round was new to the rules when it ran. The last one had 107 lines worded like US labels, and all 107 were flagged, along with 36 of 40 guest phrases. The rules were then fixed, and `tests/cases.test.ts` keeps every case. One is still missed, the misspelling "penuts", and 15 of 137 lookalikes are flagged to be careful. Another 245 cases, of questions, suggested products and spoken changes, were tried against the newer code, and the ones that found something are in `tests/ask.test.ts` and `tests/finds.test.ts`.

## How it works

- Every dish has a `version`, and every answer stores the version it was written for. A swap raises the dish's version, so the old answers stop counting in the same transaction.
- `convex/lib/reading.ts` decides, with no AI. It looks for the words of the nine major US allergens, plus anything else a guest types, and returns the quote and its position on the label.
- The cook can say it instead of typing. `src/lib/listen.ts` streams the microphone to AssemblyAI while the cook works, for three minutes at most, with a one-use token from `convex/assemblyai.ts`. The names on the table and its ingredients go along as expected words. The text goes through the same rules as typing. Questions like "Can Maya have the salad?" are answered from the live table by `src/lib/ask.ts` and read out loud. Placecard doesn't store the sound.
- Scanning a pack as it's opened (`openPack` in `convex/dishes.ts`) compares its label with the one on the table. If they differ, that is a swap, and nobody had to remember to say it.
- "Find one for this table" (`convex/finds.ts`) runs two Firecrawl searches, reads up to 16 product pages and checks each label for every guest. A warning anywhere on the page counts. In `eval/find.json`, 10 of 32 labels name nothing for the sample's five guests, on 4 of 8 ingredients.
- A guest can ask to be warned with the card closed. `convex/phones.ts` queues one web push per phone, and only for a phone that hasn't already shown the news. It says a dish changed and never names a food on the lock screen.
- A swap that names its product ("for Progresso Italian Style") schedules a Firecrawl search in the same transaction. `convex/lib/webLabel.ts` copies the ingredient list from the page, with no AI, and refuses one that was cut short, lost its spaces, or belongs to another variant such as gluten free. A first run over 12 branded products brought a label for 10, and a second list, written after we fixed what the first one showed, brought 9 of 12 (`eval/search.ts`, `eval/search-first.json`, `eval/search-second.json`). It shows up on the table as a suggestion. The dish stays on hold until the cook confirms it matches the pack.
- The cook can paste a recipe link. `convex/firecrawl.ts` opens the page with Firecrawl and copies its ingredient list for the cook to check. When a page has no recipe data, Firecrawl extracts the list, and every line has to be on the page word for word. Every ingredient still needs its own label.
- A label can come from its barcode, by camera or by typing the digits. `convex/barcodes.ts` looks it up in Open Food Facts and keeps it a week. The cook compares it with the pack before it counts.
- Each guest's phone reports which version it is showing, so the cook knows who has seen the latest answer and who still needs telling.
- The cook's table and each guest's card are separate Convex queries. A guest's card holds only that guest's answers.
- The cook seats people with a QR code or a link. In the sample dinner you can take a seat yourself and watch your own card expire.
- There are no accounts. Each link carries a random key after the `#`, which browsers don't send to the web server.
- Finished dinners are deleted by an hourly cron.
- When an outside service or the page fails, Sentry gets the cause, without the table link, the guests or their lists (`convex/lib/report.ts`, `src/lib/trouble.ts`).

## What it doesn't do

It checks the words you give it. It knows nothing about shared pans or knives. "No sesame or milk in the words we read" is the best answer it gives, and it never calls a dish safe.

The dinner and guests in the sample are made up, and so are the labels it starts with.

## Run it

```sh
npm install
npx convex dev
npm run dev
```

`npx convex dev` writes the local addresses to `.env.local`. Run the tests with `npm test`.

Voice needs an AssemblyAI key: `npx convex env set ASSEMBLYAI_API_KEY`. Without it, typing still works. Recipe links work without a key, within Firecrawl's daily limit. Set `FIRECRAWL_API_KEY` for more. Warnings for closed phones need a VAPID key pair (`npx web-push generate-vapid-keys`): see `.env.example`. Set `SENTRY_DSN` to receive error reports. Without it, nothing is sent.

`npm run deploy` puts the backend and the site on Convex.

Barcode labels come from [Open Food Facts](https://world.openfoodfacts.org), under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/). Sounds are by [Kenney](https://kenney.nl), CC0. The table pictures were made with an image model.
