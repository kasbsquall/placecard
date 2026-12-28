# Hackathon log

- **Project:** Placecard
- **Event:** Build Break
- **What it does:** A live dinner table for guests with food allergies: an answer is only good for the pack it was read from, so when the cook swaps an ingredient, every answer about that dish expires on every open card until someone reads the new label.
- **Live app:** https://basic-pigeon-234.convex.site
- **Repo:** https://github.com/kasbsquall/placecard
- **Frontend:** Convex static hosting
- **Convex deployment:** https://basic-pigeon-234.convex.cloud
- **Components:** @convex-dev/rate-limiter, @convex-dev/static-hosting
- **Partner stack:** convex, firecrawl, assemblyai
- **Convex features:** schema, indexes, realtime queries, mutations, actions, internal functions, scheduled functions, crons, components, static hosting
- **Auth:** none
- **AI models:** universal-3-6-pro (AssemblyAI speech to text)
- **Started:** 2026-12-22T23:22:18Z
- **Last updated:** 2026-12-27T02:50:54Z

## Partner evidence

- **Convex:** holds the whole rule. Each answer stores the dish version it was written for, and a swap raises that version in the same transaction, so every open card shows the answer as expired. A search result that comes back late is dropped if the ingredient changed again (`convex/schema.ts`, `convex/lib/answers.ts`, `convex/dishes.ts`, `convex/dinners.ts`, `convex/guests.ts`, `convex/crons.ts`, `convex/convex.config.ts`)
- **Firecrawl:** goes to find the new label. A swap that names its product schedules a web search in the same transaction that expires the answers. The label it finds appears on the table for the cook to compare with the pack. It also reads recipe links (`convex/firecrawl.ts`, `convex/lib/answers.ts`, `convex/lib/webLabel.ts`, `convex/lib/recipe.ts`)
- **AssemblyAI:** writes down "I swapped the breadcrumbs for Progresso Italian Style" when the cook's hands are full. This table's ingredients go along as expected words, and so do products whose labels Firecrawl found and a cook confirmed (`convex/assemblyai.ts`, `src/lib/recorder.ts`)

## Log

### 2026-12-22 - a9debd5
Built the rule first. A dish has a version, an answer belongs to one version, and a swap raises it. No screen has to remember to clear anything. Fixed code reads the labels and answers with the exact words it found, or "Not found in what we read". It never says a dish is safe. Convex features: schema, indexes, queries, mutations, rate limiter, cron (`convex/schema.ts`, `convex/dishes.ts`, `convex/lib/reading.ts`).

### 2026-12-22 - 67c1ccc
Added the table, the paper label and the guest cards. The cook's table and each guest's card are separate live queries, so a guest never receives anyone else's list. Then tried to get a wrong "not found" out of it: added more names for each food, refused labels that arrive after a second swap, and added undo (`src/pages/TablePage.tsx`, `convex/guests.ts`, `tests/table.test.ts`).

### 2026-12-23 - 9117bc7
Added voice. The browser records one sentence, a Convex action sends it to AssemblyAI, and the text goes through the same rules as typing. Five synthetic test sentences and one silent clip all did what they should. Convex features: action, internal functions (`convex/assemblyai.ts`).

### 2026-12-23 - 264775b
Published on Convex static hosting. Added recipe links through Firecrawl and labels by barcode from Open Food Facts, both from Convex actions with a limit per table and one for the whole app. A barcode label is kept for a week, and the cook compares it with the pack before it counts. Each guest's phone now reports the version it is showing, so the cook sees who has the latest answer and who still needs telling (`convex/firecrawl.ts`, `convex/barcodes.ts`, `convex/limits.ts`, `src/lib/seen.ts`).

### 2026-12-23 - c51be0f
Measured it on 696 real US labels. Between two different packs of breadcrumbs, the second names a major allergen the first didn't in 3,013 of 6,806 pairs (44%), which is the reason answers expire. Our rules find 746 of the 766 allergens listed for those products from the ingredient list alone. Searching for the plain names finds 620. The ingredient list never names the 20 we miss, so the app asks for the "Contains" line too. We also read the 68 flags the lists don't have: most are foods the lists missed, like pine nuts, and the rest are the rules being careful. The first run exposed a real gap ("cashewnuts" as one word), now fixed. `npm test` repeats the numbers. A review also found that a label could land on the product that replaced it when two people edit at once, so the label sheet now starts over after every swap (`tests/labels.test.ts`, `convex/lib/foods.ts`, `src/pages/TablePage.tsx`).

### 2026-12-23 - 82f30a5
Now the swap fetches its own label. Saying "I swapped the breadcrumbs for Progresso Italian Style" expires the answers and schedules a Firecrawl search in one transaction. On the live site the answers expired in about half a second and the real label was on the table in about 8. It names sesame, whey and butter, which our sample guest can't eat. Our own rules copy the list from the page, refuse one that was cut short, and keep it for a month. The dish stays on hold until the cook confirms it matches the pack. Also fixed two gaps a review found: "Contains: tree nuts" now reaches a guest who wrote "cashews", and a table planned weeks ahead no longer clears before the dinner. Convex features: scheduled functions, internal actions, crons (`convex/firecrawl.ts`, `convex/lib/answers.ts`, `convex/lib/webLabel.ts`, `convex/lib/reading.ts`, `convex/dinners.ts`).

### 2026-12-23 - 09393d7
Ran the label search on 12 branded products, using the same rules as the app. It brought a label for 10, and reading them showed what to fix. One maker's page had lost its spaces ("DISTILLEDWHITEVINEGAR"), so a food could hide inside a run of letters: those lists are now refused. Lists that run over several lines are put back together, lists folded behind "Read more" are refused, and a gluten free page no longer answers for the regular product. "Not gluten free" and "egg free range" now count as wheat and egg. If a search never comes back, the table stops waiting after 75 seconds and asks for the pack. Only a label a cook has confirmed is kept for other tables. Convex features: scheduled functions, internal mutations (`eval/search.ts`, `eval/search-first.json`, `convex/lib/webLabel.ts`, `convex/firecrawl.ts`, `convex/dishes.ts`, `convex/lib/foods.ts`).

### 2026-12-23 - ac9c1f0
Tested voice against synthetic kitchen noise, up to as loud as the speaker. In 16 clips the swapped ingredient was always understood, but the new brand came out right in only 5 of the 8 that named one ("pico manzano" for Kikkoman panko). Now the products whose labels cooks have confirmed go to AssemblyAI as expected words, and the same clips give 8 of 8. So a label Firecrawl finds for one table helps the next cook be heard. Both products in the test were already confirmed ones, and the voices were synthetic (`convex/assemblyai.ts`).

### 2026-12-27 - 075a3af
Had seven independent AI reviewers go through the app: engineering, design, accessibility, food safety, a host, a skeptic and the rubric. The worst find: a guest who typed "gluten free" or "severe peanut allergy" got no match at all. Those phrases now come down to the food, longer ones like "raw eggs" check the whole family, and each food goes by more names. The food safety review wrote 390 cases to break the rules, and they now run with `npm test`. Warnings on product pages are kept whole when they run over several lines. With several swaps waiting in one dish, the note, the label it opens and Undo are always about the newest one. A phone that loses its signal says so at once, where it used to trust its last answer. Added a QR code so anyone can take a seat at the sample dinner. The breadcrumb figure didn't move: 44%. Convex features: realtime queries, mutations, connection state (`convex/lib/table.ts`, `convex/lib/reading.ts`, `convex/lib/foods.ts`, `convex/lib/webLabel.ts`, `convex/dishes.ts`, `src/lib/offline.ts`, `src/components/Invite.tsx`, `eval/cases.json`, `tests/cases.test.ts`).

### 2026-12-27 - de06220
Sent the fixes back to the same AI reviewers. The food safety one wrote two more sets of cases it hadn't shown us. The second set found that only 86 of 128 loose food names were known, and that "my son can't have almonds" matched nothing. After fixing both, the third set flagged all 107 lines worded like US labels and 36 of 40 guest phrases. It also caught a mistake in our own fix: "no wheat for me" had been stored as "me". Now a phrase is split and every piece is kept, so a food can't be dropped. All 775 cases run with `npm test`. On a phone, a label Firecrawl found can only be confirmed at the end of its list, where the "Contains" line is. Convex features: mutations, schema (`convex/lib/table.ts`, `convex/lib/reading.ts`, `convex/lib/foods.ts`, `eval/cases.json`, `tests/cases.test.ts`, `src/components/ReadLabel.tsx`).

### 2026-12-27 - fbe9367
Gave the live app its own Firecrawl key and ran the second list of 12 branded products, written after we fixed what the first one showed. It brought a label for 9. Reading them found one wrong product: asked for Ken's Caesar, it returned Ken's Creamy Caesar. A creamy version is now refused unless the cook said creamy. The saved run is from before that fix. The 3 products without a label ask the cook to copy the pack. On the live site, three swaps to named breadcrumbs each put a label on the table, the slowest in 4.1 seconds. Convex features: environment variables, scheduled functions, internal actions (`eval/search.ts`, `eval/search-second.json`, `convex/lib/webLabel.ts`, `convex/firecrawl.ts`).
