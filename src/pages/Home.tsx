import { ClockCountdownIcon, MagnifyingGlassIcon, WarningDiamondIcon } from "@phosphor-icons/react";
import { useMutation } from "convex/react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useEffect, useState } from "react";
import { api } from "../../convex/_generated/api";
import { go, newKey, path } from "../lib/links";
import { explain } from "../lib/talk";
import { useTitle } from "../lib/title";

const STORY = [
  { tone: "clear", icon: MagnifyingGlassIcon, text: "No sesame or milk for Maya" },
  { tone: "expired", icon: ClockCountdownIcon, text: "On hold: read the new label" },
  { tone: "found", icon: WarningDiamondIcon, text: "Maya: “sesame seeds”" },
];

/** The whole idea in four seconds, played once: an answer, the swap that ends it, and what the new label says. */
function Story() {
  const still = useReducedMotion();
  const [step, setStep] = useState(still ? 1 : 0);
  useEffect(() => {
    if (still) return;
    const timers = [setTimeout(() => setStep(1), 1500), setTimeout(() => setStep(2), 4200)];
    return () => timers.forEach(clearTimeout);
  }, [still]);
  const { tone, icon: Icon, text } = STORY[step];
  return (
    <div className="home-held" aria-hidden>
      <div className="home-dish">
        <img src="/table/beans.webp" alt="" width={720} height={680} />
        <AnimatePresence>
          {step === 1 && (
            <motion.img src="/table/covered.webp" alt="" width={720} height={654} initial={still ? false : { opacity: 0, y: -90, scale: 1.14, rotate: -8 }} animate={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
              exit={{ opacity: 0, y: -70, scale: 1.1, rotate: 7 }} transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }} />
          )}
        </AnimatePresence>
      </div>
      <span className={`tag tag-${tone}`}><span className="tag-name">Green beans</span><span className="tag-line"><Icon weight="light" size={18} /> {text}</span></span>
    </div>
  );
}

const PIECES = ["chicken", "tart", "gravy"];

export function Home() {
  const createSample = useMutation(api.dinners.createSample);
  const create = useMutation(api.dinners.create);
  useTitle(undefined);
  const [own, setOwn] = useState(false);
  const [title, setTitle] = useState("");
  const [day, setDay] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function start(work: () => Promise<string>) {
    setBusy(true);
    setError("");
    try {
      go(await work());
    } catch (err) {
      setError(explain(err));
      setBusy(false);
    }
  }
  const sample = () => start(async () => {
    const [hostKey, inviteKey, guestKey] = [newKey(), newKey(), newKey()];
    await createSample({ hostKey, inviteKey, guestKey });
    return path.table(hostKey, guestKey);
  });
  const mine = (e: React.FormEvent) => {
    e.preventDefault();
    void start(async () => {
      const [hostKey, inviteKey] = [newKey(), newKey()];
      const at = day ? new Date(day).getTime() : undefined;
      const when = at ? new Intl.DateTimeFormat("en", { weekday: "long", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(at) : "";
      await create({ hostKey, inviteKey, title, when, ...(at ? { at } : {}) });
      return path.table(hostKey);
    });
  };

  return (
    <main className="home linen">
      {PIECES.map((p) => <img key={p} className={`home-piece home-${p}`} src={`/table/${p}.webp`} alt="" />)}
      <Story />
      <div className="home-card">
        <p className="brand">Placecard</p>
        <h1>You swapped the breadcrumbs. Maya's answer just expired.</h1>
        <p>A live table for dinners with food allergies. Every answer quotes the label it came from. Change one ingredient and those answers expire on every open card until someone reads the new label. If it names something, Placecard finds one the whole table can be checked against.</p>
        <p className="home-fact"><strong>44%</strong> <span>of pairs: the new pack of breadcrumbs names a major allergen the old one didn't. We compared 83 US labels from Open Food Facts.</span></p>
        {own ? (
          <form onSubmit={mine} className="home-form">
            <label className="field">Dinner <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} required autoFocus placeholder="Friday at ours" /></label>
            <label className="field">When, if you like <input type="datetime-local" value={day} onChange={(e) => setDay(e.target.value)} /></label>
            <button type="submit" className="button" disabled={busy}>{busy ? "Setting…" : "Set the table"}</button>
          </form>
        ) : (
          <div className="home-actions">
            <button type="button" className="button" onClick={sample} disabled={busy}>{busy ? "Laying the table…" : "Try the sample dinner"}</button>
            <button type="button" className="text-button" onClick={() => setOwn(true)}>Set your own table</button>
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <p className="home-small">No account. Placecard checks the words on a label. It can't know about shared pans or knives, and it never tells anyone a dish is safe.</p>
      </div>
    </main>
  );
}
