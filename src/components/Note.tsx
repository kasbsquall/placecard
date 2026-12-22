import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { play } from "../lib/sound";
import { count, explain } from "../lib/talk";
import type { Table } from "../lib/types";

type Which = { ids: Id<"ingredients">[]; product: string | null };

/** The paper in the middle of the table: say what changed, then read what replaced it. */
export function Note({ table, hostKey, onRead, onAdd }: {
  table: Table; hostKey: string; onRead: (id: Id<"ingredients">) => void; onAdd: () => void;
}) {
  const say = useMutation(api.dishes.say);
  const swap = useMutation(api.dishes.swap);
  const [sentence, setSentence] = useState("");
  const [which, setWhich] = useState<Which | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const held = table.dishes.filter((d) => d.onHold);
  const last = held.toSorted((a, b) => (b.lastSwap?.at ?? 0) - (a.lastSwap?.at ?? 0))[0];

  async function run(work: () => Promise<void>) {
    setBusy(true);
    setMessage("");
    try {
      await work();
    } catch (err) {
      setMessage(explain(err));
    }
    setBusy(false);
  }

  const tell = (words: string) => run(async () => {
    const heard = await say({ hostKey, sentence: words });
    if (heard.kind === "which") return setWhich({ ids: heard.ingredientIds, product: heard.product });
    if (heard.kind === "not_understood") return setMessage("We couldn't match that to an ingredient. Try “I swapped the” and its name.");
    play("lid");
    setSentence("");
  });

  const pick = (id: Id<"ingredients">, name: string) => run(async () => {
    await swap({ hostKey, ingredientId: id, product: which?.product ?? name });
    play("lid");
    setWhich(null);
    setSentence("");
  });

  if (table.dishes.length === 0) {
    return (
      <section className="note">
        <h1>What are you cooking?</h1>
        <p className="note-small">Add each dish and what goes in it.</p>
        <button type="button" className="button" onClick={onAdd}>Add the first dish</button>
      </section>
    );
  }

  if (last) {
    const expired = held.reduce((n, d) => n + d.answers.filter((a) => a.expired).length, 0);
    return (
      <section className="note note-expired" aria-live="polite">
        <h1>You swapped the {last.lastSwap?.from}.</h1>
        <p className="note-count">{count(expired, "answer")} expired.</p>
        <button type="button" className="button" onClick={() => onRead(last.waitingOn[0])}>Read the new label</button>
        {held.length > 1 && <p className="note-small">{count(held.length, "dish", "dishes")} on hold.</p>}
      </section>
    );
  }

  if (which) {
    const options = table.dishes.flatMap((d) => d.ingredients.filter((i) => which.ids.includes(i.id)).map((i) => ({ ...i, dish: d.name })));
    return (
      <section className="note">
        <h1>Which one changed?</h1>
        <ul className="choices">
          {options.map((o) => (
            <li key={o.id}><button type="button" className="choice" disabled={busy} onClick={() => pick(o.id, o.name)}><strong>{o.name}</strong> in {o.dish}</button></li>
          ))}
        </ul>
        {message && <p className="error" role="alert">{message}</p>}
        <button type="button" className="text-button" onClick={() => setWhich(null)}>None of these</button>
      </section>
    );
  }

  return (
    <section className="note">
      <form onSubmit={(e) => { e.preventDefault(); void tell(sentence); }}>
        <h1><label htmlFor="sentence">What did you change?</label></h1>
        <input id="sentence" value={sentence} onChange={(e) => setSentence(e.target.value)} maxLength={300} autoComplete="off" placeholder="I swapped the…" />
        {message && <p className="error" role="alert">{message}</p>}
        <button type="submit" className="button" disabled={busy || !sentence.trim()}>Tell the table</button>
      </form>
      {table.sample && (
        <button type="button" className="text-button" disabled={busy} onClick={() => tell("I swapped the breadcrumbs")}>Try “I swapped the breadcrumbs”</button>
      )}
    </section>
  );
}
