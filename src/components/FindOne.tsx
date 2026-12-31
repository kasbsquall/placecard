import { MagnifyingGlassIcon, WarningDiamondIcon } from "@phosphor-icons/react";
import { useMutation, useQuery } from "convex/react";
import { useEffect, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { play } from "../lib/sound";
import { count, explain, siteOf } from "../lib/talk";
import type { Guest } from "../lib/types";

/** Something else to use: real products from the web, each label already read for everyone at the table. */
export function FindOne({ hostKey, ingredientId, guests, onDone }: {
  hostKey: string; ingredientId: Id<"ingredients">; guests: Guest[]; onDone: () => void;
}) {
  const start = useMutation(api.finds.start);
  const use = useMutation(api.finds.use);
  const find = useQuery(api.finds.of, { hostKey, ingredientId });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const asked = useRef(false);

  async function run(work: () => Promise<unknown>) {
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (err) {
      setError(explain(err));
    }
    setBusy(false);
  }
  useEffect(() => {
    // A search that failed or found nothing is tried again when the cook comes back to it.
    if (find === undefined || asked.current) return;
    if (find && !(find.done && find.options.length === 0)) return;
    asked.current = true;
    start({ hostKey, ingredientId }).catch((err) => setError(explain(err)));
  });

  const clear = find?.options.filter((o) => o.flagged.length === 0).length ?? 0;
  const empty = find?.done && find.options.length === 0;
  return (
    <div className="find">
      <p className="find-count" role="status">
        {!find || !find.done ? (find && find.options.length > 0 ? `${count(find.options.length, "label")} read so far. Still looking…` : error ? "" : "Firecrawl is opening shop and maker pages…")
          : empty && find.pages === 0 ? "The search didn't come back. Close this and try again in a minute."
          : empty ? `We opened ${count(find.pages, "page")} and none showed a whole ingredient list. Name a product you have in mind instead.`
          : clear > 0 ? `${count(find.options.length, "label")} read for ${count(find.guests, "guest")}. ${clear} ${clear === 1 ? "has" : "have"} no match for anyone.`
          : `${count(find.options.length, "label")} read, and each one names something for someone here.`}
      </p>
      {error && <p className="error" role="alert">{error}</p>}
      {find && find.options.length > 0 && (
        <ul className="finds">
          {find.options.map((o, i) => (
            <li key={o.url} className={o.flagged.length === 0 ? "find-clear" : ""} style={{ "--i": Math.min(i, 7) } as React.CSSProperties}>
              <div className="find-name">
                <h3>{o.name}</h3>
                <a href={o.url} target="_blank" rel="noreferrer">{siteOf(o.url)}</a>
              </div>
              {o.flagged.length === 0 ? <p className="find-none"><MagnifyingGlassIcon weight="light" size={18} aria-hidden /> No match for {guests.length === 1 ? guests[0].name : guests.length === 2 ? "either guest" : `any of the ${guests.length}`}, in the words on this label</p> : (
                <ul className="find-seats" aria-label="Who it's flagged for">
                  {guests.filter((g) => o.flagged.some((f) => f.name === g.name)).map((g) => <li key={g.id} className="seat-flagged"><WarningDiamondIcon weight="light" size={16} aria-hidden /> {g.name}</li>)}
                </ul>
              )}
              {o.flagged.length > 0 ? (
                <p className="find-why">{o.flagged.map((f) => <span key={f.name}>{f.name}: {f.hits[0].avoid} in <q>{f.hits[0].quote}</q></span>)}</p>
              ) : (
                <>
                  <details><summary>Read the whole label</summary><p>{o.text}</p></details>
                  <button type="button" className={i === 0 ? "button" : "text-button"} disabled={busy} onClick={() => run(async () => { await use({ hostKey, ingredientId, url: o.url }); play("lid"); onDone(); })}>Swap to this one</button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
      {find && find.options.length > 0 && <p className="hint">These lists come from the web, and makers change recipes. The dish goes on hold until you compare the list with the pack you bought.</p>}
    </div>
  );
}
