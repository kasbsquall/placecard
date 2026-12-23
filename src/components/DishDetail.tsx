import { ArrowsLeftRightIcon, CheckIcon, EyeSlashIcon } from "@phosphor-icons/react";
import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { play } from "../lib/sound";
import { clearFor, explain, list } from "../lib/talk";
import type { Dish, Guest } from "../lib/types";

export function DishDetail({ hostKey, dish, guests, onRead, onSwapped }: {
  hostKey: string; dish: Dish; guests: Guest[]; onRead: (id: Id<"ingredients">) => void; onSwapped: () => void;
}) {
  const swap = useMutation(api.dishes.swap);
  const [changing, setChanging] = useState<Id<"ingredients">>();
  const [product, setProduct] = useState("");
  const [error, setError] = useState("");

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    try {
      await swap({ hostKey, ingredientIds: [changing!], product });
      play("lid");
      onSwapped();
    } catch (err) {
      setError(explain(err));
    }
  }

  return (
    <div className="detail">
      <section>
        <h3>What's in it</h3>
        <ul className="ingredients">
          {dish.ingredients.map((i) => (
            <li key={i.id}>
              {i.text === null ? <EyeSlashIcon weight="light" size={20} aria-hidden /> : <CheckIcon weight="light" size={20} aria-hidden />}
              <div>
                <strong>{i.name}</strong>
                {i.text === null ? <span>Label not read</span> : i.text !== i.name && <span>{i.text}</span>}
                {changing === i.id && (
                  <form className="swap-form" onSubmit={submit}>
                    <label className="field">What are you using instead?
                      <input value={product} onChange={(e) => setProduct(e.target.value)} maxLength={60} required autoFocus />
                    </label>
                    <p className="hint">This puts the dish on hold until you read the new label.</p>
                    {error && <p className="error" role="alert">{error}</p>}
                    <button type="submit" className="button">Swap it</button>
                  </form>
                )}
              </div>
              {i.text === null
                ? <button type="button" className="text-button" aria-label={`Read the label for the ${i.name}`} onClick={() => onRead(i.id)}>Read label</button>
                : changing !== i.id && <button type="button" className="text-button" aria-label={`Swap the ${i.name}`} onClick={() => { setChanging(i.id); setProduct(""); setError(""); }}><ArrowsLeftRightIcon weight="light" size={18} aria-hidden /> Swap</button>}
            </li>
          ))}
        </ul>
      </section>
      <section>
        <h3>What each guest sees</h3>
        <dl className="who">
          {guests.map((g) => {
            const a = dish.answers.find((x) => x.guestId === g.id);
            return (
              <div key={g.id}>
                <dt>{g.name}</dt>
                <dd>
                  {!a || a.expired ? "Expired. Waiting for the new label"
                    : a.status === "found" ? (
                      <>
                        {a.hits.map((h) => <span key={h.ingredientId + h.start + h.avoid}>{h.avoid}: <q>{h.quote}</q></span>)}
                        {a.unread.length > 0 && <span>Nobody has read the {list(a.unread)}</span>}
                      </>
                    )
                    : a.status === "unread" ? `Nobody has read the ${list(a.unread)}` : clearFor(g.avoids)}
                  {a && dish.lastSwap && <span className="hint">{a.seen ? "Got the update" : "Hasn't opened the update yet"}</span>}
                </dd>
              </div>
            );
          })}
        </dl>
      </section>
    </div>
  );
}
