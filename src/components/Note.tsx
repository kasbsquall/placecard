import { MicrophoneIcon, StopIcon } from "@phosphor-icons/react";
import { useAction, useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { canRecord, useRecorder } from "../lib/recorder";
import { play } from "../lib/sound";
import { count, explain, siteOf } from "../lib/talk";
import type { Table } from "../lib/types";

type Which = { ids: Id<"ingredients">[]; product: string | null };

/** The paper in the middle of the table: say what changed, then read what replaced it. */
export function Note({ table, hostKey, onRead, onAdd, onCard }: {
  table: Table; hostKey: string; onRead: (id: Id<"ingredients">) => void; onAdd: () => void; onCard?: () => void;
}) {
  const say = useMutation(api.dishes.say);
  const swap = useMutation(api.dishes.swap);
  const hear = useAction(api.assemblyai.hear);
  const undo = useMutation(api.dishes.undoSwap);
  const [sentence, setSentence] = useState("");
  const [which, setWhich] = useState<Which | null>(null);
  const [picked, setPicked] = useState<Id<"ingredients">[]>([]);
  const [another, setAnother] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const held = table.dishes.filter((d) => d.onHold);
  const last = held.toSorted((a, b) => (b.lastSwap?.at ?? 0) - (a.lastSwap?.at ?? 0))[0];
  // The newest swap in that dish: the title, the label to read and Undo are all about this one.
  const latest = last?.ingredients.find((i) => i.id === last.waitingOn.at(-1));
  const lookup = latest?.lookup;
  const from = latest?.previousName ?? latest?.name;
  const view = table.dishes.length === 0 ? "empty" : which ? "which" : last && !another ? "expired" : "ask";

  // The button that was just pressed is gone when the paper changes, so focus moves to its new heading.
  const paper = useRef<HTMLElement>(null);
  const shown = useRef(view);
  useEffect(() => {
    if (shown.current !== view && document.activeElement === document.body) paper.current?.querySelector<HTMLElement>("h1")?.focus();
    shown.current = view;
  }, [view]);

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

  const swapped = () => {
    play("lid");
    setWhich(null);
    setAnother(false);
    setSentence("");
  };

  function act(heard: FunctionReturnType<typeof api.dishes.say>) {
    if (heard.kind === "not_understood") return setMessage("We couldn't match that to an ingredient. Try “I swapped the” and its name.");
    if (heard.kind === "swapped") return swapped();
    // The same product in several dishes most likely changed in all of them.
    const names = new Set(table.dishes.flatMap((d) => d.ingredients).filter((i) => heard.ingredientIds.includes(i.id)).map((i) => i.name));
    setPicked(names.size === 1 && heard.ingredientIds.length > 1 ? heard.ingredientIds : []);
    setWhich({ ids: heard.ingredientIds, product: heard.product });
  }

  const tell = (words: string) => run(async () => act(await say({ hostKey, sentence: words })));

  const [hearing, setHearing] = useState(false);
  const mic = useRecorder(
    (recording) => run(async () => {
      setHearing(true);
      try {
        const said = await hear({ hostKey, ...recording });
        setSentence(said.words);
        act(said.heard);
      } finally {
        setHearing(false);
      }
    }),
    () => setMessage("We can't use the microphone. Allow it in your browser, or type it instead."),
  );
  const listening = mic.state === "listening";

  const swapPicked = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await swap({ hostKey, ingredientIds: picked, ...(which?.product ? { product: which.product } : {}) });
      swapped();
    });
  };

  const problem = message && <p className="error" role="alert">{message}</p>;
  const waiting = held.reduce((n, d) => n + d.waitingOn.length, 0);
  const expired = held.reduce((n, d) => n + d.answers.filter((a) => a.expired).length, 0);

  return (
    <section ref={paper} className={`note note-${view}`} aria-live="polite">
      {view === "empty" && (
        <>
          <h1 tabIndex={-1}>What are you cooking?</h1>
          <p className="note-small">Add each dish and what goes in it.</p>
          <button type="button" className="button" onClick={onAdd}>Add the first dish</button>
        </>
      )}

      {view === "expired" && (
        <>
          <h1 tabIndex={-1}>You swapped the {from}.</h1>
          {latest!.name !== from && <p>Now it's {latest!.name}.</p>}
          <p className="note-count">{count(expired, "answer")} expired.</p>
          <button type="button" className="button" onClick={() => onRead(latest!.id)}>{lookup?.state === "found" ? "Check the label we found" : "Read the new label"}</button>
          {lookup && <p className="note-small">{lookup.state === "looking" ? "Looking for its label online…" : lookup.state === "found" ? `Found on ${siteOf(lookup.url)}. It counts once you compare it with your pack.` : "No label to suggest. Copy it from the pack."}</p>}
          {waiting > 1 && <p className="note-small">{count(waiting, "new label")} to read in {count(held.length, "dish", "dishes")}.</p>}
          {problem}
          <div className="note-more">
            <button type="button" className="text-button" disabled={busy} onClick={() => run(async () => { await undo({ hostKey, ingredientId: latest!.id }); })}>Undo</button>
            <button type="button" className="text-button" onClick={() => setAnother(true)}>Swap something else</button>
            {onCard && <button type="button" className="text-button to-card" onClick={onCard}>See Maya's card</button>}
          </div>
        </>
      )}

      {view === "which" && (
        <form onSubmit={swapPicked}>
          <h1 tabIndex={-1}>{which!.ids.length > 1 ? "Which ones changed?" : "Did you mean this?"}</h1>
          <ul className="choices">
            {table.dishes.flatMap((d) => d.ingredients.filter((i) => which!.ids.includes(i.id)).map((i) => (
              <li key={i.id}>
                <label className="choice">
                  <input type="checkbox" checked={picked.includes(i.id)} onChange={() => setPicked(picked.includes(i.id) ? picked.filter((p) => p !== i.id) : [...picked, i.id])} />
                  <span><strong>{i.name}</strong> in {d.name}</span>
                </label>
              </li>
            )))}
          </ul>
          {problem}
          <button type="submit" className="button" disabled={busy || picked.length === 0}>{picked.length > 1 ? `Swap these ${picked.length}` : "Swap it"}</button>
          <button type="button" className="text-button" onClick={() => setWhich(null)}>None of these</button>
        </form>
      )}

      {view === "ask" && (
        <>
          <form onSubmit={(e) => { e.preventDefault(); void tell(sentence); }}>
            <h1 tabIndex={-1}><label htmlFor="sentence">What did you change?</label></h1>
            <div className="say">
              <input id="sentence" value={sentence} onChange={(e) => setSentence(e.target.value)} maxLength={300} autoComplete="off" readOnly={listening || hearing}
                placeholder={listening ? "Listening…" : hearing ? "Writing it down…" : "I swapped the…"} />
              {canRecord() && (
                <button type="button" className={`mic ${listening ? "mic-on" : ""}`} disabled={busy || mic.state === "asking"} aria-label={listening ? "Stop and send" : "Say it instead"}
                  onClick={() => { if (listening) return mic.stop(); setMessage(""); setSentence(""); void mic.start(); }}>
                  {listening ? <StopIcon weight="light" size={22} /> : <MicrophoneIcon weight="light" size={22} />}
                </button>
              )}
            </div>
            {listening && <p className="note-small">Say what you swapped, then press stop. AssemblyAI writes it down. We don't keep the recording.</p>}
            {problem}
            {!listening && <button type="submit" className="button" disabled={busy || !sentence.trim()}>Tell the table</button>}
          </form>
          {listening ? null : another && last
            ? <button type="button" className="text-button" onClick={() => setAnother(false)}>Back to the {from}</button>
            : table.sample && <button type="button" className="text-button" disabled={busy} onClick={() => tell("I swapped the breadcrumbs for Progresso Italian Style")}>Try “I swapped the breadcrumbs for Progresso Italian Style”</button>}
        </>
      )}
    </section>
  );
}
