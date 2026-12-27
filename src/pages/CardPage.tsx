import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { AvoidPicker } from "../components/AvoidPicker";
import { GuestCard } from "../components/GuestCard";
import { fromList, toList, type Avoiding } from "../lib/avoids";
import { useOffline } from "../lib/offline";
import { useSeen } from "../lib/seen";
import { explain } from "../lib/talk";
import { useTitle } from "../lib/title";
import { Gone, Laying } from "./States";

export function CardPage({ guestKey }: { guestKey: string }) {
  const card = useQuery(api.guests.card, { guestKey });
  const offline = useOffline();
  const save = useMutation(api.guests.setAvoids);
  const [editing, setEditing] = useState<Avoiding | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  useSeen(guestKey, card, offline);
  useTitle(card ? `${card.name}'s card` : undefined);
  if (card === undefined) return <Laying />;
  if (card === null) return <Gone />;

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await save({ guestKey, avoids: toList(editing!) });
      setEditing(null);
      setError("");
    } catch (err) {
      setError(explain(err));
    }
    setBusy(false);
  }

  return (
    <main className="phone linen">
      <p className="phone-top">{card.title}{card.when && `, ${card.when}`}</p>
      <GuestCard card={card} offline={offline} own>
        {editing ? (
          <form onSubmit={submit} className="edit">
            <AvoidPicker value={editing} onChange={setEditing} />
            {error && <p className="error" role="alert">{error}</p>}
            <button type="submit" className="button" disabled={busy}>{busy ? "Saving…" : "Save my list"}</button>
          </form>
        ) : (
          <button type="button" className="text-button" onClick={() => setEditing(fromList(card.avoids))}>Change my list</button>
        )}
      </GuestCard>
    </main>
  );
}
