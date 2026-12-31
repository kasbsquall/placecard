import { BarcodeIcon, EarIcon, MicrophoneIcon, SpeakerHighIcon } from "@phosphor-icons/react";
import { useAction, useMutation } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useRef, useState } from "react";
import { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import { parseSwap } from "../../convex/lib/swapSentence";
import { answerTo, sayAloud } from "../lib/ask";
import { canListen, useListening } from "../lib/listen";
import { play, useMuted } from "../lib/sound";
import { count, explain, siteOf } from "../lib/talk";
import type { Table } from "../lib/types";

// Said to the app and to nobody else in the room: the whole sentence has to be the command.
const FIND = /^\W*(?:please )?(?:find|look for) .*\b(?:else|another|other|instead|replacement|for (?:everyone|this table|the table))\b/i;
const UNDO = /^\W*(?:(?:can|could) you |please )?undo(?: (?:that|it|the swap|the last swap))?(?: please)?\W*$/i;

type Which = { ids: Id<"ingredients">[]; product: string | null };

/** The paper in the middle of the table: say what changed, then read what replaced it. */
export function Note({ table, hostKey, onRead, onAdd, onFind, onScan, onCard }: {
  table: Table; hostKey: string; onRead: (id: Id<"ingredients">) => void; onAdd: () => void; onFind: (id: Id<"ingredients">) => void; onScan: () => void; onCard?: () => void;
}) {
  const say = useMutation(api.dishes.say);
  const swap = useMutation(api.dishes.swap);
  const listen = useAction(api.assemblyai.listen);
  const [muted] = useMuted();
  const undo = useMutation(api.dishes.undoSwap);
  const [sentence, setSentence] = useState("");
  const [which, setWhich] = useState<Which | null>(null);
  const [picked, setPicked] = useState<Id<"ingredients">[]>([]);
  const [another, setAnother] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  // The question is kept, not its answer, so what the cook reads changes with the table.
  const [asked, setAsked] = useState("");
  const answer = asked && answerTo(table, asked);

  const held = table.dishes.filter((d) => d.onHold);
  const last = held.toSorted((a, b) => (b.lastSwap?.at ?? 0) - (a.lastSwap?.at ?? 0))[0];
  // The newest swap in that dish: the title, the label to read and Undo are all about this one.
  const latest = last?.ingredients.find((i) => i.id === last.waitingOn.at(-1));
  const lookup = latest?.lookup;
  // "The breadcrumbs", even when a brand had already taken their place.
  const from = latest?.kind;
  // The newest swap whose label has been read and names something for someone: the moment to find another.
  const flagged = table.dishes
    .flatMap((d) => d.onHold ? [] : d.ingredients.map((i) => ({ dish: d, i, who: d.answers.filter((a) => a.hits.some((h) => h.ingredientId === i.id)).length })))
    .filter(({ i, who }) => i.swappedAt && i.text !== null && who > 0)
    .toSorted((a, b) => b.i.swappedAt! - a.i.swappedAt!)[0];
  // A new table has nothing to swap yet. Its first job is reading what's already in the dishes.
  const toRead = table.sample ? [] : table.dishes.flatMap((d) => d.ingredients).filter((i) => i.text === null);
  const view = table.dishes.length === 0 ? "empty" : which ? "which" : last && !another ? "expired" : toRead.length > 0 && !another ? "read" : "ask";
  const asking = answerTo(table, sentence) !== null;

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
    setAsked("");
  };

  function act(heard: FunctionReturnType<typeof api.dishes.say>) {
    if (heard.kind === "not_understood") return setMessage("We couldn't match that to an ingredient. Try “I swapped the” and its name.");
    if (heard.kind === "swapped") return swapped();
    // The same product in several dishes most likely changed in all of them.
    const names = new Set(table.dishes.flatMap((d) => d.ingredients).filter((i) => heard.ingredientIds.includes(i.id)).map((i) => i.name));
    setPicked(names.size === 1 && heard.ingredientIds.length > 1 ? heard.ingredientIds : []);
    setWhich({ ids: heard.ingredientIds, product: heard.product });
  }

  /** Questions are answered from the table as it stands. Anything else is taken as a change. */
  const tell = (words: string) => {
    if (answerTo(table, words)) return setAsked(words);
    void run(async () => act(await say({ hostKey, sentence: words })));
  };

  // While an answer is being read out, the microphone would only hear that.
  const talking = useRef(false);
  const heardLive = async (words: string) => {
    if (talking.current) return;
    const reply = answerTo(table, words);
    if (reply) {
      setAsked(words);
      if (muted) return;
      talking.current = true;
      await sayAloud(reply);
      setTimeout(() => { talking.current = false; }, 400);
      return;
    }
    if (UNDO.test(words) && latest) return void run(async () => { await undo({ hostKey, ingredientId: latest.id }); });
    if (FIND.test(words)) {
      const named = table.dishes.flatMap((d) => d.ingredients).find((i) => words.toLowerCase().includes(i.kind.toLowerCase()) || words.toLowerCase().includes(i.name.toLowerCase()));
      const target = named ?? flagged?.i;
      if (target) return onFind(target.id);
    }
    // Kitchens are full of talk. Only a sentence about a change to something on this table counts.
    const change = parseSwap(words, table.dishes.flatMap((d) => d.ingredients).map((i) => ({ id: i.id, name: i.name })));
    if (change && change.ids.length > 0) void run(async () => act(await say({ hostKey, sentence: words })));
  };
  const live = useListening({
    open: () => listen({ hostKey }),
    onSentence: (words) => void heardLive(words),
    onTrouble: (err) => setMessage(err === undefined ? "It stopped listening. Press the microphone to start again."
      : err instanceof DOMException ? "We can't use the microphone. Allow it in your browser, or type it instead." : explain(err)),
  });
  const listening = live.state !== "off";
  const toggle = () => { if (listening) return live.stop(); setMessage(""); void live.start(); };
  const mic = canListen() && !listening && (
    <button type="button" className="text-button" onClick={toggle}><MicrophoneIcon weight="light" size={20} aria-hidden /> Listen while I cook</button>
  );

  const swapPicked = (e: React.FormEvent) => {
    e.preventDefault();
    void run(async () => {
      await swap({ hostKey, ingredientIds: picked, ...(which?.product ? { product: which.product } : {}) });
      swapped();
    });
  };

  const problem = message && <p className="error" role="alert">{message}</p>;
  const said = answer && <p className="note-answer" role="status"><SpeakerHighIcon weight="light" size={20} aria-hidden /> <span>{answer}</span></p>;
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

      {view === "read" && (
        <>
          <h1 tabIndex={-1}>{count(toRead.length, "label")} to read.</h1>
          <p className="note-small">Nobody gets an answer about a dish until its labels are read.</p>
          <button type="button" className="button" onClick={() => onRead(toRead[0].id)}>Read the {toRead[0].name}</button>
          <div className="note-more"><button type="button" className="text-button" onClick={() => setAnother(true)}>I changed something</button></div>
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
          {said}
          {problem}
          <div className="note-more">
            <button type="button" className="text-button" disabled={busy} onClick={() => run(async () => { await undo({ hostKey, ingredientId: latest!.id }); })}>Undo</button>
            <button type="button" className="text-button" onClick={() => setAnother(true)}>Swap something else</button>
            {mic}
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
            <input id="sentence" value={sentence} onChange={(e) => setSentence(e.target.value)} maxLength={300} autoComplete="off" placeholder="A swap, or a question" />
            {said}
            {problem}
            <button type="submit" className="button" disabled={busy || !sentence.trim()}>{asking ? "Ask" : "Tell the table"}</button>
          </form>
          <div className="note-more">
            {mic}
            <button type="button" className="text-button" onClick={onScan}><BarcodeIcon weight="light" size={20} aria-hidden /> Scan a pack you open</button>
          </div>
          {another && !last && toRead.length > 0
            ? <button type="button" className="text-button" onClick={() => setAnother(false)}>Back to the labels</button>
            : another && last
            ? <button type="button" className="text-button" onClick={() => setAnother(false)}>Back to the {from}</button>
            : flagged ? <button type="button" className="text-button" onClick={() => onFind(flagged.i.id)}>Find {flagged.i.kind} for this table</button>
            : table.sample && !said && <button type="button" className="text-button" disabled={busy} onClick={() => tell("I swapped the breadcrumbs for Progresso Italian Style")}>Try “I swapped the breadcrumbs for Progresso Italian Style”</button>}
        </>
      )}

      {listening && (
        <div className="hearing">
          <EarIcon weight="light" size={22} aria-hidden />
          <p>{live.words || (live.state === "starting" ? "Opening the microphone…" : table.sample ? "Listening. Say “I swapped the breadcrumbs”, or ask “Can Maya have the salad?”" : "Listening. Say what you swapped, or ask what a guest can have.")}</p>
          <button type="button" className="text-button" onClick={toggle}>Stop</button>
          <small>Sound goes to AssemblyAI while this is on, with the names on this table, for three minutes at most. We keep none of it.</small>
        </div>
      )}
    </section>
  );
}
