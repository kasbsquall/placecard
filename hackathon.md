# Hackathon log

- **Project:** Placecard
- **Event:** Build Break
- **What it does:** Maya checked, and the green beans were fine. Then you swapped the breadcrumbs. Placecard is a live table for dinners with food allergies: every answer quotes the label it came from, and it's only good for that pack. Change one ingredient and those answers expire on every guest's phone at once, even a phone with the card closed. Then the app finds the new label, and if it names something, looks for a product that names nothing for anyone at the table.
- **Live app:** https://basic-pigeon-234.convex.site
- **Video (92 s):** https://youtu.be/OhxwpdVtBJo
- **Repo:** https://github.com/kasbsquall/placecard
- **Frontend:** Convex static hosting
- **Convex deployment:** https://basic-pigeon-234.convex.cloud
- **Components:** @convex-dev/rate-limiter, @convex-dev/static-hosting, @convex-dev/workpool
- **Partner stack:** convex, firecrawl, assemblyai, sentry
- **Convex features:** schema, indexes, realtime queries, mutations, actions, Node actions, internal functions, scheduled functions, crons, components, static hosting, environment variables
- **Auth:** none. Every table and card opens with its own random link
- **AI models:** assemblyai-stt-3-7-realtime-agent (AssemblyAI streaming). No model decides who can eat what
- **Started:** 2026-12-22T23:22:18Z
- **Last updated:** 2026-12-31T23:20:00Z

## What is new here

Allergy apps answer "what's in this product?". Nobody tells your guests when tonight's dish changed. In 44% of pairs of real US breadcrumb labels, the second pack names a major allergen the first didn't. So here an answer has a version, like code:

- **A swap ends the old answer in one transaction.** No screen has to remember to clear it, and a late result can't bring it back.
- **Nobody has to remember to say it.** Scan each pack as you open it. If its label isn't the one on the table, that is the swap.
- **Silence is never a yes.** A dish on hold stays on hold until someone reads the new pack. The best answer is "No sesame or milk in the words we read", never "safe".
- **The whole table shops together.** "Find breadcrumbs for this table" reads real product pages and checks each one for all the guests at once.

## Review it in two minutes

1. Open the [live app](https://basic-pigeon-234.convex.site) and press **Try the sample dinner**. No account.
2. Press **Try "I swapped the breadcrumbs for Progresso Italian Style"**, or **Listen while I cook** and say it. Until now those beans named nothing for anyone. Five answers expire and the real label arrives.
3. Press **Check the label we found**, then **It matches my pack**. Maya's card quotes the sesame and the milk. Ask **Can Maya have the green beans?** in the same box.
4. Press **Find breadcrumbs for this table** and pick one that names nothing for anyone. Or press **Scan a pack you open**: there's a real one to try if your kitchen is far.
5. Seat yourself with the QR code, press **Warn me when this card is closed**, close the card, and swap something. Your phone rings.

Short on time? Read `convex/lib/answers.ts`, `convex/finds.ts` and `convex/lib/reading.ts`.

## Proof, not promises

| Claim | Measured |
| --- | --- |
| A swap can change the answer | The second pack names a new major allergen in 3,013 of 6,806 ordered pairs of breadcrumbs, 83 real US labels (`tests/labels.test.ts`) |
| The guest's card knows at once | 25 swaps on the live site, from Lima: the guest's own connection said "expired" after 213 ms at the median, 230 ms at worst (`eval/speed.mjs`) |
| A closed phone knows too | Real Chrome with the card closed showed the warning 4 to 5 seconds after the swap. Three of those are ours: an open card gets the chance to say it first (`convex/phones.ts`) |
| It finds what the table can use | 8 ingredients of the sample dinner, 5 guests, 2 to 7 seconds each: 32 labels read, 10 name nothing for anyone, on 4 of the 8. We read those 10 ourselves. For the other four it says each one names something (`eval/find.mjs`, `eval/find.json`) |
| The rules read labels | 746 of the 766 allergens listed for 696 real products, from the ingredient list alone. Plain names find 620 (`tests/labels.test.ts`) |
| The rules were attacked | 775 cases written by a reviewer that hadn't seen them, then 245 more this week against the new code. One typo still gets through ("penuts") and 15 of 137 lookalikes are flagged to be careful. 333 tests in all (`npm test`) |
| Anyone can use it | axe finds no violation on 20 screens at 320, 390, 768 and 1440 px |

## One swap, four partners

1. **Convex decides, and everyone sees it.** Each answer stores the dish version it was written for, and a swap raises that version. The label search, the phone warnings and the expiry are all written in that same transaction, so they happen together or not at all. The cook's table and each guest's card are separate live queries, so nobody receives another guest's list. Workpool retries warnings, the rate limiter guards every paid call, crons clear old dinners (`convex/schema.ts`, `convex/lib/answers.ts`, `convex/phones.ts`, `convex/push.ts`, `convex/lib/warnings.ts`, `convex/limits.ts`, `convex/crons.ts`)
2. **Firecrawl goes to the shop.** Name the new product and it brings that product's label. Ask for a replacement and two searches read up to 16 pages side by side, each label landing on the table as it's read. Plain code copies the list word for word and refuses one that is cut short, has lost its spaces or belongs to another variant. It opens recipe links too (`convex/firecrawl.ts`, `convex/finds.ts`, `convex/lib/webLabel.ts`, `convex/lib/recipe.ts`)
3. **AssemblyAI listens while your hands are full.** The browser streams to AssemblyAI with a token that opens speech to text only, must be used within a minute and ends after three. Say a swap, "undo that", or ask "Can Maya eat the green beans?" and hear the answer, read from the live table. "Pass me the big spoon" changes nothing. The guests, this table's ingredients and labels cooks have confirmed go along as expected words, so what Firecrawl finds helps the next cook be heard (`convex/assemblyai.ts`, `src/lib/listen.ts`, `src/lib/ask.ts`)
4. **Sentry hears what the cook doesn't have to.** When a label search, a recipe, a barcode, the voice or a phone warning fails, the cook gets one plain sentence and Sentry gets the cause. Crashes on the page go there too. Every report is rebuilt from a few fields, so table links, guest lists and visitor addresses stay out (`convex/lib/report.ts`, `src/lib/trouble.ts`)

## Log

### 2026-12-22 - a9debd5 to 67c1ccc: the rule first
A dish has a version, an answer belongs to one, a swap raises it. Then the table, the paper label and the guest cards (`convex/schema.ts`, `convex/dishes.ts`, `convex/lib/reading.ts`).

### 2026-12-23 - 9117bc7 to 264775b: voice, recipes and barcodes
Published on Convex static hosting. Each phone reports the version it shows, so the cook knows who still needs telling (`convex/barcodes.ts`, `src/lib/seen.ts`).

### 2026-12-23 - c51be0f: is a swap really a problem?
Measured on 696 real labels: 44% for breadcrumbs. The first run also exposed a gap ("cashewnuts" as one word), now fixed (`tests/labels.test.ts`).

### 2026-12-23 - 82f30a5 to 09393d7: the swap fetches its own label
Ran it on 12 branded products and read every result. Lists that lost their spaces or hide behind "Read more" are now refused (`eval/search-first.json`, `convex/lib/webLabel.ts`).

### 2026-12-23 - ac9c1f0: a loud kitchen
Against synthetic noise as loud as the speaker, 8 of 8 brand names came out right once confirmed products went along as expected words. Without them, 5 of 8.

### 2026-12-27 - 075a3af to de06220: seven AI reviewers try to break it
The worst find: "severe peanut allergy" typed by a guest matched nothing. Three rounds of new cases later, all 775 run with `npm test` (`eval/cases.json`).

### 2026-12-27 - fbe9367: a second list of 12 products
9 labels, one of them wrong: Ken's Creamy Caesar for Ken's Caesar. A variant the cook didn't name is now refused (`eval/search-second.json`).

### 2026-12-31 - 3f5f1ea: find one for the whole table
Knowing the breadcrumbs name sesame leaves you with a problem at 6 p.m. Now the app looks for others and reads each label for every guest. Voice went from one recorded sentence to listening while you cook, with questions answered aloud. Closed phones get a sealed push that never names a food on the lock screen. Convex features: Workpool component, Node actions, scheduled functions, realtime queries (`convex/finds.ts`, `convex/push.ts`, `src/components/FindOne.tsx`).

### 2026-12-31 - 781e043: we read all of its suggestions
One chocolate looked clear, but its page warned further up: "Made on equipment that also processes milk, wheat, & tree nuts". Now warnings are read from the whole page, even a neighbor's, because flagging too much is the safe mistake. Pages that say "Free from sesame seeds and their derivatives" stopped flagging sesame. Articles, bulk cases and most shops abroad are left out (`convex/lib/webLabel.ts`, `convex/lib/reading.ts`, `eval/find.json`).

### 2026-12-31 - five more reviewers, 245 new cases
The worst find this time: "We cannot guarantee our products are free from peanuts" was read as free from peanuts. "Can Maya have the salad?" answered for one of two salads. The cook's screen said Maya had seen news that only the preview beside the table had shown. All fixed, and each one is now a test. The stricter reading took our own count of products to suggest from 12 to 10. A spoken question now gets "no match" only when every word of it was understood. Also new: scan a pack as you open it (`convex/lib/reading.ts`, `src/lib/ask.ts`, `tests/ask.test.ts`, `src/components/ScanPack.tsx`).

### 2026-12-31 - Sentry goes live
We broke two things on the live site on purpose. The page's report showed the SDK asking Sentry to work out the visitor's address, now switched off. A recipe link to a site that doesn't exist reported "cannot read property 'rawHtml'", because Firecrawl answers 200 when it can't open a page. The report now carries Firecrawl's own code (`src/lib/trouble.ts`, `convex/firecrawl.ts`).
