import { useMutation } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { go, newKey, path } from "../lib/links";
import { explain } from "../lib/talk";

const PIECES = ["chicken", "salad", "tart", "gravy"];

export function Home() {
  const createSample = useMutation(api.dinners.createSample);
  const create = useMutation(api.dinners.create);
  const [own, setOwn] = useState(false);
  const [title, setTitle] = useState("");
  const [when, setWhen] = useState("");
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
      await create({ hostKey, inviteKey, title, when });
      return path.table(hostKey);
    });
  };

  return (
    <main className="home linen">
      {PIECES.map((p) => <img key={p} className={`home-piece home-${p}`} src={`/table/${p}.webp`} alt="" />)}
      <div className="home-card">
        <p className="brand">Placecard</p>
        <h1>You swapped the breadcrumbs. Maya's answer just expired.</h1>
        <p>A live table for dinners with food allergies. Every answer quotes the label it came from. Change one ingredient and that dish goes on hold, on every guest's phone, until someone reads the new label.</p>
        <p className="home-fact"><strong>44%</strong> <span>of the time, a different pack of breadcrumbs names an allergen the first one didn't. We compared 83 real US labels.</span></p>
        {own ? (
          <form onSubmit={mine} className="home-form">
            <label className="field">Dinner <input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={60} required autoFocus placeholder="Friday at ours" /></label>
            <label className="field">When, if you like <input value={when} onChange={(e) => setWhen(e.target.value)} maxLength={40} placeholder="7:30 PM" /></label>
            <button type="submit" className="button" disabled={busy}>{busy ? "Setting…" : "Set the table"}</button>
          </form>
        ) : (
          <div className="home-actions">
            <button type="button" className="button" onClick={sample} disabled={busy}>{busy ? "Laying the table…" : "Try the sample dinner"}</button>
            <button type="button" className="text-button" onClick={() => setOwn(true)}>Set your own table</button>
          </div>
        )}
        {error && <p className="error" role="alert">{error}</p>}
        <p className="home-small">No account. Placecard checks the words on a label. It doesn't cover shared pans or “may contain” risks, and it never tells anyone a dish is safe.</p>
      </div>
    </main>
  );
}
