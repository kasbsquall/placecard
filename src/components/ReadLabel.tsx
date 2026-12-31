import { useMutation } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import { byFood } from "../lib/quotes";
import { play } from "../lib/sound";
import { dayOf, explain, list, siteOf } from "../lib/talk";
import type { Dish, Guest, Ingredient } from "../lib/types";
import { Barcode } from "./Barcode";
import { Label } from "./Label";
import { Quotes } from "./Quotes";

const SAMPLE_LABEL = "enriched wheat flour, sesame seeds, whey (milk), salt";

/** Type or paste a label. Once it's read, the same words come back marked, with who they matter to. */
export function ReadLabel({ hostKey, dish, ingredient, guests, sample, onDone, onFind }: {
  hostKey: string; dish: Dish; ingredient: Ingredient; guests: Guest[]; sample: boolean; onDone: () => void; onFind: () => void;
}) {
  const read = useMutation(api.dishes.readLabel);
  const canSample = sample && dish.art === "beans";
  // Until the cook types, the sheet shows the label Firecrawl found for this swap, if there is one.
  const [typed, setTyped] = useState<string | null>(null);
  const web = typed === null && ingredient.lookup?.state === "found" ? ingredient.lookup : null;
  const text = typed ?? web?.text ?? "";
  const setText = setTyped;
  const [looking, setLooking] = useState(false);
  const [found, setFound] = useState<{ name: string; updatedAt: number } | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  // On a phone a long label runs past the screen, so confirming it waits at the end of the list.
  const confirm = useRef<HTMLButtonElement>(null);
  const [atEnd, setAtEnd] = useState(false);
  useEffect(() => {
    if (!confirm.current) return;
    const watch = new IntersectionObserver(([entry]) => setAtEnd(entry.isIntersecting));
    watch.observe(confirm.current);
    return () => watch.disconnect();
  }, []);
  // The form is gone once the label is read, so focus moves to what came of it.
  const result = useRef<HTMLDivElement>(null);
  const isRead = ingredient.text !== null;
  useEffect(() => {
    if (isRead) result.current?.focus();
  }, [isRead]);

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
        <div className="reading reading-done">
          <Label text={ingredient.text} hits={[]} />
          <div className="reading-side" ref={result} tabIndex={-1}>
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
      <div className="reading reading-done">
        <Label text={ingredient.text} hits={hits} />
        <div className="reading-side" ref={result} tabIndex={-1}>
          {flagged.length > 0 ? (
            <ul className="flagged">
              {flagged.map(({ guest, hits: found }) => (
                <li key={guest!.id}>
                  <strong>{guest!.name}</strong>
                  {byFood(found).map((all) => <span key={all[0].avoid}>{all[0].avoid}: found in <Quotes hits={all} /></span>)}
                </li>
              ))}
            </ul>
          ) : (
            <p>Nothing on this label names what your guests avoid. That covers only the words you gave us.</p>
          )}
          {guests.length > 0 && <p aria-live="polite">{news(dish, guests)}</p>}
          {ingredient.previousText && <Before text={ingredient.previousText} />}
          {flagged.length > 0 && <button type="button" className="button" onClick={onFind}>Find {ingredient.kind} for this table</button>}
          <button type="button" className={flagged.length > 0 ? "text-button" : "button"} onClick={onDone}>Back to the table</button>
        </div>
      </div>
    );
  }

  return (
    <div className="reading">
      <form id="label" className={`bag ${text.length > 260 ? "bag-long" : ""}`} onSubmit={submit}>
        <div className="bag-label">
          <label htmlFor="label-text"><b>Ingredients:</b></label>
          <textarea id="label-text" value={text} onChange={(e) => { setText(e.target.value); if (!e.target.value) setFound(null); }} rows={6} maxLength={3000} readOnly={looking} required
            placeholder="Copy the list from the pack, word for word" />
        </div>
      </form>
      <div className="reading-side">
        {ingredient.previousText && <Before text={ingredient.previousText} />}
        <p>Copy everything, including any “Contains” line. We only check the words you give us.</p>
        {ingredient.lookup?.state === "looking" && typed === null && <p role="status">Looking for this product's label online…</p>}
        {ingredient.lookup?.state === "none" && typed === null && <p role="status">No label to suggest for this product. Copy it from the pack.</p>}
        {web && (
          <p role="status">{web.url.includes("openfoodfacts.org") ? "Your barcode matched this on" : "Firecrawl found this on"} <a href={web.url} target="_blank" rel="noreferrer">{siteOf(web.url)}</a>, under “{web.title}”. Makers change recipes. Check the whole list and the “Contains” line against your pack. <button type="button" className="text-button" onClick={() => setText("")}>This isn't my pack</button></p>
        )}
        {found && (
          <p role="status"><b>{found.name}</b>, from Open Food Facts{found.updatedAt > 0 && `, last edited ${dayOf(found.updatedAt)}`}. People type these in, and recipes change. Check every word against your pack first.</p>
        )}
        {canSample && !web && (
          <button type="button" className="text-button" onClick={() => { setText(SAMPLE_LABEL); setFound(null); }}>Fill in the made-up sample label</button>
        )}
        {error && <p className="error" role="alert" ref={(line) => line?.scrollIntoView({ block: "nearest" })}>{error}</p>}
        {(found || web) && !atEnd && (
          <button type="button" className="button to-end" onClick={() => confirm.current?.scrollIntoView({ block: "center" })}>Check the whole list</button>
        )}
        <button type="submit" form="label" ref={confirm} className={found || web ? "button confirm-label" : "button"} disabled={busy || looking || !text.trim()}>{busy ? "Reading…" : found || web ? "It matches my pack. Use it" : "Read this label"}</button>
        <Barcode hostKey={hostKey} onLook={(now) => { setLooking(now); if (now && (found || web)) { setFound(null); setText(""); } }} onFound={(label) => { setFound(label); setText(label.text); setError(""); }} />
      </div>
    </div>
  );
}

/** The old label, to compare. A long one stays folded so it can't push the buttons away. */
const Before = ({ text }: { text: string }) =>
  text.length > 160
    ? <details className="before"><summary>What it said before the swap</summary><p>{text}</p></details>
    : <p className="before"><b>Before the swap</b>{text}</p>;

/** Who already has the new answer in front of them, and who still needs telling in person. */
function news(dish: Dish, guests: Guest[]) {
  const saw = guests.filter((g) => dish.answers.some((a) => a.guestId === g.id && a.seen));
  const rest = guests.filter((g) => !saw.includes(g)).map((g) => g.name);
  return [
    saw.length > 0 && `${list(saw.map((g) => g.name))} ${saw.length === 1 ? "has" : "have"} the new answer on screen.`,
    rest.length > 0 && `${list(rest)} ${rest.length === 1 ? "hasn't" : "haven't"} seen it yet.`,
  ].filter(Boolean).join(" ");
}
