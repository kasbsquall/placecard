import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { AvoidPicker } from "../components/AvoidPicker";
import { toList, type Avoiding } from "../lib/avoids";
import { go, newKey, path } from "../lib/links";
import { explain } from "../lib/talk";
import { useTitle } from "../lib/title";
import { Gone, Laying } from "./States";

export function JoinPage({ inviteKey }: { inviteKey: string }) {
  const dinner = useQuery(api.guests.invite, { inviteKey });
  const join = useMutation(api.guests.join);
  const [name, setName] = useState("");
  const [avoiding, setAvoiding] = useState<Avoiding>({ picked: [], other: "" });
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useTitle(dinner ? `Take a seat at ${dinner.title}` : undefined);
  if (dinner === undefined) return <Laying />;
  if (dinner === null) return <Gone />;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    const guestKey = newKey();
    try {
      await join({ inviteKey, guestKey, name, avoids: toList(avoiding) });
      go(path.card(guestKey), true);
    } catch (err) {
      setError(explain(err));
      setBusy(false);
    }
  }

  return (
    <main className="phone linen">
      <form className="card" onSubmit={submit}>
        <header><h1>{dinner.title}</h1>{dinner.when && <p>{dinner.when}</p>}</header>
        <label className="field">Your name <input value={name} onChange={(e) => setName(e.target.value)} maxLength={30} required autoComplete="given-name" /></label>
        <AvoidPicker value={avoiding} onChange={setAvoiding} />
        <p className="hint">The cook sees your name and this list. Other guests don't.</p>
        {error && <p className="error" role="alert">{error}</p>}
        <button type="submit" className="button" disabled={busy || !name.trim()}>{busy ? "Finding your seat…" : "Take your seat"}</button>
      </form>
    </main>
  );
}
