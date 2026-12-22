import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { play } from "../lib/sound";
import { explain, list } from "../lib/talk";
import type { Dish, Guest, Ingredient } from "../lib/types";
import { Label } from "./Label";

const SAMPLE_LABEL = "enriched wheat flour, sesame seeds, whey (milk), salt";

/** Type or paste a label. Once it's read, the same words come back marked, with who they matter to. */
export function ReadLabel({ hostKey, dish, ingredient, guests, sample, onDone }: {
  hostKey: string; dish: Dish; ingredient: Ingredient; guests: Guest[]; sample: boolean; onDone: () => void;
}) {
  const read = useMutation(api.dishes.readLabel);
  const canSample = sample && dish.art === "beans";
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await read({ hostKey, ingredientId: ingredient.id, swaps: ingredient.swaps, text });
      play("answered");
    } catch (err) {
      setError(explain(err));
    }
    setBusy(false);
  }

  if (ingredient.text !== null) {
    if (dish.onHold) {
      return (
        <div className="reading">
          <Label text={ingredient.text} hits={[]} />
          <div className="reading-side">
            <p>Got it. {dish.name} stays on hold until you read the label for the {list(dish.ingredients.filter((i) => dish.waitingOn.includes(i.id)).map((i) => i.name))}. Then we'll check them all together.</p>
            <button type="button" className="button" onClick={onDone}>Back to the table</button>
          </div>
        </div>
      );
    }
    const hits = dish.answers.flatMap((a) => a.hits).filter((h) => h.ingredientId === ingredient.id);
    const flagged = dish.answers
      .map((a) => ({ guest: guests.find((g) => g.id === a.guestId), hits: a.hits.filter((h) => h.ingredientId === ingredient.id) }))
      .filter((f) => f.guest && f.hits.length > 0);
    return (
      <div className="reading">
        <Label text={ingredient.text} hits={hits} />
        <div className="reading-side">
          {ingredient.previousText && (
            <p className="before"><b>Before the swap</b>{ingredient.previousText}</p>
          )}
          {flagged.length > 0 ? (
            <ul className="flagged">
              {flagged.map(({ guest, hits: found }) => (
                <li key={guest!.id}>
                  <strong>{guest!.name}</strong>
                  {found.map((h) => (
                    <span key={h.start + h.avoid}>{h.avoid}: found in <q>{h.quote}</q></span>
                  ))}
                </li>
              ))}
            </ul>
          ) : (
            <p>Nothing on this label names what your guests avoid. That covers only the words you gave us.</p>
          )}
          {guests.length > 0 && <p>{list(guests.map((g) => g.name))} can see the new answer now.</p>}
          <button type="button" className="button" onClick={onDone}>Back to the table</button>
        </div>
      </div>
    );
  }

  return (
    <form className="reading" onSubmit={submit}>
      <div className="bag">
        <div className="bag-label">
          <label htmlFor="label-text"><b>Ingredients:</b></label>
          <textarea id="label-text" value={text} onChange={(e) => setText(e.target.value)} rows={6} maxLength={3000} required
            placeholder="Copy the list from the pack, word for word" />
        </div>
      </div>
      <div className="reading-side">
        {ingredient.previousText && <p className="before"><b>Before the swap</b>{ingredient.previousText}</p>}
        <p>Copy everything, including any “Contains” line. We only check the words you give us.</p>
        {canSample && (
          <button type="button" className="text-button" onClick={() => setText(SAMPLE_LABEL)}>Fill in the made-up sample label</button>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="button" disabled={busy || !text.trim()}>{busy ? "Reading…" : "Read this label"}</button>
      </div>
    </form>
  );
}
