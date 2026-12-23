# Placecard

You swapped the breadcrumbs. Maya's answer just expired.

Placecard is a live table for dinners with food allergies. Guests say what they can't eat. The cook adds dishes and reads labels. Each answer quotes the exact words that caused it.

When an ingredient changes, every answer for that dish expires on every guest's phone. The dish stays on hold until someone reads the new label.

## How it works

- Every dish has a `version`, and every answer stores the version it was written for. A swap raises the dish's version, so the old answers stop counting in the same transaction.
- `convex/lib/reading.ts` decides, with no AI. It looks for the words of the nine major US allergens, plus anything else a guest types, and returns the quote and its position on the label.
- The cook can say it instead of typing. `convex/voice.ts` sends the clip to AssemblyAI with the table's ingredients as expected words, then the text goes through the same rules. Placecard doesn't store the recording.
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

Voice needs an AssemblyAI key: `npx convex env set ASSEMBLYAI_API_KEY`. Without it, typing still works.

Sounds are by [Kenney](https://kenney.nl), CC0. The table pictures were made with an image model.
