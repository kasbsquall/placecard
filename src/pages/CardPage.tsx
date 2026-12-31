import { BellIcon, BellRingingIcon } from "@phosphor-icons/react";
import { useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { api } from "../../convex/_generated/api";
import { AvoidPicker } from "../components/AvoidPicker";
import { GuestCard } from "../components/GuestCard";
import { fromList, toList, type Avoiding } from "../lib/avoids";
import { useOffline } from "../lib/offline";
import { useWarnings } from "../lib/phone";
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
  const warnings = useWarnings(guestKey);
  const [refused, setRefused] = useState("");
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

  async function warn() {
    setBusy(true);
    setRefused("");
    try {
      if (warnings!.on) await warnings!.turnOff();
      else if ((await warnings!.turnOn()) === "blocked") setRefused("Your browser is blocking notifications for this page. Keep the card open instead.");
    } catch (err) {
      setRefused(err instanceof DOMException ? "This browser can't be warned. Keep the card open instead." : explain(err));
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
          <div className="card-more">
            <button type="button" className="text-button" onClick={() => setEditing(fromList(card.avoids))}>Change my list</button>
            {warnings && (
              <button type="button" className="text-button" aria-pressed={warnings.on} disabled={busy} onClick={warn}>
                {warnings.on ? <BellRingingIcon weight="light" size={20} aria-hidden /> : <BellIcon weight="light" size={20} aria-hidden />} {warnings.on ? "Warnings on for this phone" : "Warn me when this card is closed"}
              </button>
            )}
            {refused && <p className="error" role="alert">{refused}</p>}
          </div>
        )}
      </GuestCard>
    </main>
  );
}
